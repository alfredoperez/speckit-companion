#!/usr/bin/env python3
"""The project command drafts the project file without overwriting, and is declared everywhere a command must be."""
from __future__ import annotations

import json
import re
import unittest
from pathlib import Path

EXT = Path(__file__).resolve().parent.parent
ROOT = EXT.parent.parent
BODY = (EXT / "commands" / "speckit.companion.project.md").read_text(encoding="utf-8")
NAME = "speckit.companion.project"


class ProjectBody(unittest.TestCase):
    def test_five_sections_in_order(self):
        names = ["Mission", "Who it is for", "Non-goals", "Stack", "Current focus"]
        at = [BODY.index(f"## {n}") for n in names]
        self.assertEqual(at, sorted(at))

    def test_limits_length(self):
        self.assertIn("60 lines", BODY)

    def test_never_overwrites(self):
        self.assertIn("Never overwrite it", BODY)
        self.assertIn("already exists", BODY)

    def test_drafts_from_code_without_readme(self):
        self.assertIn("With no README", BODY)

    def test_points_at_the_node(self):
        self.assertIn('"project-context"', BODY)
        self.assertIn("Workflow Builder", BODY)


class ProjectDeclared(unittest.TestCase):
    def test_extension_yml_matches_body_description(self):
        yml = (EXT / "extension.yml").read_text(encoding="utf-8")
        m = re.search(rf"- name: {re.escape(NAME)}\n\s+file: commands/{re.escape(NAME)}\.md\n\s+description: \"(.*)\"", yml)
        self.assertIsNotNone(m, "project missing from extension.yml provides.commands")
        fm = re.search(r'^description: "(.*)"$', BODY, re.M)
        self.assertIsNotNone(fm)
        self.assertEqual(m.group(1), fm.group(1))

    def test_registry_lists_it(self):
        reg = json.loads((ROOT / ".specify" / "extensions" / ".registry").read_text(encoding="utf-8"))
        self.assertIn(NAME, reg["extensions"]["companion"]["registered_commands"]["claude"])

    def test_readme_and_commands_doc_list_it(self):
        self.assertIn(f"`/{NAME}`", (EXT / "README.md").read_text(encoding="utf-8"))
        self.assertIn(f"`{NAME}`", (EXT / "docs" / "commands.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
