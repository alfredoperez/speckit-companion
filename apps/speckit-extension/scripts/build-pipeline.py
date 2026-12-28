#!/usr/bin/env python3
"""Build a project's pipeline from its `companion.yml`.

The configuration is the source of truth; the command bodies are derived output.
Until now nothing derived them: `resolve_order` and `merge_hooks` resolved a
project's recipe and hooks and had no production caller, so a project could
declare a different node order or a hook and get the shipped pipeline anyway.

What a build does, in order:

  1. read `.specify/companion.yml` (the constrained subset — anything outside it
     is refused loudly, naming the line, rather than half-applied)
  2. per command: resolve the node order, check every kept node's inputs are
     still produced, resolve the hooks
  3. assemble each body from its nodes, with boundaries, and splice the hooks in
     at those boundaries
  4. write the bodies and the artifact manifest
  5. say what changed

Nothing is written until every command has assembled. A build that cannot
complete leaves the previous pipeline exactly as it was.

Read-only against the extension's own sources — it never edits `nodes/`.
Stdlib only.
"""
from __future__ import annotations

import argparse
import difflib
import hashlib
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import companion_config as cc  # noqa: E402
import decision_routes as decisions_mod  # noqa: E402
import emission_sync  # noqa: E402
import hook_render  # noqa: E402
import template_render  # noqa: E402
import assemble_nodes as assemble  # noqa: E402
from _command_parts import (  # noqa: E402
    PROJECT_NODES_REL,
    decomposed_commands,
    frame_source,
    node_source,
    read_node,
    nodes_command_dir,
    split_frontmatter,
    project_commands,
    use_project_nodes,
)

manifest_mod = importlib.import_module("manifest")

CONFIG_REL = os.path.join(".specify", "companion.yml")
FRAGMENTS_REL = os.path.join(".specify", "companion", "fragments")
#: A project's own node files, which a `type: node` hook may name by id.
USER_NODES_REL = os.path.join(".specify", "companion", "nodes")
#: Whole named configurations a project can switch between.
WORKFLOWS_REL = os.path.join(".specify", "companion", "workflows")
DEFAULT_OUT_REL = os.path.join(".specify", "extensions", "companion", "commands")

#: The name for "Companion with nothing changed" — always offered, never a file.
SHIPPED_WORKFLOW = "shipped"


class BuildError(Exception):
    """A build that cannot complete. Nothing has been written when this is raised."""


def _read_yaml(path: str, label: str) -> dict:
    if not os.path.isfile(path):
        return {}
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    try:
        return cc.load_yaml(text) or {}
    except (ValueError, SystemExit) as err:
        # The reader names the line it refused; a build that cannot read the
        # configuration must say so rather than fall back to the defaults and
        # look like it applied one.
        raise BuildError(f"{label}: {err}") from err


#: Stock spec-kit's own extension registry. A Companion run fires these too.
EXTENSIONS_REL = os.path.join(".specify", "extensions.yml")


def stock_hooks(project_root: str, command: str) -> list:
    """Hooks stock spec-kit extensions attach to this step, before and after.

    These are a second, independent hook system: `.specify/extensions.yml` is
    spec-kit's own registry, keyed by lifecycle step, and a Companion run fires
    it alongside `companion.yml`. Drawing only Companion's half told a project
    it had nine hooks when it had fifteen — a panel that is wrong by omission.

    Never raises: a registry that cannot be read is reported as no hooks, the
    same silent-skip the command bodies apply at run time.
    """
    path = os.path.join(project_root, EXTENSIONS_REL)
    if not os.path.isfile(path):
        return []
    try:
        with open(path, encoding="utf-8") as fh:
            registry = cc.load_yaml(fh.read()) or {}
    except (ValueError, SystemExit, OSError):
        return []

    hooks = registry.get("hooks")
    if not isinstance(hooks, dict):
        return []

    out = []
    for when in cc.WHENS:
        entries = hooks.get(f"{when}_{command}")
        # A key holding a scalar is not a list of hooks. Iterating it raised
        # straight out of here and took the whole board down for a registry
        # nobody could have hand-checked.
        if not isinstance(entries, (list, tuple)):
            continue
        for index, entry in enumerate(entries):
            if not isinstance(entry, dict):
                continue
            out.append({
                "when": when,
                # Its place under the key, which is how the board addresses the switch.
                "index": index,
                # Absent `enabled` means enabled, matching the command bodies.
                "enabled": entry.get("enabled") is not False,
                "extension": str(entry.get("extension") or "an extension"),
                "command": str(entry.get("command") or ""),
                "description": str(entry.get("description") or "").strip(),
                "optional": bool(entry.get("optional")),
                # Spec Kit's commands skip any hook with a condition.
                "conditional": bool(str(entry.get("condition") or "").strip()),
            })
    return out


def _placement(key: str) -> str:
    """`before_specify` as words, or nothing.

    A key that is not shaped this way yields no placement rather than a guess:
    the panel says where a hook usually goes only when the registry said so.
    """
    for when in cc.WHENS:
        prefix = f"{when}_"
        if key.startswith(prefix) and len(key) > len(prefix):
            return f"{when} {key[len(prefix):].replace('_', ' ')}"
    return ""


def available_hook_commands(project_root: str) -> list:
    """Every hook command this project could attach, from the registries it has.

    Two sources, in the order a stock install reads them: the spec-kit
    extensions the project registered, then Companion's own. Compiled into the
    panel instead, this list would lie about what is installed and the lie would
    only surface when the pipeline ran.

    De-duplicated on the command name, first description winning: a stock
    install registers the automatic commit at nine lifecycle steps, and nine
    rows would say nothing true. Never raises — a registry that cannot be read
    contributes nothing.
    """
    out: list = []
    seen: dict = {}
    placements: dict = {}

    def add(command, note, source, key):
        command = str(command or "").strip()
        if not command:
            return
        placement = _placement(key) if key else ""
        if placement:
            placements.setdefault(command, set()).add(placement)
        if command in seen:
            return
        entry = {"id": command, "label": command}
        if str(note or "").strip():
            entry["note"] = str(note).strip()
        if source:
            entry["from"] = str(source)
        seen[command] = entry
        out.append(entry)

    hooks = None
    try:
        path = os.path.join(project_root, EXTENSIONS_REL)
        if os.path.isfile(path):
            with open(path, encoding="utf-8") as fh:
                registry = cc.load_yaml(fh.read()) or {}
            hooks = registry.get("hooks")
    except (ValueError, SystemExit, OSError, AttributeError, TypeError):
        hooks = None  # a registry nobody can read offers nothing, and fails nothing

    if isinstance(hooks, dict):
        for key, entries in hooks.items():
            # Per key, so one malformed value costs its own key and not every
            # command declared after it. Guarding the whole loop instead made
            # the result depend on where in the file the bad key sat, and made
            # the picker disagree with the board drawn beside it.
            try:
                for entry in entries or []:
                    if not isinstance(entry, dict):
                        continue
                    if entry.get("enabled") is False:
                        continue
                    add(entry.get("command"), entry.get("description"),
                        entry.get("extension"), str(key))
            except (ValueError, SystemExit, OSError, AttributeError, TypeError):
                continue

    try:
        with open(os.path.join(EXT, "extension.yml"), encoding="utf-8") as fh:
            own = cc.load_yaml(fh.read()) or {}
        for key, entry in (own.get("hooks") or {}).items():
            if isinstance(entry, dict):
                add(entry.get("command"), entry.get("description"),
                    "companion", str(key))
    except (ValueError, SystemExit, OSError, AttributeError, TypeError):
        pass

    # A placement only when there is one. The automatic commit is registered at
    # nine lifecycle steps, so naming the first one read would be picking a
    # single truth out of nine and presenting it as the answer.
    for command, where in placements.items():
        if len(where) == 1 and command in seen:
            seen[command]["usually"] = next(iter(where))

    return out


#: Where an agent keeps its skills. A skill hook names one of these.
SKILL_DIRS = [
    os.path.join(".claude", "skills"),
    os.path.join(".agents", "skills"),
    os.path.join(".specify", "skills"),
]


def available_skills(project_root: str) -> list:
    """Skill names this project has, so a hook can be picked rather than typed.

    A skill hook was a free-text box: you had to already know the name, and a
    typo produced a hook that silently invoked nothing.
    """
    found = set()
    for rel in SKILL_DIRS:
        directory = os.path.join(project_root, rel)
        if not os.path.isdir(directory):
            continue
        for entry in os.listdir(directory):
            path = os.path.join(directory, entry)
            if os.path.isdir(path) and os.path.isfile(os.path.join(path, "SKILL.md")):
                found.add(entry)
            elif entry.endswith(".md") and not entry.startswith("_"):
                found.add(entry[:-3])
    return sorted(found)


def _skill_meta(path: str) -> dict:
    """The two facts a hook needs from a skill's own frontmatter.

    Top-level keys only, with `>`/`|` block scalars folded onto one line: skill
    descriptions are often written that way, and the config reader refuses them.
    """
    try:
        with open(path, encoding="utf-8") as fh:
            front, _body = split_frontmatter(fh.read(8000).replace("\r\n", "\n"))
    except (OSError, ValueError):
        front = ""
    meta, key = {}, None
    for line in front.splitlines():
        if line[:1] in (" ", "\t"):
            if key:
                meta[key] = f"{meta[key]} {line.strip()}".strip()
            continue
        key = None
        if ":" not in line or line.lstrip().startswith("#"):
            continue
        name, value = line.split(":", 1)
        value = value.strip()
        if value[:1] in (">", "|"):
            key, value = name.strip(), ""
        meta[name.strip()] = value.strip("\"'")
    description = " ".join(meta.get("description", "").split())
    return {
        "description": description[:200],
        "callable": meta.get("disable-model-invocation", "").lower() != "true",
    }


def _skills_in(directory: str) -> list:
    """`(name, SKILL.md path)` for each skill folder, plus flat `<name>.md` files."""
    try:
        entries = sorted(os.listdir(directory))
    except OSError:
        return []
    out = []
    for entry in entries:
        path = os.path.join(directory, entry)
        if os.path.isfile(os.path.join(path, "SKILL.md")):
            out.append((entry, os.path.join(path, "SKILL.md")))
        elif entry.endswith(".md") and not entry.startswith("_") and os.path.isfile(path):
            out.append((entry[:-3], path))
    return out


def _read_json(path: str):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def _plugin_switches(project_root: str, home: str) -> dict:
    """`enabledPlugins` merged user, then project, then local: the last word wins."""
    merged = {}
    for path in (os.path.join(home, ".claude", "settings.json"),
                 os.path.join(project_root, ".claude", "settings.json"),
                 os.path.join(project_root, ".claude", "settings.local.json")):
        switches = (_read_json(path) or {}).get("enabledPlugins") if os.path.isfile(path) else None
        if isinstance(switches, dict):
            merged.update(switches)
    return merged


def _plugin_skills(project_root: str, home: str):
    """Skills from Claude Code plugins installed for every project or for this one.

    Read only from the registry Claude Code keeps, in the one format this knows.
    Returns `None` when that registry is absent or shaped differently, so a caller
    can say "could not be checked" instead of guessing "not installed".
    """
    registry = _read_json(os.path.join(home, ".claude", "plugins", "installed_plugins.json"))
    if (not isinstance(registry, dict) or registry.get("version") != 2
            or not isinstance(registry.get("plugins"), dict)):
        return None
    switches = _plugin_switches(project_root, home)
    here = os.path.realpath(project_root)
    out = []
    for key, installs in sorted(registry["plugins"].items()):
        plugin = str(key).split("@", 1)[0]
        for install in installs if isinstance(installs, list) else []:
            if not isinstance(install, dict) or not isinstance(install.get("installPath"), str):
                continue
            scope, owner = install.get("scope"), install.get("projectPath")
            if scope != "user" and not (isinstance(owner, str) and os.path.realpath(owner) == here):
                continue
            root = install["installPath"]
            folders = ["skills"]
            manifest = _read_json(os.path.join(root, ".claude-plugin", "plugin.json")) or {}
            declared = manifest.get("skills") if isinstance(manifest, dict) else None
            for rel in ([declared] if isinstance(declared, str) else declared or []):
                if isinstance(rel, str) and not os.path.isabs(rel) and ".." not in rel.split("/"):
                    folders.append(os.path.normpath(rel))
            seen = set()
            for folder in folders:
                for name, path in _skills_in(os.path.join(root, folder)):
                    if name in seen:
                        continue
                    seen.add(name)
                    out.append(dict(_skill_meta(path), id=f"{plugin}:{name}", name=name,
                                    source="plugin", where=plugin,
                                    enabled=switches.get(key) is not False))
            break
    return out


def skill_catalog(project_root: str, home: str = None) -> tuple:
    """Every skill this project can use, with where it comes from. `(skills, plugins_read)`.

    `home` is the user's home folder; tests point it at a throwaway one.
    """
    home = home or os.path.expanduser("~")
    skills = []
    for rel in SKILL_DIRS:
        for name, path in _skills_in(os.path.join(project_root, rel)):
            skills.append(dict(_skill_meta(path), id=name, name=name, source="project",
                               where=rel.replace(os.sep, "/"), enabled=True))
    for name, path in _skills_in(os.path.join(home, ".claude", "skills")):
        skills.append(dict(_skill_meta(path), id=name, name=name, source="user",
                           where="~/.claude/skills", enabled=True))
    plugins = _plugin_skills(project_root, home)
    # A project set up for several agents carries the same skill in each folder.
    seen, unique = set(), []
    for skill in skills + (plugins or []):
        if skill["id"] not in seen:
            seen.add(skill["id"])
            unique.append(skill)
    return unique, plugins is not None


def skill_problem(ref: str, catalog: list, plugins_read: bool = True) -> str:
    """Why a skill hook naming `ref` will do nothing in a run, or "" when it can run.

    Written for a person to read as is: the builder shows it on the hook and the
    build prints it, so the two never say different things.
    """
    ref = (ref or "").strip()
    copies = [s for s in catalog if s["id"] == ref]
    if any(s["callable"] and s["enabled"] for s in copies):
        return ""
    if any(s["callable"] for s in copies):
        plugin = copies[0]["where"]
        return (f'"{ref}" comes from the plugin "{plugin}", which is turned off in '
                f"Claude Code settings, so this hook does nothing in a run.")
    if copies:
        return (f'"{ref}" is marked disable-model-invocation, so the assistant cannot '
                f"call it from a hook. Only a person can run it, by typing /{ref}.")
    if ":" in ref:
        plugin, name = ref.split(":", 1)
        if any(s["id"] == name for s in catalog):
            return (f'No installed plugin provides "{ref}". This project has a skill '
                    f'named "{name}": name it without the "{plugin}:" prefix.')
        if not plugins_read:
            return f"\"{ref}\" could not be checked: Claude Code's plugin list could not be read."
    return (f'No skill named "{ref}" in this project or an installed plugin, so this '
            f"hook does nothing in a run. Install it or pick another skill.")


def skill_hook_warnings(plan: dict, project_root: str, home: str = None) -> list:
    """One build warning per skill hook that cannot run. Warnings, never refusals:
    the skill may be installed after the build."""
    catalog, plugins_read = skill_catalog(project_root, home)
    out = []
    for command, entry in plan.items():
        for h in entry["hooks"]:
            if h["hook"].get("type") != "skill":
                continue
            problem = skill_problem(h["hook"].get("ref"), catalog, plugins_read)
            if problem:
                out.append(f"{command}: skill hook {h['when']} {h['anchor']}: {problem}")
    return out


def available_hook_nodes(project_root: str) -> list:
    """Node files a `type: node` hook can name — the project's, then the shipped parts."""
    found = set()
    for directory in ([os.path.join(project_root, USER_NODES_REL)]
                      + [os.path.join(EXT, "presets", "_parts")]):
        if not os.path.isdir(directory):
            continue
        found.update(
            f[:-3] for f in os.listdir(directory)
            if f.endswith(".md") and not f.startswith("_")
        )
    return sorted(found)


#: Whole configurations Companion ships as starting points for a new workflow.
PRESETS_DIR = os.path.join(EXT, "workflows", "presets")


def available_presets() -> list:
    """The starting configurations Companion ships, with what each one is for.

    A preset is an ordinary workflow file: picking one seeds a project workflow
    with its contents and nothing more, so everything it sets stays editable
    afterwards. `name` is the filename, which is what seeding names.
    """
    if not os.path.isdir(PRESETS_DIR):
        return []
    out = []
    for filename in sorted(os.listdir(PRESETS_DIR)):
        if not filename.endswith(".yml") or filename.startswith("_"):
            continue
        try:
            meta = _read_yaml(os.path.join(PRESETS_DIR, filename), filename)
        except BuildError:
            # One preset nobody can read is a preset missing from the list, not
            # a panel that will not draw.
            continue
        out.append({
            "name": filename[:-4],
            "label": str(meta.get("preset") or filename[:-4]),
            "summary": str(meta.get("summary") or ""),
            # What a picker shows beside it. `size` is against the shipped
            # workflow, `folds` names steps whose document lands in the spec.
            "size": str(meta.get("size") or ""),
            "folds": [str(s) for s in meta.get("folds") or []],
            "alsoWrites": [str(f) for f in meta.get("also-writes") or []],
            "nodes": {
                command: entry["nodes"]
                for command, entry in (meta.get("commands") or {}).items()
                if (entry or {}).get("nodes")
            },
        })
    return out


def available_workflows(project_root: str) -> list:
    """Named workflows this project has written, by name, sorted."""
    directory = os.path.join(project_root, WORKFLOWS_REL)
    if not os.path.isdir(directory):
        return []
    return sorted(
        f[:-4] for f in os.listdir(directory)
        if f.endswith(".yml") and not f.startswith("_")
    )


def active_workflow(project_root: str) -> str:
    """Which workflow `companion.yml` selects. Absent means companion.yml itself."""
    base = _read_yaml(os.path.join(project_root, CONFIG_REL), CONFIG_REL)
    name = base.get("workflow")
    return str(name).strip() if isinstance(name, str) and name.strip() else ""


def load_config(project_root: str) -> dict:
    """The configuration a build works from.

    `companion.yml` is the project's configuration. A `workflow: <name>` in it
    hands over to `.specify/companion/workflows/<name>.yml` INSTEAD — switching
    workflows switches the whole configuration at once, which is the point, so
    the two are never merged into a third thing nobody wrote.

    The reserved name `shipped` selects no configuration at all.
    """
    base = _read_yaml(os.path.join(project_root, CONFIG_REL), CONFIG_REL)
    name = active_workflow(project_root)
    if not name:
        return base
    if name == SHIPPED_WORKFLOW:
        return {}

    path = os.path.join(project_root, WORKFLOWS_REL, f"{name}.yml")
    if not os.path.isfile(path):
        known = available_workflows(project_root)
        raise BuildError(
            f"{CONFIG_REL}: workflow '{name}' has no file at "
            f"{os.path.join(WORKFLOWS_REL, name + '.yml')}"
            + (f" — this project has: {', '.join(known)}" if known else "")
        )
    return _read_yaml(path, os.path.join(WORKFLOWS_REL, f"{name}.yml"))


#: Set for the project being built, so a `type: node` hook can name a file the
#: project wrote. Empty means the extension's own parts only.
_user_nodes_dir = None


def hook_node_dirs() -> list:
    """Where a `type: node` ref is looked for: the project first, then the extension."""
    return ([_user_nodes_dir] if _user_nodes_dir else []) + [
        os.path.join(EXT, "presets", "_parts")]


def use_project_hook_nodes(project_root: str) -> None:
    global _user_nodes_dir
    _user_nodes_dir = os.path.join(project_root, USER_NODES_REL) if project_root else None


#: Nodes of the retired living specs feature that a project's config may still name.
RETIRED_NODES = frozenset({"load-living-specs", "draft-spec-delta", "cite-fields"})


def _is_retired_node(command: str, node) -> bool:
    return node in RETIRED_NODES and not os.path.isfile(node_source(command, node)[0])


def _drop_retired_nodes(config: dict) -> list:
    """Strip retired nodes from each command's order and phases, so an old recipe still builds."""
    warnings = []
    for command, cmd in (config.get("commands") or {}).items():
        if not isinstance(cmd, dict):
            continue
        lists = [cmd.get("nodes")] + [p.get("nodes") for p in cmd.get("phases") or [] if isinstance(p, dict)]
        dropped = []
        for nodes in lists:
            if isinstance(nodes, list):
                gone = [n for n in nodes if _is_retired_node(command, n)]
                nodes[:] = [n for n in nodes if n not in gone]
                dropped += [n for n in gone if n not in dropped]
        if dropped:
            warnings.append(f"{command}: skipped retired node(s) {', '.join(dropped)}; living specs are retired, so they can come out of .specify/companion.yml")
    return warnings


def plan_build(config: dict) -> tuple[dict, list]:
    """Resolve every command's order and hooks. Returns (plan, warnings).

    Raises before anything is written when a recipe drops a node another kept
    node reads, or names a hook node that does not exist.
    """
    plan = {}
    warnings = _drop_retired_nodes(config)
    own_steps = set(project_commands())
    # A project may name and regroup the phases, so that is resolved before
    # anything reads one.
    try:
        assemble.use_project_phases({
            command: cc.resolve_phases(config, command)
            for command in decomposed_commands()
        })
    except cc.ConfigError as err:
        raise BuildError(str(err)) from err

    for command in decomposed_commands():
        default = assemble.default_order(command)
        order = cc.resolve_order(config, command, default)

        # A recipe may name a node the project wrote, not only one that ships.
        # Without this, replacing what a whole step DOES meant rewriting each
        # shipped node in place — you could not hand the step to one document of
        # your own and adapt it.
        # An exists check rather than the replaced flag: a shipped optional
        # node — an add-on, or a variant of a default one — is neither in the
        # default order nor a project copy, and naming it is exactly what a
        # recipe that adds a block does.
        missing = [
            n for n in order
            if n not in default and not os.path.isfile(node_source(command, n)[0])
        ]
        if missing:
            raise BuildError(
                f"{command}: names nodes that are neither shipped nor in "
                f"{os.path.join(PROJECT_NODES_REL, command)}: {', '.join(missing)}"
            )

        try:
            cc.validate_reads(assemble.node_reads_map(command, order),
                              assemble.stands_in_for(command))
        except cc.ConfigError as err:
            raise BuildError(f"{command}: {err}") from err

        # A hook may anchor on a node or on a phase — the design's coarser
        # boundary — so both are valid anchor names. Without the phase names
        # here, a hook attached to one is warned about and silently skipped.
        phases = assemble.phases_for(command, order)
        unknown = [
            n for phase in assemble.declared_phases(command) for n in phase["nodes"]
            if n not in default and not os.path.isfile(node_source(command, n)[0])
        ]
        if unknown:
            raise BuildError(
                f"{command}: phases name nodes that do not exist: {', '.join(unknown)}")

        stray = assemble.unexpressible_order(command, order)
        if stray:
            raise BuildError(
                f"{command}: '{stray}' is ordered across a phase boundary. Phases are "
                f"contiguous in the body, so this order cannot be built — move it "
                f"within its phase, or change the phase it belongs to."
            )
        # A hook anchors on a node, a phase, or the step itself. The step is the
        # only anchor that survives a regroup: naming the first phase means
        # re-pointing the hook the day that phase is renamed or split.
        anchors = list(order) + [phase["name"] for phase in phases] + [command]

        try:
            hooks, hook_warnings = cc.merge_hooks(
                config, command, anchors, nodes_dir=hook_node_dirs()
            )
        except cc.ConfigError as err:
            raise BuildError(f"{command}: {err}") from err

        warnings.extend(hook_warnings)
        declared = decisions_mod.decisions_for(command, os.path.join(EXT, "nodes"))
        # A decision nothing in this order makes routes nothing, so it is not drawn.
        variants = assemble.slot_variants(command)
        declared = [d for d in declared
                    if {d["node"], *variants.get(d["node"], [])} & set(order)]
        resolved, changed = decisions_mod.apply_overrides(declared, config, command)
        problems = decisions_mod.validate(resolved, set(decomposed_commands()))
        if problems:
            raise BuildError(f"{command}: " + "; ".join(problems))

        try:
            opening = cc.resolve_opening(config, command)
        except cc.ConfigError as err:
            raise BuildError(str(err)) from err
        if opening and assemble.own_lead_in(command):
            warnings.append(
                f"{command}: opening skipped; this project's own _frame.md already sets it")
            opening = ""

        shipped_phases = assemble.shipped_phases(command)
        plan[command] = {"order": order, "opening": opening, "hooks": hooks, "default": default,
                         "phases": phases, "decisions": resolved,
                         "decisionsChanged": changed,
                         "phasesChanged": [
                             p["name"] for p in phases
                             if p["name"] not in {s["name"] for s in shipped_phases}
                         ],
                         # A step this project added is its own, not a change to
                         # one that ships — nothing in it replaces anything.
                         "own": command in own_steps,
                         "replaced": ([] if command in own_steps
                                      else [n for n in order
                                            if node_source(command, n)[1]])}
    return plan, warnings


def plan_templates(config: dict, project_root: str) -> dict:
    """Resolve every template a project asked to change. `{command: (name, text, sections, whole)}`.

    Raises before anything is written when a section named in the configuration
    is not in the template, or names a fragment the project has not written — a
    template override that quietly does nothing is the same silence as a hook
    that never fires.
    """
    fragments_dir = os.path.join(project_root, FRAGMENTS_REL)
    resolved = {}
    for command in decomposed_commands():
        try:
            name, text, changed, whole = template_render.resolve(
                command, config, project_root, fragments_dir
            )
        except template_render.TemplateError as err:
            raise BuildError(str(err)) from err
        if name and text is not None:
            resolved[command] = (name, text, changed, whole)
    return resolved


def _remove_legacy_copies(project: str) -> None:
    legacy = os.path.join(project, template_render.LEGACY_BUILT_REL)
    for name in template_render.DEFAULT_TEMPLATE_BY_COMMAND.values():
        try:
            os.remove(os.path.join(legacy, name))
        except OSError:
            pass
    try:
        os.rmdir(legacy)
    except OSError:
        pass


def _description(command: str) -> str:
    """What a step says it is, for an emission that has to be created for it.

    The frame's `description:` is the step's own one-liner, which is what the
    installer would have used had it ever seen this step.
    """
    frame, _replaced = frame_source(command)
    if not os.path.isfile(frame):
        return ""
    with open(frame, encoding="utf-8") as fh:
        head = fh.read(600)
    for line in head.splitlines():
        if line.startswith("description:"):
            return line[len("description:"):].strip().strip("\"'")
    return ""


def render(command: str, entry: dict, template=None) -> str:
    """The finished body: nodes in the resolved order, hooks and any routing change spliced in."""
    body = assemble.assemble_command(
        command, order=entry["order"], opening=entry["opening"])
    body = hook_render.insert_hooks(
        body, entry["hooks"], nodes_dir=hook_node_dirs(), command=command)

    # A project that changed where a verdict routes has to tell the assistant,
    # which is the thing that acts on the verdict. The note goes after the node
    # that decides, so it is read with the decision rather than out of context.
    note = decisions_mod.render_override_note(
        entry.get("decisions") or [], entry.get("decisionsChanged") or [])
    if note:
        # A variant of the deciding node decides in its place.
        deciders = [node for decision in entry["decisions"]
                    for node in (decision["node"],
                                 *assemble.slot_variants(command).get(decision["node"], []))]
        for node in deciders:
            marker = f"<!-- /speckit-companion:node {node} -->\n"
            if marker in body:
                body = body.replace(marker, marker + note + "\n", 1)
                break

    # A reshaped document is only reshaped if the assistant is told to follow it.
    # The nodes carry their own shape in their instructions, so a resolved
    # template sat on disk read by nothing. The note goes above the first node
    # that writes the document, where the shape is about to be used.
    if template:
        name, _text, changed, whole = template
        shape = template_render.render_shape_note(name, changed, whole)
        if shape:
            body = _above_first_writer(body, command, entry["order"], shape)
    return body


def _above_first_writer(body: str, command: str, order: list, note: str) -> str:
    """Put `note` immediately before the first node in `order` that writes a file.

    Above the node that produces the document, so it is read with the
    instructions it changes rather than as a preamble far from them. A step whose
    nodes declare nothing takes it at the top of the first node instead — still
    inside the run, still before any authoring.
    """
    writers = [
        nid for nid in order
        if (read_node(command, nid)[0].get("writes") or "")
    ]
    for nid in (writers or order):
        marker = f"<!-- speckit-companion:node {nid} -->\n"
        if marker in body:
            return body.replace(marker, marker + note + "\n\n", 1)
    return note + "\n\n" + body


def describe(command: str, entry: dict) -> str:
    """One line saying how this command differs from the shipped default."""
    order, default = entry["order"], entry["default"]
    # A step the extension does not ship has no default to differ from, so every
    # node in it would read as "replaced" — replacing nothing.
    if entry.get("own"):
        return (f"  {command}: this project's own step, "
                f"{len(order)} node" + ("" if len(order) == 1 else "s"))
    bits = []
    dropped = [n for n in default if n not in order]
    added = [n for n in order if n not in default]
    if dropped:
        bits.append(f"−{len(dropped)} node ({', '.join(dropped)})" if len(dropped) == 1
                    else f"−{len(dropped)} nodes ({', '.join(dropped)})")
    if added:
        bits.append(f"+{len(added)} node ({', '.join(added)})")
    if not dropped and not added and order != default:
        bits.append("reordered")
    if entry["opening"]:
        bits.append("own opening line")
    if entry["hooks"]:
        bits.append(f"{len(entry['hooks'])} hook" + ("" if len(entry["hooks"]) == 1 else "s"))
    replaced = entry.get("replaced") or []
    if replaced:
        bits.append(f"{len(replaced)} replaced ({', '.join(replaced)})")
    renamed = entry.get("phasesChanged") or []
    if renamed:
        bits.append(f"phases: {', '.join(renamed)}")
    return f"  {command}: " + (", ".join(bits) if bits else "shipped default")


def preview(bodies: dict, out_dir: str) -> list:
    """How each command's body differs from what is built right now.

    A build overwrites the commands the assistant reads, so the question worth
    answering before writing is not "what will it contain" but "what changes".
    An unbuilt command is reported as new rather than as a diff against nothing.
    """
    lines = []
    for command, body in sorted(bodies.items()):
        target = os.path.join(out_dir, f"speckit.companion.{command}.md")
        if not os.path.isfile(target):
            lines.append(f"  {command}: new — {len(body.splitlines())} lines")
            continue
        with open(target, encoding="utf-8") as fh:
            current = fh.read()
        if current == body:
            lines.append(f"  {command}: unchanged")
            continue
        diff = list(difflib.unified_diff(
            current.splitlines(), body.splitlines(),
            fromfile=f"{command} (built)", tofile=f"{command} (next)", lineterm="",
        ))
        added = sum(1 for d in diff if d.startswith("+") and not d.startswith("+++"))
        removed = sum(1 for d in diff if d.startswith("-") and not d.startswith("---"))
        lines.append(f"  {command}: +{added} −{removed} lines")
        lines.extend(f"    {d}" for d in diff if d.startswith(("+", "-")) and
                     not d.startswith(("+++", "---")))
    return lines


INPUT_DIRS_REL = (
    os.path.join(".specify", "companion", "nodes"),
    os.path.join(".specify", "companion", "workflows"),
    os.path.join(".specify", "companion", "fragments"),
    os.path.join(".specify", "templates"),
    os.path.join(".specify", "presets"),
)


def input_hashes(project: str) -> dict:
    """Content hash of every file the build reads, keyed by posix path from the project root."""
    found = {}
    files = [os.path.join(".specify", "companion.yml")]
    for rel in INPUT_DIRS_REL:
        for base, _dirs, names in os.walk(os.path.join(project, rel)):
            files += [os.path.relpath(os.path.join(base, n), project) for n in names]
    for rel in files:
        try:
            with open(os.path.join(project, rel), "rb") as fh:
                found[rel.replace(os.sep, "/")] = hashlib.sha256(fh.read()).hexdigest()
        except OSError:
            continue
    return dict(sorted(found.items()))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--project", default=os.getcwd(),
                    help="project root holding .specify/companion.yml (default: cwd)")
    ap.add_argument("--out", help=f"where to write the bodies (default: <project>/{DEFAULT_OUT_REL})")
    ap.add_argument("--dry-run", action="store_true",
                    help="say what would change and write nothing")
    args = ap.parse_args()

    project = os.path.abspath(args.project)
    out_dir = os.path.abspath(args.out) if args.out else os.path.join(project, DEFAULT_OUT_REL)

    # A project's own node files replace the shipped ones of the same id, so this
    # has to be in force before anything reads a node.
    use_project_nodes(project)
    use_project_hook_nodes(project)

    try:
        config = load_config(project)
        plan, warnings = plan_build(config)
        warnings = warnings + skill_hook_warnings(plan, project)
        # Every body and template is resolved before any is written: a build that
        # cannot finish must leave the working pipeline in place.
        # Templates first: a body now carries a note naming the sections this
        # project reshaped, so it cannot be rendered before they are resolved.
        templates = plan_templates(config, project)
        bodies = {command: render(command, entry, templates.get(command))
                  for command, entry in plan.items()}
    except BuildError as err:
        print(f"[build] cannot build — nothing was written\n  {err}", file=sys.stderr)
        return 1

    for warning in warnings:
        print(f"[build] {warning}")

    print(f"[build] {'would build' if args.dry_run else 'built'} "
          f"{len(bodies)} commands from {CONFIG_REL if config else 'the shipped defaults'}")
    for command, entry in plan.items():
        print(describe(command, entry))

    routed = [(c, e) for c, e in plan.items() if e.get("decisions")]
    if routed:
        print("[build] decisions:")
        for command, entry in routed:
            print(decisions_mod.render(entry["decisions"]))
            if entry.get("decisionsChanged"):
                print(f"    (this project changed: {', '.join(entry['decisionsChanged'])})")

    replaced = {c: e["replaced"] for c, e in plan.items() if e.get("replaced")}
    if replaced:
        total = sum(len(v) for v in replaced.values())
        print(f"[build] {total} node" + ("" if total == 1 else "s") +
              f" replaced from {PROJECT_NODES_REL}:")
        for command, ids in sorted(replaced.items()):
            print(f"  {command}: {', '.join(ids)}")

    if templates:
        print("[build] templates resolved:")
        for command, (name, _, changed, whole) in sorted(templates.items()):
            detail = (f"{', '.join(changed)} replaced" if changed
                      else "followed whole" if whole else "used as-is")
            print(f"  {command}: {name} — {detail}")

    manifest = manifest_mod.build(orders={c: e["order"] for c, e in plan.items()})
    print(manifest_mod.render(manifest))

    if args.dry_run:
        print("[build] what would change:")
        for line in preview(bodies, out_dir):
            print(line)
        # A preview that lists the extension's copies and stays silent about the
        # files the assistant reads is the same half-answer the build gave.
        reachable = {c: emission_sync.emission_paths(project, c) for c in bodies}
        count = sum(len(p) for p in reachable.values())
        if count:
            print(f"  and refresh {count} agent command "
                  f"{'file' if count == 1 else 'files'} from them")
        missing = [c for c, paths in sorted(reachable.items()) if not paths]
        if missing:
            print(f"  and give an agent command to: {', '.join(missing)}")
        return 0

    os.makedirs(out_dir, exist_ok=True)
    for command, body in bodies.items():
        target = os.path.join(out_dir, f"speckit.companion.{command}.md")
        with open(target, "w", encoding="utf-8") as fh:
            fh.write(body)
    template_out = os.path.join(project, template_render.BUILT_REL)
    if templates:
        os.makedirs(template_out, exist_ok=True)
        for _command, (name, text, _changed, _whole) in templates.items():
            with open(os.path.join(template_out, name), "w", encoding="utf-8") as fh:
                fh.write(text)
    written = {name for name, _text, _changed, _whole in templates.values()}
    for name in set(template_render.DEFAULT_TEMPLATE_BY_COMMAND.values()) - written:
        if os.path.isfile(os.path.join(template_out, name)):
            os.remove(os.path.join(template_out, name))
    _remove_legacy_copies(project)

    with open(os.path.join(out_dir, ".manifest.json"), "w", encoding="utf-8") as fh:
        json.dump({**manifest, "inputs": input_hashes(project)}, fh, indent=2)
        fh.write("\n")

    print(f"[build] wrote {len(bodies)} command bodies + the manifest to "
          f"{out_dir if args.out else DEFAULT_OUT_REL}")

    # The bodies above are the extension's copy, and nothing dispatches it. What
    # an assistant loads is the emission the installer rendered into that agent's
    # own directory, once, when the extension was added. Without this a build
    # reported five commands and changed nothing the assistant would ever read.
    try:
        written, created, unreached, stale = emission_sync.sync(
            project, bodies,
            {c: _description(c) for c in bodies})
    except emission_sync.EmissionError as err:
        # The commands are written and correct; only the hand-off failed. Saying
        # so beats failing a build that did its own job.
        print(f"[build] could not refresh the agent commands — {err}")
        return 0
    for line in emission_sync.describe(written, created, unreached, project, stale):
        print(line)
    return 0


if __name__ == "__main__":
    from spec_context import utf8_streams

    utf8_streams()
    sys.exit(main())
