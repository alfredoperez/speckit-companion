"""Clarify, analyze and checklist: every run is in the history and none moves the spec."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

WRITER = Path(__file__).resolve().parents[1] / "scripts" / "write-context.py"


class SideSteps(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name).resolve()
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)
        self.spec = self.root / "specs" / "001-x"
        self.spec.mkdir(parents=True)
        (self.root / ".specify").mkdir()
        (self.root / ".specify" / "feature.json").write_text(
            json.dumps({"feature_directory": "specs/001-x"}), encoding="utf-8")

    def write(self, *args, stdin=""):
        subprocess.run([sys.executable, str(WRITER), *args], cwd=self.root, input=stdin,
                       capture_output=True, text=True, check=True)

    def at(self, status, step):
        (self.spec / ".spec-context.json").write_text(json.dumps({
            "workflow": "speckit", "specName": "X", "branch": "main", "currentStep": step, "status": status,
            "history": []}), encoding="utf-8")

    def ctx(self):
        return json.loads((self.spec / ".spec-context.json").read_text(encoding="utf-8"))

    def runs(self):
        return [(h["step"], h["kind"]) for h in self.ctx()["history"]]

    def test_every_run_is_recorded_and_the_spec_stays_where_it_was(self):
        for step, status, current in (("clarify", "planned", "plan"), ("analyze", "completed", "implement"),
                                      ("checklist", "specified", "specify")):
            with self.subTest(step=step):
                self.at(status, current)
                for _ in range(2):
                    self.write("--hook", "start", "--step", step)
                    self.write("--hook", "finish", "--step", step)
                self.assertEqual(self.runs(), [(step, "start"), (step, "complete")] * 2)
                self.assertEqual((self.ctx()["status"], self.ctx()["currentStep"]), (status, current))

    def test_two_writers_reporting_one_run_record_it_once(self):
        self.at("tasking", "tasks")
        self.write("--step", "analyze", "--kind", "start")
        self.write("--hook", "start", "--step", "analyze")
        self.write("--hook", "finish", "--step", "analyze")
        self.write("--step", "analyze", "--finish", "--by", "ai")
        self.assertEqual(self.runs(), [("analyze", "start"), ("analyze", "complete")])

    def test_a_spec_with_no_record_takes_its_place_from_its_files(self):
        (self.spec / "spec.md").write_text("# X\n", encoding="utf-8")
        (self.spec / "plan.md").write_text("# Plan\n", encoding="utf-8")
        self.write("--hook", "start", "--step", "checklist")
        self.assertEqual((self.ctx()["status"], self.ctx()["currentStep"]), ("planned", "plan"))

    def test_a_typed_command_opens_the_run_in_both_spellings(self):
        for prompt in ("/speckit.checklist security", "$speckit-checklist security"):
            with self.subTest(prompt=prompt):
                self.at("specified", "specify")
                self.write("--event", "user_prompt_submit", stdin=json.dumps({"prompt": prompt}))
                self.assertEqual(self.runs(), [("checklist", "start")])

    def test_a_codex_plan_command_starts_plan(self):
        self.at("specified", "specify")
        self.write("--event", "user_prompt_submit", stdin=json.dumps({"prompt": "$speckit-plan"}))
        self.assertEqual((self.runs(), self.ctx()["status"]), ([("plan", "start")], "planning"))


if __name__ == "__main__":
    unittest.main()
