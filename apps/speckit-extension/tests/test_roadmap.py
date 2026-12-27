"""Splitting an oversized change: a parent with a roadmap and one linked draft per slice, only after a yes."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

EXT = Path(__file__).resolve().parents[1]
SCRIPTS = EXT / "scripts"
PLAN = {"title": "Team workspaces", "intent": "Several people share one list", "slices": [
    {"name": "shared list", "title": "Share a list", "goal": "open the same list as a teammate", "includes": ["invite link"], "leaves_out": ["roles"], "needs": []},
    {"name": "roles", "title": "Roles", "goal": "decide who may edit", "includes": ["viewer role"], "needs": [1]},
    {"name": "activity", "title": "Activity | log", "goal": "see who changed what", "needs": [1, 2]}]}


class Roadmap(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        (self.root / ".specify").mkdir()
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)
        self.run_script("write-context.py", "--hook", "start", "--step", "specify")
        self.run_script("mint-spec-dir.py", "--short-name", "team workspaces")
        self.parent = self.root / "specs" / "001-team-workspaces"
        self.run_script("write-context.py", "--step", "specify", "--status", "specifying", "--kind", "start")

    def run_script(self, name, *args, stdin=""):
        return subprocess.run([sys.executable, str(SCRIPTS / name), *args], cwd=self.root, input=stdin,
                              capture_output=True, text=True)

    def split(self, plan=PLAN, answer="A, go"):
        return self.run_script("roadmap.py", "--feature-dir", "specs/001-team-workspaces", "--answer", answer, stdin=json.dumps(plan))

    def ctx(self, name):
        return json.loads((self.root / "specs" / name / ".spec-context.json").read_text(encoding="utf-8"))

    def folders(self):
        return sorted(p.name for p in (self.root / "specs").iterdir())

    def test_a_yes_makes_a_parent_and_a_linked_draft_per_slice(self):
        done = self.split()
        self.assertEqual(done.returncode, 0, done.stderr)
        slices = ["002-shared-list", "003-roles", "004-activity"]
        self.assertEqual(self.folders(), ["001-team-workspaces", *slices])
        roadmap = (self.parent / "roadmap.md").read_text(encoding="utf-8")
        for name in slices:
            self.assertIn(f"(../{name}/spec.md)", roadmap)
            self.assertEqual((self.ctx(name)["parent"], self.ctx(name)["status"]), ("001-team-workspaces", "draft"))
            self.assertIn("(../001-team-workspaces/roadmap.md)", (self.root / "specs" / name / "spec.md").read_text(encoding="utf-8"))
        self.assertIn("specs/002-shared-list", done.stdout.splitlines()[-1])
        parent = self.ctx("001-team-workspaces")
        self.assertEqual([(d["decision"], d["by"]) for d in parent["decisions"]], [("A, go", "you")])
        # The apps tell a parent from one kept whole by these words.
        self.assertTrue(parent["decisions"][0]["why"].startswith("Split into: "))
        self.assertEqual([h["kind"] for h in parent["history"]], ["start", "complete"])
        self.assertNotIn("parent", parent)
        self.assertFalse((self.parent / "spec.md").exists())
        # The turn that split the change ends: the hook must not record this specify on a slice.
        self.run_script("write-context.py", "--event", "stop", stdin="{}")
        self.assertEqual({self.ctx(name)["status"] for name in slices}, {"draft"})
        self.assertEqual(self.run_script("write-context.py", "--hook", "finish", "--step", "specify").returncode, 0)
        self.assertEqual(self.ctx("001-team-workspaces")["status"], "draft")

    def test_resume_on_the_parent_points_at_the_next_slice_and_runs_nothing(self):
        self.split()
        where = lambda: json.loads(self.run_script("status-context.py", "--feature-dir", "specs/001-team-workspaces").stdout.split("RESOLUTION: ")[1])
        self.assertEqual((where()["nextCommand"], where()["complete"]), (None, False))
        self.assertIn("specs/002-shared-list", where()["nextActionLabel"])
        done = self.root / "specs" / "002-shared-list" / ".spec-context.json"
        done.write_text(json.dumps({**self.ctx("002-shared-list"), "status": "completed"}), encoding="utf-8")
        self.assertIn("specs/003-roles", where()["nextActionLabel"])

    def test_a_spec_with_a_roadmap_file_that_was_never_split_still_resumes(self):
        (self.parent / "roadmap.md").write_text("# Ours\n", encoding="utf-8")
        self.run_script("write-context.py", "--decision", '{"decision": "Keep one spec", "id": "roadmap", "by": "you"}')
        self.assertIn("speckit.", self.run_script("status-context.py", "--feature-dir", "specs/001-team-workspaces").stdout.split('"nextCommand": ')[1][:12])

    def test_nothing_is_made_without_a_person_or_from_slices_that_do_not_fit(self):
        later = {**PLAN, "slices": [{**PLAN["slices"][0], "needs": [2]}, PLAN["slices"][1]]}
        for plan, answer in ((PLAN, " "), ({**PLAN, "slices": PLAN["slices"][:1]}, "A"), (later, "A"), ({**PLAN, "intent": ""}, "A")):
            self.assertEqual(self.split(plan, answer).returncode, 2)
        self.run_script("write-context.py", "--set", "unattended=true")
        self.assertIn("never splits", self.split().stderr)
        self.assertEqual(self.folders(), ["001-team-workspaces"])
        self.assertFalse((self.parent / "roadmap.md").exists())

    def test_a_split_that_fails_midway_leaves_nothing_behind(self):
        before = (self.parent / ".spec-context.json").read_text(encoding="utf-8")
        failed = self.split({**PLAN, "slices": [PLAN["slices"][0], {**PLAN["slices"][1], "name": "x" * 300}]})
        self.assertNotEqual(failed.returncode, 0)
        self.assertEqual(self.folders(), ["001-team-workspaces"])
        self.assertEqual([p.name for p in self.parent.glob("*.md")], [])
        self.assertEqual((self.parent / ".spec-context.json").read_text(encoding="utf-8"), before)
        self.assertEqual(self.split().returncode, 0)

    def test_the_slices_land_beside_a_parent_in_another_checkout(self):
        elsewhere = self.root / "elsewhere"
        (elsewhere / ".specify").mkdir(parents=True)
        done = subprocess.run([sys.executable, str(SCRIPTS / "roadmap.py"), "--feature-dir", str(self.parent), "--answer", "A"],
                              cwd=elsewhere, input=json.dumps(PLAN), capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(len(self.folders()), 4)
        self.assertFalse((elsewhere / "specs").exists())

    def test_a_slice_is_never_split_and_a_roadmap_is_made_once(self):
        self.split()
        self.assertEqual(self.split().returncode, 2)
        again = self.run_script("roadmap.py", "--feature-dir", "specs/003-roles", "--answer", "A", stdin=json.dumps(PLAN))
        self.assertIn("already a slice", again.stderr)
        self.assertEqual(len(self.folders()), 4)


if __name__ == "__main__":
    unittest.main()
