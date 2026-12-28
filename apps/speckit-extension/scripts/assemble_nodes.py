#!/usr/bin/env python3
"""Assemble a namespaced Companion command body from its node files.

A command under nodes/<command>/ is composed of:
  1. `_frame.md`  — the non-reorderable preamble (command frontmatter + User Input
                    block + the `## Outline` lead-in). Verbatim, no node frontmatter.
  2. the nodes named in `_order.yml` (or a recipe override), each a markdown file
     with YAML frontmatter (id/kind/command/writes/reads) + a body; bodies are
     concatenated in order.
Then the assembled text passes the existing part-fence step (shared with
build.py) so inner ``<!-- speckit-companion:part NAME -->`` fences fill,
and — when present — the orchestrator part is appended.

This is a behavior-preserving refactor: the output must equal the committed body
at commands/speckit.companion.<c>.md byte-for-byte, marker lines aside. Default
mode writes each command body; `--check` re-assembles in memory and exits 1 + a
diff on any drift from the committed body. Stdlib only.
"""
import difflib
import importlib
import json
import os
import sys

from _command_parts import (
    DEBUG_TIMING,
    EXT,
    frame_source,
    append_part,
    decomposed_commands,
    fill_parts,
    nodes_command_dir,
    parse_after,
    parse_optional,
    parse_order,
    parse_phases,
    parse_variants,
    part_path,
    read,
    read_node,
    strip_node_markers,
)

ORCHESTRATOR = "orchestrator"


def _wrap_node(node_id: str, body: str) -> str:
    """Fence one node's contribution with its boundary markers.

    Pure line insertion: a marker line goes before the body and another after it,
    and the body is not touched — no trimming, no added or removed blank lines.
    That makes wrapping the exact inverse of `strip_node_markers`, which is the
    property `--check` leans on to prove the markers changed nothing.

    Node bodies end with a newline (the reader guarantees it), so the closing
    marker always starts at a line boundary.
    """
    if not body.endswith("\n"):
        body += "\n"
    return (
        f"<!-- speckit-companion:node {node_id} -->\n"
        f"{body}"
        f"<!-- /speckit-companion:node {node_id} -->\n"
    )


#: Phase groupings a project declared, per command. Empty means shipped only.
_project_phases = {}


def use_project_phases(by_command: dict) -> None:
    """Let a project name and group its own phases. `{}` restores the shipped ones."""
    global _project_phases
    _project_phases = dict(by_command or {})


def shipped_phases(command: str) -> list:
    """The grouping as Companion ships it, whatever the project declared."""
    return parse_phases(os.path.join(nodes_command_dir(command), "_order.yml"))


def declared_phases(command: str) -> list:
    """The phase grouping in force: the project's when it declared one, else shipped.

    A project could rename nothing and group nothing — the middle block was the
    one part of the pipeline it could see and not touch.
    """
    own = _project_phases.get(command)
    if own:
        return with_shipped_nodes(own, shipped_phases(command), default_order(command))
    return shipped_phases(command)


def with_shipped_nodes(own: list, shipped: list, order: list) -> list:
    """A project's phases, plus any shipped node they never mention.

    A grouping written before a node shipped would otherwise refuse to build the
    day the extension adds one. The new node goes beside its shipped neighbour.
    """
    phases = [dict(phase, nodes=list(phase["nodes"])) for phase in own]
    placed = {n for phase in phases for n in phase["nodes"]}
    in_shipped = [n for n in order if any(n in p["nodes"] for p in shipped)]
    for i, node in enumerate(in_shipped):
        if node in placed:
            continue
        before = next((n for n in reversed(in_shipped[:i]) if n in placed), None)
        after = next((n for n in in_shipped[i + 1:] if n in placed), None)
        if before is not None:
            home = next(p for p in phases if before in p["nodes"])
            home["nodes"].insert(home["nodes"].index(before) + 1, node)
        elif after is not None:
            home = next(p for p in phases if after in p["nodes"])
            home["nodes"].insert(home["nodes"].index(after), node)
        elif phases:
            phases[-1]["nodes"].append(node)
        placed.add(node)
    return phases


def phases_for(command: str, order: list) -> list:
    """The phase grouping for an order — `[{name, nodes}, ...]`.

    A command whose `_order.yml` declares no phases gets none, and assembles
    exactly as it did before. When a recipe changes the order, each phase keeps
    only the nodes the recipe still runs, in the order the recipe asked for, and
    a phase left with nothing is dropped rather than rendered empty.

    Phases are the outer sequence, so an order that interleaves them cannot be
    honoured here. `unexpressible_order` names that case; this function does not
    raise, because the builder has to be able to draw such a project.
    """
    declared = declared_phases(command)
    if not declared:
        return []
    kept = set(order)
    rank = {node_id: i for i, node_id in enumerate(order)}
    grouped = []
    seen = set()
    for phase in declared:
        nodes = [n for n in phase["nodes"] if n in kept]
        if nodes:
            # The recipe's order decides, not the shipped one — otherwise a
            # reorder inside a phase is reported as applied and changes nothing.
            grouped.append({"name": phase["name"], "nodes": sorted(nodes, key=rank.get)})
            seen.update(nodes)
    # A recipe may name a node no phase claims, such as an optional one it turned
    # on. It joins the phase of the node it follows in the recipe, so turning it
    # on never splits a phase; with no neighbour it goes in a trailing phase.
    home = {n: g for g in grouped for n in g["nodes"]}
    unclaimed = []
    for i, node in enumerate(order):
        if node in seen:
            continue
        near = next((n for n in reversed(order[:i]) if n in home), None) \
            or next((n for n in order[i + 1:] if n in home), None)
        if near is None:
            unclaimed.append(node)
            continue
        home[node] = home[near]
        home[near]["nodes"] = sorted(home[near]["nodes"] + [node], key=rank.get)
    if unclaimed:
        grouped.append({"name": "other", "nodes": unclaimed})
    return grouped


def _reads_satisfied(reads_map: dict, ordering: list, last: set = frozenset()) -> bool:
    """Whether `ordering` is a valid run: inputs first, and `last:` nodes last.

    `last` is checked here rather than only at the write, so a node is not
    reported movable into the one position that would displace a handoff — the
    panel would offer a drag the write then refuses.
    """
    if last and ordering and ordering[-1] not in last and last & set(ordering):
        return False
    seen = set()
    present = set(ordering)
    for node_id in ordering:
        if any(dep in present and dep not in seen for dep in reads_map.get(node_id, ())):
            return False
        seen.add(node_id)
    return True


def movability(command: str, order: list) -> dict:
    """`{node_id: reason_it_cannot_move}` — an empty reason means it can.

    The question is whether ANY other position in the step is valid, across the
    whole order rather than within one phase: a node can be dragged into another
    phase, which regroups the phases and reorders in one go. Asking it per phase
    called nine of this pipeline's nodes immovable for being alone in a phase —
    a lock that was true of the drawing and not of the pipeline.

    A node is held by `reads:` — something it needs, or something that needs it,
    on both sides with no room left between them — or by `last:`, which is the
    stronger claim that it has to come after everything.
    """
    reads_map = {n: read_node(command, n)[0].get("reads") or [] for n in order}
    last = {n for n in order if read_node(command, n)[0].get("last")}
    reasons = {}

    for node_id in order:
        # Held by `last:`, and already there. Reported as a lock so the panel
        # never offers the drag — the write would be refused, and a drag that
        # springs back teaches nothing about why.
        if node_id in last and order[-1] == node_id:
            reasons[node_id] = "it hands off to the next step, so nothing can run after it"
            continue

        rest = [n for n in order if n != node_id]
        movable = any(
            _reads_satisfied(reads_map, candidate, last)
            for candidate in (
                rest[:i] + [node_id] + rest[i:] for i in range(len(rest) + 1)
            )
            if candidate != order
        )
        if movable:
            reasons[node_id] = ""
            continue

        needs = [d for d in reads_map[node_id] if d in reads_map]
        needed_by = [n for n in order if node_id in reads_map[n]]
        if needs and needed_by:
            reasons[node_id] = (
                f"it has to run after {', '.join(needs)} "
                f"and before {', '.join(needed_by)}")
        elif needs:
            reasons[node_id] = f"it has to run after {', '.join(needs)}"
        elif needed_by:
            reasons[node_id] = f"{', '.join(needed_by)} has to run after it"
        else:
            reasons[node_id] = "it is the only node in this step"
    return reasons


def unexpressible_order(command: str, order: list):
    """The first node an order moves across a phase boundary, or None.

    A phase is a contiguous run in the assembled body, so `[a_from_p1, b_from_p2,
    c_from_p1]` is a request the grouping cannot represent. Reporting it is the
    difference between a recipe that is refused and one that is quietly rewritten.
    """
    grouped = phases_for(command, order)
    if not grouped:
        return None
    flat = [n for phase in grouped for n in phase["nodes"]]
    for asked, built in zip(order, flat):
        if asked != built:
            return asked
    return None


def _wrap_phase(name: str, body: str) -> str:
    """Fence one phase's nodes. Pure line insertion, like the node markers."""
    if not body.endswith("\n"):
        body += "\n"
    return (
        f"<!-- speckit-companion:phase {name} -->\n"
        f"{body}"
        f"<!-- /speckit-companion:phase {name} -->\n"
    )


def own_lead_in(command: str) -> bool:
    """Whether this project's own preamble says something else after `## Outline`."""
    path, replaced = frame_source(command)
    shipped = os.path.join(nodes_command_dir(command), "_frame.md")
    if not replaced or path == shipped:
        return replaced

    def lead_in(file: str) -> str:
        with open(file, encoding="utf-8") as fh:
            return fh.read().partition("## Outline\n")[2].strip()
    return lead_in(path) != lead_in(shipped)


def with_opening(frame: str, opening: str) -> str:
    """The frame with its lead-in, all that follows `## Outline`, replaced by `opening`."""
    head, heading, _lead_in = frame.partition("## Outline\n")
    return f"{head}{heading}\n{opening}\n" if heading else frame


def assemble_command(command: str, order: list = None, debug: bool = False,
                     markers: bool = True, opening: str = "") -> str:
    """Return the full command body assembled from nodes/<command>/.

    With `debug`, the debug-timing part is appended after the orchestrator part.
    Without it the part is absent from the output entirely — not present and
    inactive — so an off render stays byte-identical to the committed body.

    Each node's contribution is fenced with its id so a hook or a replacement can
    name an exact point in the finished command. `markers=False` renders the same
    body without them, which is what the committed-body comparison uses.

    `opening` is a workflow's own lead-in for this step, in place of the shipped one.
    """
    cdir = nodes_command_dir(command)
    frame_path, _replaced = frame_source(command)
    out = ""
    if os.path.isfile(frame_path):
        with open(frame_path, encoding="utf-8") as fh:
            out = fh.read()
    if opening:
        out = with_opening(out, opening)

    ids = order if order is not None else parse_order(os.path.join(cdir, "_order.yml"))

    def node_text(node_id: str) -> str:
        _, body = read_node(command, node_id)
        return _wrap_node(node_id, body) if markers else body

    grouped = phases_for(command, ids) if markers else []
    if grouped:
        for phase in grouped:
            out += _wrap_phase(phase["name"], "".join(node_text(n) for n in phase["nodes"]))
    else:
        for node_id in ids:
            out += node_text(node_id)

    rel = f"commands/speckit.companion.{command}.md"
    out = fill_parts(out, rel)

    if os.path.isfile(part_path(ORCHESTRATOR)):
        out = append_part(out, ORCHESTRATOR)
    if debug and os.path.isfile(part_path(DEBUG_TIMING)):
        out = append_part(out, DEBUG_TIMING)
    return out


def default_order(command: str) -> list:
    return parse_order(os.path.join(nodes_command_dir(command), "_order.yml"))


def runs_after(command: str) -> str:
    """The step this one runs behind, or `""` when it is launched by hand."""
    return parse_after(os.path.join(nodes_command_dir(command), "_order.yml"))


def optional_nodes(command: str) -> list:
    """Shipped nodes outside the default order — add-ons and variants a recipe may name."""
    return parse_optional(os.path.join(nodes_command_dir(command), "_order.yml"))


def slot_variants(command: str) -> dict:
    """`{slot_id: [variant_ids]}` — which optional nodes stand in for which default one."""
    return parse_variants(os.path.join(nodes_command_dir(command), "_order.yml"))


def stands_in_for(command: str) -> dict:
    """`{variant_id: slot_id}` — the same map read the other way.

    What a dependency check needs: a node reading `draft-spec` is satisfied by
    whichever variant is running in that slot.
    """
    return {
        variant: slot
        for slot, variants in slot_variants(command).items()
        for variant in variants
    }


def node_reads_map(command: str, order: list) -> dict:
    """{node_id: reads_list} for every node in an order — input to validate_reads."""
    return {nid: (read_node(command, nid)[0].get("reads") or []) for nid in order}


def command_path(command: str) -> str:
    return os.path.join(EXT, "commands", f"speckit.companion.{command}.md")


def _report_budget(commands) -> None:
    """Print each assembled command's directive count, own vs shared.

    Printed here because assembly is the moment the number changes, and so the
    only moment anyone is placed to act on it. Measured-but-unreported is how a
    command reached seventy-five directives unremarked — and how it went unnoticed
    that most of that load is the shared parts, which every additional dispatch
    would re-pay.

    Never fails the build. This reports; `instruction-budget.py --strict` gates.
    """
    try:
        budget = importlib.import_module("instruction-budget")
    except Exception:  # noqa: BLE001 — reporting must never break assembly
        return
    rows = []
    for command in commands:
        path = command_path(command)
        if os.path.isfile(path):
            rows.append(budget.measure(path))
    if not rows:
        return
    rows.sort(key=lambda r: -r["total"])
    parts = []
    for r in rows:
        name = r["command"]
        if name.startswith("speckit.companion."):
            name = name[len("speckit.companion."):]
        if name.endswith(".md"):
            name = name[: -len(".md")]
        parts.append(f"{name} {r['total']} ({r['own']} own)")
    print("[assemble] directives — " + ", ".join(parts))


def _report_manifest(write: bool) -> None:
    """State what a run of the assembled pipeline is expected to produce.

    A build that cannot say what it will write cannot be checked against what a
    run actually wrote, which is how a step that stopped producing its document
    looked identical to one that produced it.

    Never fails the build — the manifest reports; the run checks against it.
    """
    try:
        manifest_mod = importlib.import_module("manifest")
        manifest = manifest_mod.build()
    except Exception:  # noqa: BLE001 — reporting must never break assembly
        return
    print(manifest_mod.render(manifest))
    if write:
        try:
            with open(manifest_mod.MANIFEST_PATH, "w", encoding="utf-8") as fh:
                json.dump(manifest, fh, indent=2)
                fh.write("\n")
        except OSError as err:
            print(f"[assemble] could not write the manifest: {err}")


def main() -> int:
    check = "--check" in sys.argv[1:]
    commands = decomposed_commands()
    if not commands:
        print("[assemble] no nodes/<command>/ dirs — nothing to assemble")
        return 0

    # Opt-in per invocation, never from ambient config: these bodies are committed,
    # gated artifacts, and `--check` always compares the OFF render.
    debug = "--debug" in sys.argv[1:] and not check
    if debug:
        print("[assemble] --debug — bodies carry timing instrumentation (do not commit)")

    drift = []
    for command in commands:
        assembled = assemble_command(command, debug=debug)
        rel = f"commands/speckit.companion.{command}.md"
        if check:
            path = os.path.join(EXT, rel)
            if not os.path.isfile(path):
                drift.append((command, f"missing committed body for {command}"))
                continue
            committed = strip_node_markers(read(rel))
            # Strip both sides: the committed body already carries the last build's markers.
            reassembled = strip_node_markers(assembled)
            if reassembled != committed:
                diff = "".join(
                    difflib.unified_diff(
                        committed.splitlines(keepends=True),
                        reassembled.splitlines(keepends=True),
                        fromfile=f"{command} (committed)",
                        tofile=f"{command} (assembled)",
                    )
                )
                drift.append((command, diff))
        else:
            open(command_path(command), "w", encoding="utf-8").write(assembled)

    if check and drift:
        print("[assemble] DRIFT — assembled bodies differ from the committed body:")
        for command, diff in drift:
            print(f"  - {command}")
            print(diff)
        return 1
    verb = "checked" if check else "assembled"
    print(f"[assemble] OK — {verb} {len(commands)} command bodies from nodes")
    _report_budget(commands)
    _report_manifest(write=not check)
    return 0


if __name__ == "__main__":
    from spec_context import utf8_streams

    utf8_streams()
    sys.exit(main())
