#!/usr/bin/env python3
"""Both size steps print what they chose, honor what the request asked for, and guard high-risk changes."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

EXT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(EXT / "scripts"))

from assemble_nodes import assemble_command, default_order  # noqa: E402

TURBO_ORDER = ["classify-size-simple" if n == "classify-size" else n for n in default_order("specify")]


def node(body: str, node_id: str) -> str:
    start = body.index(f"<!-- speckit-companion:node {node_id} -->")
    return body[start:body.index(f"<!-- /speckit-companion:node {node_id} -->", start)]


class SizeSteps(unittest.TestCase):
    def setUp(self):
        self.shipped = node(assemble_command("specify"), "classify-size")
        self.small = node(assemble_command("specify", order=TURBO_ORDER), "classify-size-simple")

    def test_both_print_one_line_with_the_size_and_the_reason(self):
        for body in (self.shipped, self.small):
            self.assertEqual(body.count("[companion] Size: <"), 1)
            self.assertIn("(<reason>).", body)
            self.assertIn("touches <the high-risk item>, so the full pipeline runs", body)

    def test_the_reason_names_the_test_that_decided(self):
        classify = (EXT / "commands" / "speckit.companion.classify.md").read_text(encoding="utf-8")
        for body in (self.shipped, classify):
            for reason in ("understood, contained risk, resumable from the diff", "not understood: <",
                           "risk not contained: touches <", "not resumable from the diff: <"):
                self.assertIn(f"`{reason}", body)
        self.assertIn("`risk not contained: touches <", self.small)

    def test_the_shipped_step_takes_the_size_the_request_states(self):
        self.assertIn("A size the request states wins over this rule.", self.shipped)
        self.assertIn("a stated simple still runs the full pipeline", self.shipped)
        self.assertIn("\"a simple login form\" states no size", self.shipped)

    def test_the_small_step_keeps_the_high_risk_guard_and_the_word_of_the_request(self):
        self.assertIn("**Contained risk**: it touches none of these", self.small)
        self.assertIn("The verdict is `normal` and the full pipeline runs.", self.small)
        self.assertIn("It says to run the full pipeline on this change.", self.small)

    def test_a_request_that_breaks_a_rule_is_never_small(self):
        for body in (self.shipped, self.small):
            risk = next(l for l in body.splitlines() if "**Contained risk**: it touches none of these" in l)
            self.assertIn(".specify/memory/constitution.md", risk)

    def test_the_small_step_leaves_no_open_question(self):
        self.assertIn("leave no `[NEEDS CLARIFICATION]` marker", self.small)
        draft = node(assemble_command("specify", order=TURBO_ORDER), "draft-spec")
        self.assertIn("or none when the size step above says to leave none", draft)

    def test_an_auto_run_repeats_the_size_to_the_person(self):
        self.assertIn("repeat its `[companion] Size:` line to the person", assemble_command("auto"))


if __name__ == "__main__":
    unittest.main()
