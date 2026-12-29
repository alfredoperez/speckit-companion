#!/usr/bin/env python3
"""The packing list for the release archive — which scripts ship, for the CI gate and the publish flow.

`RUNTIME_SCRIPTS` is what goes into the archive. `--check` independently derives
what the shipped commands actually reach for (scan the command bodies for the
installed script path, then follow each script's sibling imports to a fixed point)
and asserts the derived closure equals the declared list in BOTH directions:

  - needed but not packaged  -> a command would break on a real install
  - packaged but unreachable -> dead weight, or the scanner missed a reference
  - unclassified             -> a new script with no ship/don't-ship decision
  - declared but absent      -> a typo, or a deleted script
  - referenced but missing   -> a command calls a script that exists nowhere
  - command file absent      -> extension.yml lists a command markdown that is gone

The declared list is kept rather than replaced by the derived set on purpose: a
bare derivation would make an unrecognized reference form silently drop a script,
which is the failure this gate exists to prevent. The two-way compare turns every
disagreement into a named, blocking error instead.

`--copy-to <dir>` fills an archive from the same list, so the shipped bits and the
gated list cannot disagree: it clears any leftover scripts already in the destination
so what lands there is exactly the list, and refuses a destination it cannot reduce to
the list safely (anything but `.py` files, or the source directory itself). Exit 0
clean, 1 on any problem. Stdlib only.
"""
from __future__ import annotations

import argparse
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXT_ROOT = os.path.dirname(HERE)

# Loaded by filename from the test suite, which does not put this dir on the path.
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from _command_parts import declared_commands  # noqa: E402

RUNTIME_SCRIPTS = frozenset({
    "write-context.py",
    "spec_context.py",
    "capture.py",
    # The diff scan `--verify-run` records as concerns.
    "lowered_bar.py",
    "task_sync.py",
    "status-context.py",
    # Mints the next spec folder under a lock, so two runs never share a number.
    "mint-spec-dir.py",
    "derive-from-files.py",
    "companion_config.py",
    # The shell steps of the workflow file, and the routing auto asks for.
    "workflow-state.py",
    # Specify's optional roadmap node names it: makes the parent and its slices.
    "roadmap.py",
    # Prints the briefs plan dispatches and records each worker's check-in.
    "dispatch-briefs.py",
    # Run tracing + the doctor. `run_trace` is reached from inside write-context
    # rather than from a command body, so it ships with it.
    "run_trace.py",
    "doctor.py",
    "doctor_checks.py",
    "doctor_bleed.py",
    "doctor_chat.py",
    # Named by the plan step's `pick-blocks` node and by the attachable plan-block parts.
    "check_plan.py",
    # Named by the plan step's `pick-blocks` node.
    "plan-blocks.py",
    # Implement's record node names it; the pull request carries its output.
    "receipts.py",
    # Implement's optional `try-in-app` node names it: starts and stops the project's app.
    "run-app.py",
})

# The plan-block grammars `plan-blocks.py` reads at run time from `presets/_parts/`.
# They ship beside the scripts, or the plan step crashes on a real install.
RUNTIME_PARTS = frozenset({"call-paths.md", "code-pins.md", "states.md", "screens.md"})
PARTS_DIR = os.path.join(EXT_ROOT, "presets", "_parts")


def plan_block_parts() -> set[str]:
    """The part files `plan-blocks.py` names in its PARTS table."""
    text = open(os.path.join(HERE, "plan-blocks.py"), encoding="utf-8").read()
    table = re.search(r"^PARTS = \{(.*?)\}", text, re.M | re.S)
    return {f"{name}.md" for name in re.findall(r':\s*"([^"]+)"', table.group(1))} if table else set()


BUILD_ONLY = frozenset({
    # Build-time analysis. It could ship — stdlib-only and read-only — but nothing
    # shipped invokes it, and the gate is right that a packaged script no command
    # reaches is dead weight. It ships when the builder calls it (PRD R027).
    "instruction-budget.py",
    "build.py",
    "check_shape_parity.py",
    "assemble_nodes.py",
    "_command_parts.py",
    "package-manifest.py",
    "check-command-emissions.py",
    # Derives the artifact manifest from the node graph and reports what a run
    # did not produce. Build-only while nothing shipped calls it; it moves to
    # RUNTIME_SCRIPTS the moment a command body does.
    "manifest.py",
    # The build command and its hook renderer. Build-only for the same reason —
    # they run from the extension's own sources, and shipping them is the
    # packaging change that makes a user's own `companion.yml` buildable. That
    # step is deliberate and separate; the gate is what will ask for it.
    "build-pipeline.py",
    # Carries a built body out to the copies each agent reads. Reached only from
    # the build, and rewriting an install area is exactly the thing a shipped
    # command body should never be able to do.
    "emission_sync.py",
    "hook_render.py",
    "template_render.py",
    "decision_routes.py",
    # Emits the pipeline structure the builder panel draws. Runs from the
    # extension's own sources like the build command it mirrors.
    "pipeline-graph.py",
    # Writes one key back into a project's companion.yml after a drag in the
    # builder. Same story: the editor runs it, no shipped command body does.
    "config_write.py",
    # Diagnoses a configuration the builder could not read and offers the ways
    # back. Runs from the panel, beside the writer it undoes.
    "config_repair.py",
    # The eval gates: CI runs them, a release never ships them.
    "check_quality.py",
    "check_capture.py",
    # Their shared PASS/FAIL/WARN/INFO Report, imported by both.
    "check_report.py",
})

INSTALLED_SCRIPT_REF = re.compile(
    r"\.specify/extensions/companion/scripts/([A-Za-z0-9_.-]+\.py)"
)
QUOTED_NAME = re.compile(r"""["']([A-Za-z0-9_.-]+)["']""")
PLAIN_IMPORT = re.compile(r"^\s*(?:import|from)\s+([A-Za-z0-9_]+)", re.MULTILINE)


def _read(path: str) -> str:
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def _script_files() -> set[str]:
    return {f for f in os.listdir(HERE) if f.endswith(".py")}


def _resolve_sibling(name: str, existing: set[str]) -> str | None:
    """Map a candidate name to a sibling script, or None if it isn't one."""
    for candidate in (name, f"{name}.py"):
        if candidate in existing:
            return candidate
    return None


def declared_command_files() -> list[str]:
    """Every command file `extension.yml` declares, whether or not it exists."""
    return [os.path.join(EXT_ROOT, rel) for _, rel in declared_commands()]


def missing_command_files() -> list[str]:
    return sorted(
        os.path.relpath(p, EXT_ROOT) for p in declared_command_files() if not os.path.exists(p)
    )


def shipped_command_bodies() -> list[str]:
    """Every command file the manifest declares, plus the shipped workflows."""
    paths = [p for p in declared_command_files() if os.path.exists(p)]
    workflows = os.path.join(EXT_ROOT, "workflows")
    if os.path.isdir(workflows):
        for entry in sorted(os.listdir(workflows)):
            if entry.endswith((".yml", ".yaml", ".md")):
                paths.append(os.path.join(workflows, entry))
    # Reference files ship with the commands and are read on demand, so their scripts ship too.
    reference = os.path.join(EXT_ROOT, "commands", "reference")
    if os.path.isdir(reference):
        paths += [os.path.join(reference, f) for f in sorted(os.listdir(reference)) if f.endswith(".md")]
    # A part is body text too: fenced into a command, or attached by a project's hook.
    parts = os.path.join(EXT_ROOT, "presets", "_parts")
    paths += [os.path.join(parts, f) for f in sorted(os.listdir(parts)) if f.endswith(".md")]
    return paths


def direct_refs() -> set[str]:
    """Scripts named outright by shipped command text."""
    found: set[str] = set()
    for path in shipped_command_bodies():
        found.update(INSTALLED_SCRIPT_REF.findall(_read(path)))
    return found


def part_refs() -> set[str]:
    """Scripts named by a shipped part under `presets/_parts/`."""
    parts = os.path.join(EXT_ROOT, "presets", "_parts")
    found: set[str] = set()
    if not os.path.isdir(parts):
        return found
    for entry in sorted(os.listdir(parts)):
        if entry.endswith(".md"):
            found.update(INSTALLED_SCRIPT_REF.findall(_read(os.path.join(parts, entry))))
    return found


def node_refs() -> set[str]:
    """Scripts named by a shipped node under `nodes/`."""
    found: set[str] = set()
    for dirpath, _, files in os.walk(os.path.join(EXT_ROOT, "nodes")):
        for entry in sorted(files):
            if entry.endswith(".md"):
                found.update(INSTALLED_SCRIPT_REF.findall(_read(os.path.join(dirpath, entry))))
    return found


def sibling_deps(script: str, existing: set[str]) -> set[str]:
    """Sibling scripts that `script` imports, by any of the three forms used here:
    a plain import, an import_module of a hyphenated name, or a load-by-filename."""
    path = os.path.join(HERE, script)
    if not os.path.exists(path):
        return set()
    source = _read(path)
    candidates = set(QUOTED_NAME.findall(source)) | set(PLAIN_IMPORT.findall(source))
    deps = set()
    for name in candidates:
        resolved = _resolve_sibling(name, existing)
        if resolved and resolved != script:
            deps.add(resolved)
    return deps


def derive_closure() -> set[str]:
    """The roots plus everything reachable from them, to a fixed point.

    An optional node is a root too: a project that turns it on runs its script from the release."""
    existing = _script_files()
    closure: set[str] = set()
    pending = [s for s in direct_refs() | node_refs() if s in existing]
    while pending:
        script = pending.pop()
        if script in closure:
            continue
        closure.add(script)
        pending.extend(sibling_deps(script, existing) - closure)
    return closure


VSIX_ROOT = "apps/speckit-extension/scripts/"

# Entry points the VS Code extension calls directly out of the .vsix: the
# context writer (stock-mode prompt preamble) and the Workflow Builder group.
# Each of their siblings has to survive `.vscodeignore` or the feature it
# starts cannot run.
VSIX_ROOTS = frozenset({
    "write-context.py",
    "build-pipeline.py",
    "pipeline-graph.py",
    "config_write.py",
    "config_repair.py",
    # The plan step's `pick-blocks` node names it, and nodes ship in the .vsix.
    "plan-blocks.py",
    "receipts.py",
    "run-app.py",
})


def vsix_closure() -> set[str]:
    """VSIX_ROOTS plus every sibling `sibling_deps` reaches, to a fixed point.

    `presets/_parts/` ships in the .vsix, so a script a part names is an entry
    point too: a project that builds off the bundled extension gets the part and
    would otherwise run a script the archive does not carry.
    """
    existing = _script_files()
    closure: set[str] = set()
    pending = list(VSIX_ROOTS | part_refs())
    while pending:
        script = pending.pop()
        if script in closure:
            continue
        closure.add(script)
        pending.extend(sibling_deps(script, existing) - closure)
    return closure


def vsix_gaps() -> dict[str, list[str]]:
    """Where the .vsix closure and `.vscodeignore`'s `!` rules disagree, both ways."""
    path = os.path.join(os.path.dirname(os.path.dirname(EXT_ROOT)), ".vscodeignore")
    if not os.path.exists(path):
        raise FileNotFoundError(f".vscodeignore not found at {path}")
    negated = {
        line[len(VSIX_ROOT) + 1:].strip()
        for line in _read(path).splitlines()
        if line.strip().startswith("!" + VSIX_ROOT)
    }
    closure = vsix_closure()
    return {"stripped": sorted(closure - negated), "unreachable": sorted(negated - closure)}


def check() -> list[str]:
    """Every disagreement between the declared list and reality. Empty means clean."""
    problems = []
    existing = _script_files()
    closure = derive_closure()

    gaps = vsix_gaps()
    for script in gaps["stripped"]:
        problems.append(
            f"stripped from the .vsix: {script} — the .vsix closure reaches it, "
            f"but .vscodeignore has no `!` rule for it, so a stock install would break"
        )
    for script in gaps["unreachable"]:
        problems.append(
            f"whitelisted but unreachable: {script} — .vscodeignore has a `!` rule for it, "
            f"but nothing in the .vsix closure reaches it"
        )

    for script in sorted(closure - RUNTIME_SCRIPTS):
        problems.append(
            f"needed but not packaged: {script} — a shipped command reaches it, "
            f"but it is not in RUNTIME_SCRIPTS, so a real install would break"
        )
    for script in sorted(RUNTIME_SCRIPTS - closure):
        problems.append(
            f"packaged but unreachable: {script} — nothing shipped reaches it. "
            f"Either drop it, or the reference scanner missed a real dependency"
        )
    for script in sorted(existing - RUNTIME_SCRIPTS - BUILD_ONLY):
        problems.append(
            f"unclassified: {script} — add it to RUNTIME_SCRIPTS (it ships) "
            f"or BUILD_ONLY (it does not)"
        )
    for script in sorted(RUNTIME_SCRIPTS - existing):
        problems.append(f"declared but absent: {script} — no such file in scripts/")
    for script in sorted(direct_refs() - existing):
        problems.append(
            f"referenced but missing: {script} — a shipped command calls it, "
            f"but no such file exists in scripts/"
        )
    for part in sorted(plan_block_parts() - RUNTIME_PARTS):
        problems.append(
            f"part read but not packaged: {part} — plan-blocks.py reads it at run time, "
            f"but it is not in RUNTIME_PARTS, so the plan step would crash on a real install"
        )
    for part in sorted(RUNTIME_PARTS - plan_block_parts()):
        problems.append(f"part packaged but unread: {part} — plan-blocks.py does not name it")
    for part in sorted(p for p in RUNTIME_PARTS if not os.path.isfile(os.path.join(PARTS_DIR, p))):
        problems.append(f"declared part absent: {part} — no such file in presets/_parts/")
    for rel in missing_command_files():
        problems.append(
            f"command file absent: {rel} — extension.yml declares it under "
            f"provides.commands, but no such file exists, so nothing scans it"
        )
    return problems


def unsafe_dest(dest: str) -> str | None:
    """Why `dest` cannot be reduced to exactly the packing list, or None if it can.

    Only loose `.py` files are ever removed, so a mistyped path (`/`, a populated
    source tree, a directory holding anything else) is refused rather than emptied."""
    if os.path.realpath(dest) == os.path.realpath(HERE):
        return "it is the source scripts/ directory — clearing it would delete the build-only scripts"
    if not os.path.exists(dest):
        return None
    if not os.path.isdir(dest):
        return "it exists and is not a directory"
    strays = [
        entry
        for entry in sorted(os.listdir(dest))
        if not (entry.endswith(".py") and os.path.isfile(os.path.join(dest, entry)))
    ]
    if strays:
        return (
            f"it holds entries that are not packaged scripts ({', '.join(strays)}) and this "
            f"script only ever removes loose .py files — point --copy-to at an empty or fresh directory"
        )
    return None


def _copy_to(dest: str) -> int:
    problems = check()
    if problems:
        print("[package-manifest] refusing to build an archive from a failing list:")
        for problem in problems:
            print(f"  ✗ {problem}")
        return 1
    unsafe = unsafe_dest(dest)
    if unsafe:
        print(f"[package-manifest] refusing to fill {dest}: {unsafe}")
        return 1
    cleared = 0
    if os.path.isdir(dest):
        for entry in sorted(os.listdir(dest)):
            os.remove(os.path.join(dest, entry))
            cleared += 1
    os.makedirs(dest, exist_ok=True)
    for script in sorted(RUNTIME_SCRIPTS):
        shutil.copy2(os.path.join(HERE, script), os.path.join(dest, script))
    parts = os.path.join(os.path.dirname(os.path.abspath(dest)), "presets", "_parts")
    os.makedirs(parts, exist_ok=True)
    for part in sorted(RUNTIME_PARTS):
        shutil.copy2(os.path.join(PARTS_DIR, part), os.path.join(parts, part))
    note = f" (cleared {cleared} pre-existing script(s))" if cleared else ""
    print(
        f"[package-manifest] copied {len(RUNTIME_SCRIPTS)} runtime scripts to {dest}{note} "
        f"and {len(RUNTIME_PARTS)} plan-block parts to {parts}"
    )
    return 0


def main() -> int:
    summary = (__doc__ or "").splitlines()
    parser = argparse.ArgumentParser(description=summary[0] if summary else None)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true", help="gate the packing list")
    group.add_argument(
        "--copy-to",
        metavar="DIR",
        help="fill an archive from the list (clears leftover scripts in DIR first)",
    )
    group.add_argument("--list", action="store_true", help="print the packing list")
    group.add_argument(
        "--vsix-lines",
        action="store_true",
        help="print the `.vscodeignore` whitelist block for the .vsix closure",
    )
    args = parser.parse_args()

    if args.list:
        for script in sorted(RUNTIME_SCRIPTS):
            print(script)
        return 0

    if args.vsix_lines:
        for script in sorted(vsix_closure()):
            print(f"!{VSIX_ROOT}{script}")
        return 0

    if args.copy_to:
        return _copy_to(args.copy_to)

    problems = check()
    if problems:
        print("[package-manifest] FAIL — the packing list disagrees with the commands:")
        for problem in problems:
            print(f"  ✗ {problem}")
        return 1
    print(
        f"[package-manifest] OK — {len(RUNTIME_SCRIPTS)} runtime scripts, "
        f"closure matches the declared list"
    )
    return 0


if __name__ == "__main__":
    from spec_context import utf8_streams

    utf8_streams()
    sys.exit(main())
