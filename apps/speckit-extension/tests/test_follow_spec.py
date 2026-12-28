#!/usr/bin/env python3
"""The optional `follow-spec` step: the list it prints, and what it may link.

Stdlib only.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BODY = (Path(__file__).resolve().parent.parent / "nodes" / "specify" / "follow-spec.md").read_text(encoding="utf-8")
LISTING = re.search(r"<<'PY'\n(.*?)\nPY\n", BODY, re.S).group(1)


class TheListOfEarlierSpecs(unittest.TestCase):

    def listed(self, records: dict) -> str:
        with tempfile.TemporaryDirectory() as root:
            for name, record in records.items():
                folder = Path(root) / "specs" / name
                folder.mkdir(parents=True)
                text = record if isinstance(record, str) else json.dumps(record)
                (folder / ".spec-context.json").write_text(text, encoding="utf-8")
            run = subprocess.run([sys.executable, "-", f"{root}/specs/009-new"], input=LISTING,
                                 capture_output=True, text=True, check=True)
            return run.stdout

    def test_lists_finished_specs_with_their_non_goals(self):
        out = self.listed({
            "001-export": {"status": "completed", "intent": "Export todos", "expectations": ["No import"]},
            "002-open": {"status": "planning", "intent": "Still open"},
        })
        self.assertEqual(out, "001-export | Export todos | non-goals: No import\n")

    def test_leaves_out_a_spec_another_one_replaced(self):
        out = self.listed({
            "001-export": {"status": "completed", "intent": "Export todos"},
            "002-export-csv": {"status": "completed", "intent": "Export as CSV", "supersedes": "specs/001-export"},
        })
        self.assertNotIn("001-export |", out)
        self.assertIn("002-export-csv |", out)

    def test_one_broken_record_does_not_hide_the_others(self):
        out = self.listed({"001-broken": "{", "002-list": "[]", "003-fine": {"status": "archived", "intent": "Fine\nas is", "expectations": "none"}})
        self.assertIn("001-broken | record not readable", out)
        self.assertIn("002-list | record not readable", out)
        self.assertIn("003-fine | Fine as is | non-goals: none\n", out)


class WhatItMayLink(unittest.TestCase):

    def test_waits_for_an_answer_and_records_it(self):
        self.assertIn("**Your choice**", BODY)
        self.assertIn('"id": "follow-spec", "by": "you"', BODY)

    def test_unattended_links_only_a_named_spec(self):
        named, unattended, asked = (BODY.index(text) for text in (
            "The request itself names that spec", "**Unattended**", "show the person what you found"))
        self.assertLess(named, unattended)
        self.assertLess(unattended, asked)
        self.assertIn("not linked, nobody to ask", BODY[unattended:asked])

    def test_an_empty_search_is_recorded(self):
        empty = BODY[BODY.index("With no match"):BODY.index("With a match")]
        self.assertIn("--set no_earlier_spec=true", empty)

    def test_writes_the_link_itself(self):
        self.assertIn("--set extends=<folder>", BODY)


if __name__ == "__main__":
    unittest.main()
