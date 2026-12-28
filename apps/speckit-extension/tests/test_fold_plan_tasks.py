#!/usr/bin/env python3
"""`--fold plan,tasks`: a simple spec's plan and tasks recorded in one writer call."""

from __future__ import annotations

import contextlib
import importlib
import io
import json
import os
import sys
import tempfile
import unittest
from unittest import mock
from datetime import datetime
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"
NODES = Path(__file__).resolve().parent.parent / "nodes"
sys.path.insert(0, str(SCRIPTS))
wc = importlib.import_module("write-context")

FOLD = [("plan", "start"), ("plan", "complete"), ("tasks", "start"), ("tasks", "complete")]


def _ctx(feature_dir: Path) -> dict:
    return json.loads((feature_dir / ".spec-context.json").read_text())


def _boundaries(ctx: dict) -> list:
    return [
        h for h in ctx["history"]
        if h["step"] in ("plan", "tasks") and h.get("substep") is None and h.get("task") is None
    ]


class FoldPlanTasksTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.fd = Path(self._tmp.name) / "specs" / "_zzz-fold"
        self.fd.mkdir(parents=True)
        self._cwd = os.getcwd()
        os.chdir(self._tmp.name)
        wc.update_context(self.fd, "specify", "specifying", "extension", "start")
        wc.update_context(self.fd, "specify", "specified", "extension", "complete")

    def tearDown(self) -> None:
        os.chdir(self._cwd)
        self._tmp.cleanup()

    def _run(self, *argv: str) -> int:
        argv = ["write-context.py", "--feature-dir", str(self.fd), *argv]
        with mock.patch.object(sys, "argv", argv), \
                contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            return wc.main()

    def test_records_four_boundaries_in_order(self) -> None:
        self.assertEqual(self._run("--fold", "plan,tasks", "--by", "extension"), 0)
        ctx = _ctx(self.fd)
        got = _boundaries(ctx)
        self.assertEqual([(h["step"], h["kind"]) for h in got], FOLD)
        self.assertTrue(all(h["by"] == "extension" for h in got))
        self.assertEqual((ctx["currentStep"], ctx["status"]), ("tasks", "ready-to-implement"))

    def _printed(self, *argv: str) -> str:
        out = io.StringIO()
        with mock.patch.object(sys, "argv", ["write-context.py", "--feature-dir", str(self.fd), *argv]), \
                contextlib.redirect_stdout(out):
            wc.main()
        return out.getvalue()

    def test_says_what_was_skipped_and_how_to_get_it_back(self) -> None:
        self._run("--set", "size=simple")
        out = self._printed("--fold", "plan,tasks")
        self.assertEqual(out.count("[companion] Skipped plan and tasks: this change was sized simple."), 1)
        self.assertIn('"run the full pipeline on this"', out)
        self.assertIn('"run the full pipeline on this"', (NODES / "specify" / "classify-size.md").read_text())

    def test_a_fold_of_plan_alone_names_only_plan(self) -> None:
        self._run("--set", "size=simple")
        self.assertIn("[companion] Skipped plan: ", self._printed("--fold", "plan"))

    def test_a_workflow_without_a_size_check_mentions_no_size(self) -> None:
        out = self._printed("--fold", "plan,tasks")
        self.assertIn("[companion] Skipped plan and tasks, as this workflow does.", out)
        self.assertNotIn("sized", out)

    def test_the_step_passes_the_skipped_line_on(self) -> None:
        self.assertIn("[companion] Skipped", (NODES / "specify" / "finalize.md").read_text())

    def test_stamps_strictly_increase(self) -> None:
        self._run("--fold", "plan,tasks")
        stamps = [datetime.fromisoformat(h["at"].replace("Z", "+00:00")) for h in _boundaries(_ctx(self.fd))]
        self.assertTrue(all(a < b for a, b in zip(stamps, stamps[1:])), stamps)

    def test_second_fold_changes_nothing(self) -> None:
        self._run("--fold", "plan,tasks")
        before = (self.fd / ".spec-context.json").read_bytes()
        self.assertEqual(self._run("--fold", "plan,tasks"), 0)
        self.assertEqual((self.fd / ".spec-context.json").read_bytes(), before)

    def test_partial_fold_is_completed_without_duplicates(self) -> None:
        wc.update_context(self.fd, "plan", None, "extension", "start")
        self._run("--fold", "plan,tasks")
        self.assertEqual([(h["step"], h["kind"]) for h in _boundaries(_ctx(self.fd))], FOLD)

    def test_out_of_order_partial_is_left_alone(self) -> None:
        wc.update_context(self.fd, "plan", None, "extension", "complete")
        before = (self.fd / ".spec-context.json").read_bytes()
        self.assertEqual(self._run("--fold", "plan,tasks"), 0)
        self.assertEqual((self.fd / ".spec-context.json").read_bytes(), before)

    def test_shipped_spec_is_left_alone(self) -> None:
        ctx = _ctx(self.fd)
        ctx["status"] = "completed"
        (self.fd / ".spec-context.json").write_text(json.dumps(ctx))
        self._run("--fold", "plan,tasks")
        self.assertEqual(_boundaries(_ctx(self.fd)), [])

    def test_never_moves_a_later_spec_backward(self) -> None:
        self._run("--fold", "plan,tasks")
        wc.update_context(self.fd, "implement", "implementing", "extension", "start")
        before = (self.fd / ".spec-context.json").read_bytes()
        self.assertEqual(self._run("--fold", "plan,tasks"), 0)
        self.assertEqual((self.fd / ".spec-context.json").read_bytes(), before)

    def test_folding_plan_alone_leaves_tasks_to_run(self) -> None:
        self.assertEqual(self._run("--fold", "plan"), 0)
        ctx = _ctx(self.fd)
        self.assertEqual([(h["step"], h["kind"]) for h in _boundaries(ctx)], FOLD[:2])
        self.assertEqual((ctx["currentStep"], ctx["status"]), ("plan", "planned"))

    def test_other_values_are_a_caller_error(self) -> None:
        self.assertEqual(self._run("--fold", "tasks"), 2)
        self.assertEqual(_boundaries(_ctx(self.fd)), [])
        self.fd = self.fd.parent / "missing"
        self.assertEqual(self._run("--fold", "tasks"), 2)

    def test_finalize_holds_one_fold_line(self) -> None:
        body = (NODES / "specify" / "finalize.md").read_text()
        self.assertEqual(body.count("--fold plan,tasks"), 1)
        self.assertNotIn("--step plan", body)
        self.assertNotIn("--step tasks", body)


if __name__ == "__main__":
    unittest.main()
