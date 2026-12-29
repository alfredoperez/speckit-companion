#!/usr/bin/env python3
"""The optional step that tries the visible requirements and the project's flows in the running app."""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from builder_harness import Project

EXT = Path(__file__).resolve().parent.parent
NODE = (EXT / "nodes" / "implement" / "try-in-app.md").read_text(encoding="utf-8")
WRITER = EXT / "scripts" / "write-context.py"
ORDER = ["implement-exec", "check-requirements", "try-in-app", "record-verified", "complete", "handoff"]


class TryInApp(unittest.TestCase):
    def setUp(self) -> None:
        self.project = Project()
        self.addCleanup(self.project.close)

    def implement(self) -> dict:
        return next(s for s in self.project.graph()["steps"] if s["name"] == "implement")

    def test_no_shipped_workflow_runs_it(self) -> None:
        shipped = [*(EXT / "commands").glob("*.md"), *(EXT / "workflows").rglob("*.yml")]
        self.assertTrue(shipped)
        for path in shipped:
            self.assertNotIn("try-in-app", path.read_text(encoding="utf-8"), path.name)

    def test_the_builder_offers_it_with_a_name_and_one_sentence(self) -> None:
        self.assertIn("try-in-app", self.implement()["addOns"])
        name, summary = (re.search(rf"^{key}: (.+)$", NODE, re.M).group(1) for key in ("name", "summary"))
        self.assertEqual(name, "Try it in the running app")
        self.assertEqual(summary.count("."), 1)

    def test_a_project_turns_it_on_beside_its_app_and_builds(self) -> None:
        app = ('app:\n  start: "npm run dev"\n  url: "http://localhost:5173"\n'
               '  flows:\n    - "Sign in, add a todo, reload: the todo is still there"\n')
        self.project.set_config(app)
        self.project.write("--command", "implement", "--nodes", ",".join(ORDER))
        self.project.build_ok()
        self.assertEqual(self.project.nodes_in("implement"), ORDER)
        self.assertIn(app, self.project.config_text())

    def test_a_worker_gets_what_to_try_the_address_and_the_screenshot_path(self) -> None:
        brief = "\n".join(line for line in NODE.splitlines() if line.lstrip().startswith(">"))
        self.assertEqual(set(re.findall(r"<([^>]+)>", brief)),
                         {"the requirement or the flow, word for word", "app.url", "feature_directory", "id", "the project folder"})

    def test_only_a_project_without_flows_skips_by_size_or_screen(self) -> None:
        skip = next(line for line in NODE.splitlines() if "Skip this with one line" in line)
        always, by_size = skip.split("Skip this with one line", 1)[1].split("only with no flows", 1)
        self.assertIn("`start` or `url` is missing", always)
        self.assertNotIn("simple", always)
        for reason in ("size: simple", "no requirement shows on a screen", "a simple change", "nothing to see on a screen"):
            self.assertIn(reason, by_size)

    def test_what_it_could_not_try_keeps_a_clean_spec_open(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            spec = Path(tmp) / "specs" / "001-x"
            spec.mkdir(parents=True)
            (spec / "tasks.md").write_text("- [x] **T001** done\n", encoding="utf-8")

            def write(*args: str) -> str:
                return subprocess.run([sys.executable, str(WRITER), "--feature-dir", str(spec), *args],
                                      cwd=tmp, capture_output=True, text=True, check=True).stdout

            template = re.search(r"```markdown\n(.+?)```", NODE, re.S).group(1)
            (spec / "verify.md").write_text(re.sub(r"^   ", "", template, flags=re.M), encoding="utf-8")
            write("--step", "implement", "--status", "implementing", "--kind", "start")
            write("--batch", json.dumps({"requirements_check": {"ran": "worker", "found": 0}}))
            self.assertIn("1 of 1 steps", write("--step", "implement", "--advance", "--by", "ai"))
            self.assertEqual(json.loads((spec / ".spec-context.json").read_text())["status"], "implemented")


if __name__ == "__main__":
    unittest.main()
