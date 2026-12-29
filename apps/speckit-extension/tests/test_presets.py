#!/usr/bin/env python3
"""Every preset Companion ships has to build.

A preset is a whole configuration offered as a starting point, so a broken one
is worse than no preset at all: someone picks it, and the first thing the panel
tells them is that their pipeline no longer assembles. These tests seed each
shipped preset the way the panel seeds it and build the result.

Stdlib only.
"""
from __future__ import annotations

import importlib
import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXT = HERE.parent
sys.path.insert(0, str(EXT / "scripts"))
sys.path.insert(0, str(HERE))

import companion_config as cc  # noqa: E402
import config_write  # noqa: E402
import template_render  # noqa: E402
from builder_harness import Project, Refused  # noqa: E402

build = importlib.import_module("build-pipeline")
import assemble_nodes as assemble  # noqa: E402

PRESETS_DIR = EXT / "workflows" / "presets"

#: What `turbo.yml` seeded before it ran all four steps.
EARLIER_TURBO = """\
commands:
  specify:
    nodes: [resolve-dir, classify-size-simple, persist-size, draft-spec, branch, finalize, handoff]
    phases:
      - name: gather
        nodes: [resolve-dir]
      - name: classify
        nodes: [classify-size-simple, persist-size]
      - name: author
        nodes: [draft-spec]
      - name: wrap-up
        nodes: [branch, finalize, handoff]
"""

#: What each removed template seeded, as `{command: {phase: nodes}}`.
REMOVED = {
    "brownfield": {
        "specify": {"gather": "resolve-dir-git", "author": "draft-spec quality-checklist",
                    "classify": "classify-size persist-size", "wrap-up": "branch finalize handoff"},
        "tasks": {"gather": "size-budget", "author": "tasks-doc review-gaps", "wrap-up": "handoff"},
        "implement": {"execute": "implement-exec check-requirements record-verified",
                      "verify": "verify-manually", "wrap-up": "complete handoff"},
    },
    "forward-specs": {
        "specify": {"gather": "resolve-dir follow-spec", "classify": "classify-size persist-size",
                    "author": "draft-spec quality-checklist", "wrap-up": "branch finalize handoff"},
    },
    "more-checks": {
        "specify": {"gather": "resolve-dir", "classify": "classify-size persist-size",
                    "author": "draft-spec review-first code-gaps quality-checklist ask-choice",
                    "wrap-up": "branch finalize handoff"},
        "plan": {"gather": "size-budget gather-context", "author": "plan-doc review-first options pick-blocks",
                 "check": "constitution-check verify", "wrap-up": "side-files mark-claims ask-choice handoff"},
        "tasks": {"gather": "size-budget", "author": "tasks-doc tests-in-place", "wrap-up": "handoff"},
        "implement": {"execute": "implement-exec check-requirements record-verified",
                      "verify": "verify-manually", "wrap-up": "complete handoff"},
    },
    "roadmap": {
        "specify": {"gather": "resolve-dir", "classify": "classify-size persist-size roadmap",
                    "author": "draft-spec quality-checklist", "wrap-up": "branch finalize handoff"},
    },
}


def preset_names() -> list:
    return [p["name"] for p in build.available_presets()]


def preset_config(name: str) -> dict:
    return cc.load_yaml((PRESETS_DIR / f"{name}.yml").read_text(encoding="utf-8"))


def stand_up_templates(project: Project, name: str) -> None:
    """Give the project the template files this preset points sections at.

    A preset can name a section in `plan-template.md`; a project without that
    file cannot have that section replaced, and the build says so. Real projects
    get these from `specify init` — a scratch one has to be handed them.
    """
    for command, entry in (preset_config(name).get("commands") or {}).items():
        if entry.get("template"):
            project.template(
                template_render.DEFAULT_TEMPLATE_BY_COMMAND[command],
                *(entry["template"].get("sections") or {}))


class PresetCatalog(unittest.TestCase):
    """What the panel offers, before anyone picks one."""

    def test_ships_three_beside_normal(self):
        self.assertEqual(sorted(preset_names()), ["classic", "guided", "turbo"])

    def test_each_says_what_it_is(self):
        for preset in build.available_presets():
            with self.subTest(preset=preset["name"]):
                self.assertTrue(preset["label"].strip(), "a preset with no label")
                self.assertTrue(preset["summary"].strip(),
                                "a preset with no summary — the picker cannot explain it")

    def test_the_picker_reads_what_a_preset_does(self):
        graph = importlib.import_module("pipeline-graph")
        shown = {p["name"]: graph._preset(p) for p in build.available_presets()}
        self.assertEqual(shown["turbo"]["folds"], [])
        self.assertEqual(shown["turbo"]["size"], "smaller")
        self.assertEqual(shown["guided"]["alsoWrites"], ["verify.md"])
        self.assertEqual(shown["guided"]["adds"], [
            "Open with what to review", "Ask about an open choice", "Verify it by hand"])
        self.assertIn("Write the plan from Spec Kit's template", shown["classic"]["adds"])

    def test_each_parses(self):
        for name in preset_names():
            with self.subTest(preset=name):
                self.assertIsInstance(preset_config(name), dict)

    def test_each_names_only_real_nodes(self):
        """A preset naming a node that does not exist builds into an error."""
        for name in preset_names():
            config = preset_config(name)
            for command, entry in (config.get("commands") or {}).items():
                known = set(assemble.default_order(command)) | set(
                    assemble.optional_nodes(command))
                for node in (entry.get("nodes") or []):
                    with self.subTest(preset=name, command=command, node=node):
                        self.assertIn(node, known)

    def test_each_names_only_real_fragments(self):
        shipped = {f["name"]: f for f in template_render.shipped_fragments()}
        for name in preset_names():
            config = preset_config(name)
            for command, entry in (config.get("commands") or {}).items():
                sections = ((entry.get("template") or {}).get("sections") or {})
                for heading, fragment in sections.items():
                    with self.subTest(preset=name, fragment=fragment):
                        self.assertIn(fragment, shipped)
                        # A fragment written for another step would splice a
                        # spec section into the plan.
                        self.assertEqual(shipped[fragment]["for"], command)
                        self.assertEqual(shipped[fragment]["section"], heading)

    def test_phases_and_order_agree(self):
        """The two lists are the same nodes — a build refuses anything else."""
        for name in preset_names():
            config = preset_config(name)
            for command, entry in (config.get("commands") or {}).items():
                if not entry.get("phases"):
                    continue
                grouped = [n for p in entry["phases"] for n in (p.get("nodes") or [])]
                with self.subTest(preset=name, command=command):
                    self.assertEqual(grouped, list(entry.get("nodes") or []))


class SeedingAPreset(unittest.TestCase):
    """Picking one in the panel — `New workflow…`, then `Start from`."""

    def setUp(self):
        self.project = Project()
        self.addCleanup(self.project.close)

    def seed(self, preset: str, name: str = "mine") -> None:
        stand_up_templates(self.project, preset)
        self.project.write("--new-workflow", name, "--seed-from", f"preset:{preset}")

    def test_every_preset_builds(self):
        for preset in preset_names():
            with self.subTest(preset=preset):
                project = Project()
                self.addCleanup(project.close)
                stand_up_templates(project, preset)
                project.write("--new-workflow", "mine", "--seed-from", f"preset:{preset}")
                project.build_ok()

    def test_the_copy_carries_the_configuration(self):
        self.seed("guided")
        written = (self.project.root / ".specify" / "companion" / "workflows"
                   / "mine.yml").read_text(encoding="utf-8")
        self.assertIn("verify-manually", written)

    def test_the_copy_drops_the_keys_that_only_describe_the_preset(self):
        """`preset:` and `summary:` document the preset, not the project's workflow."""
        self.seed("guided")
        written = (self.project.root / ".specify" / "companion" / "workflows"
                   / "mine.yml").read_text(encoding="utf-8")
        for line in written.splitlines():
            self.assertFalse(line.startswith(config_write._PRESET_META), line)

    def test_the_copy_says_where_it_came_from(self):
        self.seed("classic")
        written = (self.project.root / ".specify" / "companion" / "workflows"
                   / "mine.yml").read_text(encoding="utf-8")
        self.assertIn("classic preset", written)

    def test_seeding_switches_to_it(self):
        self.seed("classic")
        self.assertEqual(build.active_workflow(str(self.project.root)), "mine")

    def test_a_preset_that_does_not_exist_is_refused_and_leaves_no_file(self):
        for name in ["nope", *REMOVED]:
            with self.subTest(preset=name):
                with self.assertRaises(Refused) as caught:
                    self.project.write("--new-workflow", "mine", "--seed-from", f"preset:{name}")
                self.assertIn(f"there is no preset called '{name}'", str(caught.exception))
                self.assertFalse((self.project.root / ".specify" / "companion").exists())

    def test_a_seeded_workflow_is_editable_like_any_other(self):
        """The point of a preset: it is a start, not a fixed thing."""
        self.seed("guided")
        self.project.write(
            "--command", "implement",
            "--nodes", "implement-exec,complete,handoff",
            "--phases", json.dumps([
                {"name": "execute", "nodes": ["implement-exec"]},
                {"name": "wrap-up", "nodes": ["complete", "handoff"]},
            ]))
        self.project.build_ok()
        self.assertNotIn("verify-manually", self.project.nodes_in("implement"))


class WhatEachPresetChanges(unittest.TestCase):
    """The built bodies, not the file — what the assistant is actually handed."""

    def build_with(self, preset: str) -> Project:
        project = Project()
        self.addCleanup(project.close)
        stand_up_templates(project, preset)
        project.write("--new-workflow", "mine", "--seed-from", f"preset:{preset}")
        project.build_ok()
        return project

    def test_a_saved_copy_of_each_removed_template_still_builds(self):
        for name, commands in REMOVED.items():
            with self.subTest(template=name):
                project = Project()
                self.addCleanup(project.close)
                lines = ["commands:"]
                for command, phases in commands.items():
                    order = ", ".join(" ".join(phases.values()).split())
                    lines += [f"  {command}:", f"    nodes: [{order}]", "    phases:"]
                    for phase, nodes in phases.items():
                        lines += [f"      - name: {phase}", f"        nodes: [{', '.join(nodes.split())}]"]
                project.set_config("\n".join(lines) + "\n")
                project.build_ok()
                for command in ("specify", "plan", "tasks", "implement"):
                    saved = " ".join(commands.get(command, {}).values()).split()
                    self.assertEqual(project.nodes_in(command), saved or assemble.default_order(command))

    def test_each_step_of_a_removed_template_can_be_added_to_normal(self):
        """Added at the end of a phase, or swapped in, which is how the builder writes them."""
        for command, phase, added in [
            ("specify", "gather", "follow-spec"),
            ("specify", "classify", "roadmap"),
            ("specify", "author", "review-first"),
            ("specify", "author", "code-gaps"),
            ("specify", "author", "review-first ask-choice"),
            ("plan", "author", "review-first"),
            ("plan", "author", "options"),
            ("plan", "check", "verify"),
            ("plan", "check", "mark-claims"),
            ("plan", "check", "review-first ask-choice"),
            ("tasks", "author", "review-gaps"),
            ("tasks", "author", "tests-in-place"),
            ("implement", "execute", "verify-manually"),
            ("implement", "execute", "try-in-app"),
            ("specify", "gather", "resolve-dir-git"),
        ]:
            with self.subTest(command=command, added=added):
                project = Project()
                self.addCleanup(project.close)
                project.write("--new-workflow", "mine", "--seed-from", "shipped")
                step = next(s for s in project.graph()["steps"] if s["name"] == command)
                phases = [{"name": p["name"], "nodes": [n["id"] for n in p["nodes"]]} for p in step["phases"]]
                target = next(p for p in phases if p["name"] == phase)
                if added in assemble.stands_in_for(command):
                    slot = assemble.stands_in_for(command)[added]
                    target["nodes"][target["nodes"].index(slot)] = added
                else:
                    self.assertLessEqual(set(added.split()), set(step["addOns"]))
                    target["nodes"] += added.split()
                order = [n for p in phases for n in p["nodes"]]
                project.write("--command", command, "--nodes", ",".join(order), "--phases", json.dumps(phases))
                project.build_ok()
                self.assertEqual(project.nodes_in(command), order)

    def test_guided_adds_only_what_involves_a_person(self):
        project = self.build_with("guided")
        for command, additions in {
            "specify": ["review-first", "ask-choice"],
            "plan": ["review-first", "ask-choice"],
            "tasks": [],
            "implement": ["verify-manually"],
        }.items():
            with self.subTest(command=command):
                nodes = project.nodes_in(command)
                self.assertEqual([n for n in nodes if n not in additions], assemble.default_order(command))
                self.assertEqual([n for n in nodes if n in additions], additions)

    def test_turbo_runs_every_step_and_sizes_nothing(self):
        project = self.build_with("turbo")
        self.assertEqual(project.nodes_in("specify"), ["resolve-dir", "draft-spec-lean", "no-size", "finalize", "handoff"])
        self.assertEqual(project.nodes_in("plan"), ["lean-plan", "plan-doc", "handoff"])
        self.assertEqual(project.nodes_in("tasks"), ["tasks-doc-lean", "handoff"])
        self.assertEqual(project.nodes_in("implement"), assemble.default_order("implement"))
        steps = {s["name"]: s for s in project.graph()["steps"]}
        self.assertEqual(steps["specify"]["decisions"], [])
        self.assertNotIn("[companion] Size:", project.body("specify"))

    def test_turbo_promises_three_documents(self):
        steps = {s["name"]: s for s in self.build_with("turbo").graph()["steps"]}
        written = {name: steps[name]["artifacts"] for name in ("specify", "plan", "tasks")}
        self.assertEqual(written, {"specify": ["spec.md"], "plan": ["plan.md"], "tasks": ["tasks.md"]})

    def test_turbo_checks_and_prints_its_plan_decisions(self):
        plan = self.build_with("turbo").body("plan")
        self.assertIn("**Check the decisions once, before you hand off.**", plan)
        self.assertIn("Search for every place that changes the value the condition reads.", plan)
        self.assertIn("`Checked: <the value> is changed by", plan)
        self.assertIn("**End your reply with the key decisions**", plan)
        self.assertIn("Do not wait for an answer.", plan)

    def test_turbo_opens_each_step_with_its_own_line(self):
        project = self.build_with("turbo")
        for command, document in {"specify": "spec.md", "plan": "plan.md", "tasks": "tasks.md"}.items():
            with self.subTest(command=command):
                lead_in = project.body(command).split("## Outline\n", 1)[1].split("<!--", 1)[0]
                self.assertIn(f"in one file, `{document}`", lead_in)
                self.assertEqual(len(lead_in.strip().splitlines()), 1)
        self.assertNotIn("then a quality checklist", project.body("specify"))

    def test_editing_turbo_keeps_its_opening_line(self):
        project = self.build_with("turbo")
        project.write("--command", "specify", "--nodes",
                      "resolve-dir,draft-spec-lean,quality-checklist,no-size,finalize,handoff",
                      "--phases", json.dumps([
                          {"name": "gather", "nodes": ["resolve-dir"]},
                          {"name": "author", "nodes": ["draft-spec-lean", "quality-checklist"]},
                          {"name": "wrap-up", "nodes": ["no-size", "finalize", "handoff"]},
                      ]))
        project.build_ok()
        self.assertIn("quality-checklist", project.nodes_in("specify"))
        self.assertIn("Produce a short feature specification", project.body("specify"))

    def test_a_project_s_own_preamble_wins_over_the_opening_line(self):
        project = self.build_with("turbo")
        project.node("specify", "_frame", "## Outline\n\nOur own words.\n")
        self.assertIn("opening skipped", project.build_ok())
        self.assertIn("Our own words.", project.body("specify"))
        self.assertNotIn("Produce a short feature specification", project.body("specify"))

    def test_a_preamble_that_keeps_the_shipped_lead_in_still_takes_the_opening_line(self):
        project = self.build_with("turbo")
        shipped = (EXT / "nodes" / "specify" / "_frame.md").read_text(encoding="utf-8")
        project.node("specify", "_frame", shipped.replace("## User Input", "## Your words"))
        self.assertNotIn("opening skipped", project.build_ok())
        self.assertIn("## Your words", project.body("specify"))
        self.assertIn("Produce a short feature specification", project.body("specify"))

    def test_an_opening_that_is_not_text_is_refused(self):
        project = Project()
        self.addCleanup(project.close)
        project.set_config("commands:\n  plan:\n    opening: [a, b]\n")
        done = project.build()
        self.assertEqual(done.returncode, 1)
        self.assertIn("plan: opening is not a line of text", done.stderr)

    def test_a_saved_copy_of_the_earlier_turbo_still_builds_and_routes(self):
        """Projects hold a copy of the template, so its nodes and routing have to stay."""
        project = Project()
        self.addCleanup(project.close)
        project.set_config(EARLIER_TURBO)
        project.build_ok()
        self.assertEqual(project.nodes_in("specify"), [
            "resolve-dir", "classify-size-simple", "persist-size", "draft-spec", "branch", "finalize", "handoff"])
        specify = next(s for s in project.graph()["steps"] if s["name"] == "specify")
        simple = next(v for v in specify["decisions"][0]["verdicts"] if v["name"] == "simple")
        self.assertEqual(simple["folds"], ["plan", "tasks"])
        project.write("--command", "specify", "--decision", "classify-size", "simple", "--folds", "tasks")
        project.build_ok()
        self.assertIn("This project has changed how this step's verdict routes", project.body("specify"))

    def test_classic_changes_the_documents_and_not_the_code_step(self):
        project = self.build_with("classic")
        for command, dropped in {
            "specify": {"classify-size", "persist-size", "branch"},
            "plan": {"size-budget", "pick-blocks"},
            "tasks": {"size-budget"},
            "implement": set(),
        }.items():
            with self.subTest(command=command):
                self.assertEqual([n.removesuffix("-classic") for n in project.nodes_in(command)],
                                 [n for n in assemble.default_order(command) if n not in dropped])

    def test_a_workflow_saved_from_the_old_classic_still_builds(self):
        project = Project()
        self.addCleanup(project.close)
        project.template("spec-template.md", "User Scenarios & Testing")
        project.template("plan-template.md", "Technical Context")
        project.set_config(
            "commands:\n  specify:\n    template:\n      sections:\n"
            "        \"User Scenarios & Testing\": stories-classic\n"
            "  plan:\n    template:\n      sections:\n"
            "        \"Technical Context\": technical-context-classic\n")
        project.build_ok()
        built = project.root / ".specify" / "companion" / "built"
        self.assertIn("Why this priority", (built / "spec-template.md").read_text(encoding="utf-8"))
        self.assertIn("**Language/Version**", (built / "plan-template.md").read_text(encoding="utf-8"))


class PresetsDoNotMoveTheBaseline(unittest.TestCase):
    """A project that picked no preset is byte-identical to before they existed."""

    def test_a_project_with_no_workflow_builds_the_shipped_pipeline(self):
        project = Project()
        self.addCleanup(project.close)
        project.build_ok()
        self.assertEqual(project.nodes_in("specify"), assemble.default_order("specify"))
        self.assertEqual(project.nodes_in("implement"), assemble.default_order("implement"))


if __name__ == "__main__":
    unittest.main()
