#!/usr/bin/env python3
"""A project can replace a node's instructions with its own.

A recipe could already drop, add and reorder nodes, and hooks could add text
around them — but the text *inside* a node was the extension's alone. That left
the most common ask ("we write specs differently here") with nowhere to go
except forking the extension.

A node file under `.specify/companion/nodes/<command>/<id>.md` now wins over the
shipped one of the same id. These tests hold the two halves of that: the
replacement reaches the built body, and the shipped bodies cannot move because
of it — parity never points at a project.

Stdlib `unittest` only.
"""
from __future__ import annotations

import importlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

EXT = Path(__file__).resolve().parent.parent
SCRIPTS = EXT / "scripts"
sys.path.insert(0, str(SCRIPTS))

import _command_parts as cp  # noqa: E402

graph_mod = importlib.import_module("pipeline-graph")

OURS = "Draft the spec the way THIS TEAM writes specs."


def project_replacing(command: str, node_id: str) -> tempfile.TemporaryDirectory:
    """A project whose own copy of one node says something recognisable."""
    tmp = tempfile.TemporaryDirectory()
    own = Path(tmp.name) / cp.PROJECT_NODES_REL / command
    own.mkdir(parents=True)
    (own / f"{node_id}.md").write_text(
        f"name: Draft the spec (ours)\nkind: author\nwrites: spec.md\n---\n\n{OURS}\n",
        encoding="utf-8",
    )
    return tmp


class ReplacementIsScopedToOneProject(unittest.TestCase):
    def tearDown(self):
        cp.use_project_nodes(None)

    def test_without_a_project_only_the_shipped_node_is_read(self):
        path, replaced = cp.node_source("specify", "draft-spec")
        self.assertFalse(replaced)
        self.assertTrue(path.startswith(str(EXT)))

    def test_a_project_without_its_own_copy_still_reads_the_shipped_node(self):
        with tempfile.TemporaryDirectory() as empty:
            cp.use_project_nodes(empty)
            _path, replaced = cp.node_source("specify", "draft-spec")
        self.assertFalse(replaced)

    def test_a_projects_own_copy_wins(self):
        with project_replacing("specify", "draft-spec") as project:
            cp.use_project_nodes(project)
            path, replaced = cp.node_source("specify", "draft-spec")
            _meta, body = cp.read_node("specify", "draft-spec")
        self.assertTrue(replaced)
        self.assertTrue(path.startswith(project))
        self.assertIn(OURS, body)


class ReplacementReachesTheBuiltBody(unittest.TestCase):
    def test_the_built_command_carries_the_projects_words(self):
        with project_replacing("specify", "draft-spec") as project:
            result = subprocess.run(
                [sys.executable, str(SCRIPTS / "build-pipeline.py"), "--project", project],
                capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            built = (Path(project) / ".specify" / "extensions" / "companion" / "commands"
                     / "speckit.companion.specify.md").read_text(encoding="utf-8")

        self.assertIn(OURS, built)
        self.assertIn("1 node replaced", result.stdout)
        self.assertIn("specify: draft-spec", result.stdout)

    def test_the_builder_says_which_node_is_the_projects_and_where_it_lives(self):
        with project_replacing("specify", "draft-spec") as project:
            graph = graph_mod.build_graph(project)
        cp.use_project_nodes(None)

        specify = next(s for s in graph["steps"] if s["name"] == "specify")
        self.assertEqual(specify["changes"]["replaced"], ["draft-spec"])
        self.assertTrue(graph["customised"])

        nodes = {n["id"]: n for phase in specify["phases"] for n in phase["nodes"]}
        self.assertTrue(nodes["draft-spec"]["replaced"])
        self.assertTrue(nodes["draft-spec"]["source"].startswith(project))
        # Every other node still points at the file it actually came from, so
        # opening one in the builder opens instructions and not an assembled body.
        self.assertFalse(nodes["resolve-dir"]["replaced"])
        self.assertTrue(Path(nodes["resolve-dir"]["source"]).is_file())


class ARewrittenNodeIsStillTheSameNode(unittest.TestCase):
    """A copy that dropped the frontmatter should not lose the node's name."""

    def test_it_keeps_the_shipped_name_when_the_copy_has_none(self):
        with tempfile.TemporaryDirectory() as project:
            own = Path(project) / cp.PROJECT_NODES_REL / "specify"
            own.mkdir(parents=True)
            (own / "handoff.md").write_text("Hand it over our way.\n", encoding="utf-8")
            graph = graph_mod.build_graph(project)
        cp.use_project_nodes(None)

        specify = next(s for s in graph["steps"] if s["name"] == "specify")
        node = next(n for p in specify["phases"] for n in p["nodes"] if n["id"] == "handoff")
        self.assertTrue(node["replaced"])
        # Not "handoff" — that is the handle, and this is the same node.
        self.assertEqual(node["name"], "Hand off to the next step")

    def test_the_copy_s_own_name_wins_when_it_has_one(self):
        with tempfile.TemporaryDirectory() as project:
            own = Path(project) / cp.PROJECT_NODES_REL / "specify"
            own.mkdir(parents=True)
            (own / "handoff.md").write_text(
                "---\nid: handoff\nname: Our handover\n---\n\nOurs.\n", encoding="utf-8")
            graph = graph_mod.build_graph(project)
        cp.use_project_nodes(None)

        specify = next(s for s in graph["steps"] if s["name"] == "specify")
        node = next(n for p in specify["phases"] for n in p["nodes"] if n["id"] == "handoff")
        self.assertEqual(node["name"], "Our handover")


class AWholeStepCanBeHandedToOneDocument(unittest.TestCase):
    """Replacing what a step DOES, not each node it happens to be made of.

    A recipe could only name nodes that ship, so "use their plan instead of
    ours" meant rewriting six shipped nodes in place. A step can now be handed
    to one node the project wrote.
    """

    def project_with_own_step(self):
        tmp = tempfile.TemporaryDirectory()
        own = Path(tmp.name) / cp.PROJECT_NODES_REL / "plan"
        own.mkdir(parents=True)
        (own / "our-plan.md").write_text(
            "---\nid: our-plan\nname: Plan, our way\nkind: author\nwrites: plan.md\n---\n\n"
            "Write the plan the way we adapted it.\n", encoding="utf-8")
        (Path(tmp.name) / ".specify").mkdir(exist_ok=True)
        (Path(tmp.name) / ".specify" / "companion.yml").write_text(
            "commands:\n  plan:\n    nodes: [our-plan]\n", encoding="utf-8")
        return tmp

    def tearDown(self):
        cp.use_project_nodes(None)

    def test_the_step_becomes_the_projects_document(self):
        with self.project_with_own_step() as project:
            result = subprocess.run(
                [sys.executable, str(SCRIPTS / "build-pipeline.py"), "--project", project],
                capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            body = (Path(project) / ".specify" / "extensions" / "companion" / "commands"
                    / "speckit.companion.plan.md").read_text(encoding="utf-8")

        self.assertIn("Write the plan the way we adapted it.", body)
        # The shipped nodes are gone from the step, not merely reordered.
        self.assertNotIn("speckit-companion:node gather-context", body)
        self.assertNotIn("speckit-companion:node constitution-check", body)

    def test_the_artifact_is_attributed_to_the_projects_node(self):
        with self.project_with_own_step() as project:
            graph = graph_mod.build_graph(project)
        plan = next(s for s in graph["steps"] if s["name"] == "plan")
        self.assertEqual(plan["artifacts"], ["plan.md"])
        node = plan["phases"][0]["nodes"][0]
        self.assertEqual(node["id"], "our-plan")
        self.assertTrue(node["replaced"])

    def test_a_name_that_is_neither_shipped_nor_written_is_still_refused(self):
        build = importlib.import_module("build-pipeline")
        with tempfile.TemporaryDirectory() as project:
            specify = Path(project) / ".specify"
            specify.mkdir()
            (specify / "companion.yml").write_text(
                "commands:\n  plan:\n    nodes: [invented]\n", encoding="utf-8")
            with self.assertRaises(build.BuildError) as caught:
                build.use_project_nodes(project)
                build.plan_build(build.load_config(project))
        self.assertIn("invented", str(caught.exception))


class ParityNeverPointsAtAProject(unittest.TestCase):
    """A project's replacement must not be able to move the shipped bodies."""

    def test_the_build_check_passes_while_a_project_replaces_a_node(self):
        with project_replacing("specify", "draft-spec") as project:
            cp.use_project_nodes(project)
            try:
                result = subprocess.run(
                    [sys.executable, str(SCRIPTS / "build.py"), "--check"],
                    capture_output=True, text=True,
                )
            finally:
                cp.use_project_nodes(None)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


class TheWorktreeVariant(unittest.TestCase):
    """Starting a spec in its own worktree is offered in place of resolve-dir and never runs unless picked."""

    ORDER = "resolve-dir-worktree,classify-size,persist-size,draft-spec,quality-checklist,branch,finalize,handoff"
    PHASES = json.dumps([
        {"name": "gather", "nodes": ["resolve-dir-worktree"]},
        {"name": "classify", "nodes": ["classify-size", "persist-size"]},
        {"name": "author", "nodes": ["draft-spec", "quality-checklist"]},
        {"name": "wrap-up", "nodes": ["branch", "finalize", "handoff"]},
    ])

    def setUp(self):
        from builder_harness import Project
        self.project = Project()
        self.addCleanup(self.project.close)

    def test_the_panel_offers_it_in_place_of_resolve_dir_with_a_summary(self):
        specify = next(s for s in self.project.graph()["steps"] if s["name"] == "specify")
        resolve = next(n for p in specify["phases"] for n in p["nodes"] if n["id"] == "resolve-dir")
        offered = {v["id"]: v for v in resolve["variants"]}
        self.assertIn("resolve-dir-worktree", offered)
        self.assertIn("worktree", offered["resolve-dir-worktree"]["summary"])

    def test_the_default_specify_never_makes_a_worktree(self):
        self.project.build_ok()
        self.assertNotIn("resolve-dir-worktree", self.project.nodes_in("specify"))
        self.assertNotIn("--worktree", self.project.body("specify"))

    def test_picked_it_replaces_resolve_dir_and_calls_mint_with_worktree(self):
        self.project.write("--command", "specify", "--phases", self.PHASES, "--nodes", self.ORDER)
        self.project.build_ok()
        self.assertIn("resolve-dir-worktree", self.project.nodes_in("specify"))
        self.assertNotIn("resolve-dir", self.project.nodes_in("specify"))
        self.assertIn("mint-spec-dir.py --worktree", self.project.body("specify"))


class TheAskFirstAddOn(unittest.TestCase):
    """Asking before drafting an unclear request is offered as an add-on and never runs unless picked."""

    ORDER = "resolve-dir,ask-first,classify-size,persist-size,draft-spec,quality-checklist,branch,finalize,handoff"
    PHASES = json.dumps([
        {"name": "gather", "nodes": ["resolve-dir", "ask-first"]},
        {"name": "classify", "nodes": ["classify-size", "persist-size"]},
        {"name": "author", "nodes": ["draft-spec", "quality-checklist"]},
        {"name": "wrap-up", "nodes": ["branch", "finalize", "handoff"]},
    ])
    NOTICE = "[companion] Request is unclear — asking before drafting."

    def setUp(self):
        from builder_harness import Project
        self.project = Project()
        self.addCleanup(self.project.close)

    def test_the_panel_offers_it_as_a_specify_add_on(self):
        specify = next(s for s in self.project.graph()["steps"] if s["name"] == "specify")
        self.assertIn("ask-first", specify["addOns"])

    def test_the_default_specify_never_asks_first(self):
        self.project.build_ok()
        self.assertNotIn("ask-first", self.project.nodes_in("specify"))
        self.assertNotIn(self.NOTICE, self.project.body("specify"))

    def test_picked_it_runs_before_the_size_check_and_stops_unattended(self):
        self.project.write("--command", "specify", "--phases", self.PHASES, "--nodes", self.ORDER)
        self.project.build_ok()
        nodes = self.project.nodes_in("specify")
        self.assertLess(nodes.index("ask-first"), nodes.index("classify-size"))
        body = self.project.body("specify")
        self.assertIn(self.NOTICE, body)
        self.assertIn('"id": "ask-first-<n>", "by": "you"', body)
        self.assertIn('"note": "Asked first: <the question>"', body)
        self.assertIn("stop before drafting", body)


class TheProjectContextAddOn(unittest.TestCase):
    """Reading the project file before drafting is offered as an add-on and never runs unless picked."""

    ORDER = "resolve-dir,project-context,classify-size,persist-size,draft-spec,quality-checklist,branch,finalize,handoff"
    PHASES = json.dumps([
        {"name": "gather", "nodes": ["resolve-dir", "project-context"]},
        {"name": "classify", "nodes": ["classify-size", "persist-size"]},
        {"name": "author", "nodes": ["draft-spec", "quality-checklist"]},
        {"name": "wrap-up", "nodes": ["branch", "finalize", "handoff"]},
    ])

    def setUp(self):
        from builder_harness import Project
        self.project = Project()
        self.addCleanup(self.project.close)

    def test_the_panel_offers_it_as_a_specify_add_on(self):
        specify = next(s for s in self.project.graph()["steps"] if s["name"] == "specify")
        self.assertIn("project-context", specify["addOns"])

    def test_the_default_specify_never_reads_the_project_file(self):
        self.project.build_ok()
        self.assertNotIn("project-context", self.project.nodes_in("specify"))
        self.assertNotIn(".specify/memory/project.md", self.project.body("specify"))

    def test_picked_it_reads_the_file_before_drafting_and_checks_non_goals(self):
        self.project.write("--command", "specify", "--phases", self.PHASES, "--nodes", self.ORDER)
        self.project.build_ok()
        nodes = self.project.nodes_in("specify")
        self.assertLess(nodes.index("project-context"), nodes.index("draft-spec"))
        body = self.project.body("specify")
        self.assertIn("[companion] No project file at .specify/memory/project.md; drafting without it.", body)
        self.assertIn("[companion] Project file is over 60 lines; keep it short.", body)
        self.assertIn('"note": "Against project non-goal: <FR id> conflicts with <the non-goal>"', body)
        self.assertIn("in the same pass as the spec's self-check, not now", body)
        self.assertLess(body.index("Against project non-goal"), body.index("Self-check the spec once"))


class TheAskChoiceAddOns(unittest.TestCase):
    """Asking an open choice is an add-on in specify and plan, and never runs unless picked."""

    ORDERS = {
        "specify": "resolve-dir,classify-size,persist-size,draft-spec,review-first,quality-checklist,ask-choice,branch,finalize,handoff",
        "plan": "size-budget,gather-context,plan-doc,review-first,pick-blocks,constitution-check,side-files,mark-claims,verify,ask-choice,handoff",
    }

    def setUp(self):
        from builder_harness import Project
        self.project = Project()
        self.addCleanup(self.project.close)

    def test_the_panel_offers_them_and_the_defaults_leave_them_out(self):
        self.project.build_ok()
        steps = {s["name"]: s for s in self.project.graph()["steps"]}
        for command, node in (("specify", "ask-choice"), ("plan", "ask-choice"), ("plan", "mark-claims")):
            self.assertIn(node, steps[command]["addOns"])
            self.assertNotIn(node, self.project.nodes_in(command))

    def test_picked_they_ask_before_the_step_moves_on_and_stop_when_nobody_can_answer(self):
        for command, following in (("specify", "branch"), ("plan", "handoff")):
            with self.subTest(command=command):
                self.project.write("--command", command, "--nodes", self.ORDERS[command])
                self.project.build_ok()
                nodes = self.project.nodes_in(command)
                self.assertEqual(nodes.index("ask-choice") + 1, nodes.index(following))
                body = self.project.body(command)
                self.assertIn(f'"id": "ask-choice-{command}", "by": "you"', body)
                self.assertIn("or an approved gate does not: ask again", body)
                self.assertIn("or the input says `workflow engine step`): never pick for them", body)

    def test_without_review_first_the_recipe_is_refused(self):
        for command, order in self.ORDERS.items():
            with self.subTest(command=command), self.assertRaises(Exception) as refused:
                self.project.write("--command", command, "--nodes", order.replace("review-first,", ""))
                self.project.build_ok()
            self.assertIn("review-first", str(refused.exception))


class TheCiteFieldsAddOn(unittest.TestCase):
    """Citing constrained fields is a tasks add-on, and never runs unless picked."""

    CITES = "`data-model.md` plus its exact `Entity.field`"

    def setUp(self):
        from builder_harness import Project
        self.project = Project()
        self.addCleanup(self.project.close)

    def test_the_default_tasks_command_asks_for_no_citation(self):
        self.project.build_ok()
        self.assertNotIn(self.CITES, self.project.body("tasks"))

    def test_picked_it_asks_the_code_tasks_for_one(self):
        self.project.write("--command", "tasks", "--nodes", "size-budget,tasks-doc,cite-fields,handoff")
        self.project.build_ok()
        self.assertIn(self.CITES, self.project.body("tasks"))


if __name__ == "__main__":
    unittest.main()
