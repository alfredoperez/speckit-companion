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
from builder_harness import Project  # noqa: E402

build = importlib.import_module("build-pipeline")
import assemble_nodes as assemble  # noqa: E402

PRESETS_DIR = EXT / "workflows" / "presets"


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

    def test_ships_at_least_one(self):
        self.assertTrue(preset_names(), "no preset ships — the picker would be empty")

    def test_each_says_what_it_is(self):
        for preset in build.available_presets():
            with self.subTest(preset=preset["name"]):
                self.assertTrue(preset["label"].strip(), "a preset with no label")
                self.assertTrue(preset["summary"].strip(),
                                "a preset with no summary — the picker cannot explain it")

    def test_the_picker_reads_what_a_preset_does(self):
        graph = importlib.import_module("pipeline-graph")
        shown = {p["name"]: graph._preset(p) for p in build.available_presets()}
        self.assertEqual(shown["turbo"]["folds"], ["plan", "tasks"])
        self.assertEqual(shown["turbo"]["size"], "smaller")
        self.assertEqual(shown["brownfield"]["alsoWrites"], ["verify.md"])
        self.assertIn("Verify it by hand", shown["brownfield"]["adds"])
        self.assertEqual(shown["more-checks"]["adds"].count("Open with what to review"), 1)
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
        self.seed("brownfield")
        written = (self.project.root / ".specify" / "companion" / "workflows"
                   / "mine.yml").read_text(encoding="utf-8")
        self.assertIn("resolve-dir-git", written)

    def test_the_copy_drops_the_keys_that_only_describe_the_preset(self):
        """`preset:` and `summary:` document the preset, not the project's workflow."""
        self.seed("brownfield")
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

    def test_a_preset_that_does_not_exist_is_refused(self):
        with self.assertRaises(Exception) as caught:
            self.project.write("--new-workflow", "mine", "--seed-from", "preset:nope")
        self.assertIn("nope", str(caught.exception))

    def test_a_seeded_workflow_is_editable_like_any_other(self):
        """The point of a preset: it is a start, not a fixed thing."""
        self.seed("brownfield")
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

    def test_brownfield_drafts_the_standard_spec(self):
        project = self.build_with("brownfield")
        nodes = project.nodes_in("specify")
        self.assertIn("draft-spec", nodes)
        self.assertFalse([n for n in nodes if "living" in n or "delta" in n])

    def test_brownfield_numbers_the_folder_against_every_branch(self):
        project = self.build_with("brownfield")
        self.assertIn("resolve-dir-git", project.nodes_in("specify"))

    def test_brownfield_reviews_the_task_list(self):
        project = self.build_with("brownfield")
        self.assertIn("review-gaps", project.nodes_in("tasks"))

    def test_brownfield_stops_for_a_person(self):
        project = self.build_with("brownfield")
        self.assertIn("verify-manually", project.nodes_in("implement"))

    def test_brownfield_checks_the_requirements_between_build_and_record(self):
        nodes = self.build_with("brownfield").nodes_in("implement")
        self.assertLess(nodes.index("implement-exec"), nodes.index("check-requirements"))
        self.assertLess(nodes.index("check-requirements"), nodes.index("record-verified"))

    def test_brownfield_keeps_the_dependency_a_variant_stands_in_for(self):
        """`quality-checklist` reads `draft-spec`; the delta variant stands in for it."""
        project = self.build_with("brownfield")
        self.assertIn("quality-checklist", project.nodes_in("specify"))

    def test_forward_specs_looks_for_the_earlier_spec_before_sizing(self):
        project = self.build_with("forward-specs")
        nodes = project.nodes_in("specify")
        self.assertEqual([n for n in nodes if n != "follow-spec"], assemble.default_order("specify"))
        self.assertEqual(nodes.index("follow-spec") + 1, nodes.index("classify-size"))

    def test_roadmap_asks_after_the_size_and_before_the_draft(self):
        nodes = self.build_with("roadmap").nodes_in("specify")
        self.assertEqual([n for n in nodes if n != "roadmap"], assemble.default_order("specify"))
        self.assertEqual(nodes[nodes.index("roadmap") - 1:nodes.index("roadmap") + 2], ["persist-size", "roadmap", "draft-spec"])

    def test_more_checks_turns_on_every_review_addition_and_the_check_by_hand(self):
        project = self.build_with("more-checks")
        for command, additions in {
            "specify": ["review-first", "code-gaps", "ask-choice"],
            "plan": ["review-first", "options", "verify", "mark-claims", "ask-choice"],
            "tasks": ["tests-in-place"],
            "implement": ["verify-manually"],
        }.items():
            with self.subTest(command=command):
                nodes = project.nodes_in(command)
                self.assertEqual([n for n in nodes if n not in additions], assemble.default_order(command))
                self.assertEqual([n for n in nodes if n in additions], additions)

    def test_turbo_goes_from_a_short_spec_to_the_code(self):
        project = self.build_with("turbo")
        nodes = project.nodes_in("specify")
        self.assertIn("classify-size-simple", nodes)
        self.assertNotIn("classify-size", nodes)
        self.assertFalse([n for n in nodes if n.startswith("quality-checklist")])
        specify = next(s for s in project.graph()["steps"] if s["name"] == "specify")
        simple = next(v for v in specify["decisions"][0]["verdicts"] if v["name"] == "simple")
        self.assertEqual(simple["folds"], ["plan", "tasks"])

    def test_turbo_can_take_a_step_back(self):
        project = self.build_with("turbo")
        project.write("--command", "specify", "--nodes",
                      "resolve-dir,classify-size-simple,persist-size,draft-spec,quality-checklist,branch,finalize,handoff",
                      "--phases", json.dumps([
                          {"name": "gather", "nodes": ["resolve-dir"]},
                          {"name": "classify", "nodes": ["classify-size-simple", "persist-size"]},
                          {"name": "author", "nodes": ["draft-spec", "quality-checklist"]},
                          {"name": "wrap-up", "nodes": ["branch", "finalize", "handoff"]},
                      ]))
        project.build_ok()
        self.assertIn("quality-checklist", project.nodes_in("specify"))

    def test_a_routing_change_reaches_a_turbo_build(self):
        project = self.build_with("turbo")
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
