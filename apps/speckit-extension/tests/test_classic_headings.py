#!/usr/bin/env python3
"""Classic's documents keep the headings of the Spec Kit release pinned in `fixtures/spec-kit-<version>/`.

To move to a newer release, copy its three `templates/*-template.md` files into a folder
named for it and change `SPEC_KIT`. Stdlib only.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scripts"))
sys.path.insert(0, str(HERE))

import template_render  # noqa: E402
from builder_harness import Project  # noqa: E402

SPEC_KIT = "1.5.1"
PINNED = HERE / "fixtures" / f"spec-kit-{SPEC_KIT}"
#: The node that writes or checks each document.
AUTHORS = {
    "specify": ("draft-spec-classic", "quality-checklist-classic"),
    "plan": ("plan-doc-classic", "constitution-check-classic"),
    "tasks": ("tasks-doc-classic",),
}
#: Opens a plan only while a question about a project rule waits for its answer.
WHILE_WAITING = "Decisions needed"
_HEADING = re.compile(r"^#{1,6} .+$", re.M)


def headings(text: str) -> list:
    return _HEADING.findall(re.sub(r"```.*?```", "", text, flags=re.S))


def template(command: str) -> str:
    return template_render.DEFAULT_TEMPLATE_BY_COMMAND[command]


def node_text(body: str, node: str) -> str:
    return body.split(f"<!-- speckit-companion:node {node} -->")[1].split(
        f"<!-- /speckit-companion:node {node} -->")[0]


class ClassicFollowsSpecKit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.project = Project()
        cls.addClassCleanup(cls.project.close)
        shutil.copytree(PINNED, cls.project.root / ".specify" / "templates")
        cls.project.write("--new-workflow", "mine", "--seed-from", "preset:classic")
        cls.project.build_ok()

    def test_the_template_each_step_follows_has_the_stock_headings(self):
        for command in AUTHORS:
            name = template(command)
            with self.subTest(document=name, spec_kit=SPEC_KIT):
                built = self.project.root / ".specify" / "companion" / "built" / name
                self.assertEqual(headings(built.read_text(encoding="utf-8")),
                                 headings((PINNED / name).read_text(encoding="utf-8")))

    def test_each_writer_is_sent_to_that_template(self):
        for command, nodes in AUTHORS.items():
            with self.subTest(command=command):
                text = node_text(self.project.body(command), nodes[0])
                self.assertIn(f"`.specify/companion/built/{template(command)}`", text)
                self.assertIn("no other heading", text)

    def test_no_step_asks_for_a_section_the_template_does_not_have(self):
        for command, nodes in AUTHORS.items():
            stock = set(template_render.section_names(
                (PINNED / template(command)).read_text(encoding="utf-8")))
            body = self.project.body(command)
            text = "\n".join(node_text(body, node) for node in nodes)
            asked = re.findall(r"`#{2,3} ([^`]+)`", text)
            for lead in re.findall(r"^   - (\*\*.+)$", node_text(body, nodes[0]), re.M):
                asked += re.findall(r"\*\*([^*]+)\*\*", re.split(r": | names | keep ", lead)[0])
            self.assertGreaterEqual(len(asked), 5, f"{command}: the sections to compare were not found")
            for section in set(asked) - {WHILE_WAITING}:
                with self.subTest(document=template(command), section=section):
                    self.assertTrue(section in stock or any(s.startswith(f"{section}: ") for s in stock),
                                    f"not a heading of Spec Kit {SPEC_KIT}")

    def test_a_waiting_question_leaves_no_heading_behind(self):
        text = node_text(self.project.body("plan"), "constitution-check-classic")
        self.assertIn("delete the whole `## Decisions needed` section", text)
        self.assertIn("With none, keep that heading", text)

    def test_nothing_that_adds_to_a_document_runs(self):
        for command in ("plan", "tasks"):
            self.assertFalse({"size-budget", "pick-blocks"} & set(self.project.nodes_in(command)))

    def test_no_size_skips_a_step_or_writes_a_shorter_document(self):
        self.assertFalse({"classify-size", "persist-size", "branch"} & set(self.project.nodes_in("specify")))
        self.assertNotIn("--fold", self.project.body("specify"))
        for command in ("specify", "plan", "tasks"):
            self.assertNotRegex(self.project.body(command), r"size budget|`simple`|verdict")
        spec = self.project.root / "specs" / "001-tiny"
        spec.mkdir(parents=True)
        (spec / ".spec-context.json").write_text(json.dumps({
            "currentStep": "specify", "status": "specified", "history": [
                {"step": "specify", "kind": "complete", "at": "2026-12-28T10:00:00Z", "by": "extension"}]}))
        route = subprocess.run(
            [sys.executable, str(HERE.parent / "scripts" / "workflow-state.py"), "route", "--feature-dir", str(spec)],
            capture_output=True, text=True, cwd=self.project.root)
        self.assertIn("plan, tasks, implement", route.stdout, route.stderr)

    def test_the_sections_older_classic_workflows_name_have_the_stock_headings(self):
        for fragment, command in (("stories-classic", "specify"), ("technical-context-classic", "plan")):
            with self.subTest(fragment=fragment):
                stock = (PINNED / template(command)).read_text(encoding="utf-8")
                path = Path(template_render.SHIPPED_FRAGMENTS) / f"{fragment}.md"
                text = path.read_text(encoding="utf-8")
                section = template_render._frontmatter(text)["section"]
                swapped = template_render.replace_section(
                    stock, section, template_render._strip_frontmatter(text))
                self.assertEqual(headings(swapped), headings(stock))


if __name__ == "__main__":
    unittest.main()
