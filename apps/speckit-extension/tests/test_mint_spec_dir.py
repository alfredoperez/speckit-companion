"""Spec folders are minted under a lock, numbered the way the project chose."""
import json
import subprocess
import os
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
MINT = SCRIPTS / "mint-spec-dir.py"
sys.path.insert(0, str(SCRIPTS))

import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("mint_spec_dir", MINT)
mint_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mint_mod)


class MintSpecDir(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name).resolve()
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)
        (self.root / ".specify").mkdir()
        (self.root / "specs" / "007-old").mkdir(parents=True)

    def run_mint(self, name):
        return subprocess.run([sys.executable, str(MINT), "--short-name", name], cwd=self.root,
                              capture_output=True, text=True, check=True).stdout.strip()

    def test_it_takes_the_next_number_and_points_feature_json_at_it(self):
        self.assertEqual(self.run_mint("Saved Filters!"), "specs/008-saved-filters")
        pointer = json.loads((self.root / ".specify" / "feature.json").read_text(encoding="utf-8"))
        self.assertEqual(pointer, {"feature_directory": "specs/008-saved-filters"})

    def test_a_name_keeps_the_letters_it_was_written_in(self):
        names = {"Añadir sesión": "añadir-sesión", "An\u0303adir": "añadir", "添加 登录 页面": "添加-登录-页面",
                 "تسجيل الدخول": "تسجيل-الدخول", "Ship v2.1, NOW!": "ship-v2-1-now", "🎉": "feature"}
        for title, slug in names.items():
            self.assertEqual(mint_mod._slug(title), slug)
        self.assertEqual(self.run_mint("Añadir sesión"), "specs/008-añadir-sesión")

    def test_runs_started_together_never_share_a_number(self):
        with ThreadPoolExecutor(max_workers=6) as pool:
            made = list(pool.map(self.run_mint, [f"race {i}" for i in range(6)]))
        numbers = sorted(p.split("/")[1].split("-")[0] for p in made)
        self.assertEqual(numbers, ["008", "009", "010", "011", "012", "013"])

    def test_timestamp_numbering_gives_timestamp_folders(self):
        (self.root / ".specify" / "init-options.json").write_text(json.dumps({"feature_numbering": "timestamp"}), encoding="utf-8")
        folder = mint_mod.mint(self.root, "due dates", now=datetime(2026, 11, 3, 14, 25, 1))
        self.assertEqual(folder.name, "20261103-142501-due-dates")

    def test_timestamp_folders_do_not_move_the_sequential_count(self):
        (self.root / "specs" / "20261103-142501-x").mkdir()
        self.assertEqual(self.run_mint("next"), "specs/008-next")


    def test_a_project_without_specify_gets_no_folder(self):
        bare = self.root / "bare"
        bare.mkdir()
        with self.assertRaises(SystemExit):
            mint_mod.mint(bare, "x")
        self.assertFalse((bare / "specs").exists())

    def test_a_file_with_a_number_still_claims_it(self):
        (self.root / "specs" / "008-notes.md").write_text("", encoding="utf-8")
        self.assertEqual(self.run_mint("next"), "specs/009-next")

    def test_a_named_number_is_used_as_given(self):
        out = subprocess.run([sys.executable, str(MINT), "--short-name", "pipeline fixup", "--number", "671"],
                             cwd=self.root, capture_output=True, text=True, check=True).stdout.strip()
        self.assertEqual(out, "specs/671-pipeline-fixup")
        pointer = json.loads((self.root / ".specify" / "feature.json").read_text(encoding="utf-8"))
        self.assertEqual(pointer, {"feature_directory": "specs/671-pipeline-fixup"})
        self.assertEqual(self.run_mint("after"), "specs/672-after")

    def test_a_named_number_another_folder_holds_is_refused(self):
        with self.assertRaises(SystemExit):
            mint_mod.mint(self.root, "clash", number=7)
        self.assertFalse((self.root / "specs" / "007-clash").exists())

    def test_branches_claim_numbers_when_asked(self):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "a"], cwd=self.root, check=True)
        subprocess.run(["git", "branch", "014-teammate"], cwd=self.root, check=True)
        self.assertEqual(mint_mod.mint(self.root, "mine", branches=True).name, "015-mine")
        self.assertEqual(mint_mod.mint(self.root, "plain").name, "016-plain")


def git(cwd, *args):
    return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=cwd,
                          capture_output=True, text=True, check=True).stdout.strip()


class MintInWorktree(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name).resolve() / "proj"
        (self.root / ".specify").mkdir(parents=True)
        (self.root / ".specify" / "init-options.json").write_text("{}", encoding="utf-8")
        (self.root / "specs" / "007-old").mkdir(parents=True)
        (self.root / "specs" / "007-old" / "spec.md").write_text("old", encoding="utf-8")
        git(self.root, "init", "-q", "-b", "main")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "init")
        # Untracked, like an installed Companion: it must still reach the worktree.
        (self.root / ".specify" / "extensions" / "companion" / "scripts").mkdir(parents=True)
        (self.root / ".specify" / "extensions" / "companion" / "scripts" / "write-context.py").write_text("x", encoding="utf-8")

    def run_mint(self, *extra):
        return subprocess.run([sys.executable, str(MINT), "--short-name", "Saved filters", "--worktree", *extra],
                              cwd=self.root, capture_output=True, text=True)

    def test_the_spec_lands_in_a_new_worktree_beside_the_project(self):
        done = self.run_mint()
        self.assertEqual(done.returncode, 0, done.stderr)
        tree = self.root.parent / "proj-008-saved-filters"
        self.assertEqual(done.stdout.strip(), (tree / "specs" / "008-saved-filters").as_posix())
        self.assertTrue((tree / "specs" / "008-saved-filters").is_dir())
        self.assertEqual(git(tree, "branch", "--show-current"), "008-saved-filters")
        pointer = json.loads((tree / ".specify" / "feature.json").read_text(encoding="utf-8"))
        self.assertEqual(pointer, {"feature_directory": "specs/008-saved-filters"})
        self.assertTrue((tree / ".specify" / "extensions" / "companion" / "scripts" / "write-context.py").is_file())
        self.assertIn(f"Open it: code {tree}", done.stderr.replace("'", ""))
        self.assertFalse((self.root / "specs" / "008-saved-filters").exists())
        self.assertFalse((self.root / ".specify" / "feature.json").exists())
        self.assertEqual(git(self.root, "branch", "--show-current"), "main")

    def test_a_specify_start_saved_before_the_folder_moves_to_the_worktree(self):
        from spec_context import pending_start_path
        saved = pending_start_path(self.root)
        saved.write_text("2026-12-15T10:00:00Z", encoding="utf-8")
        self.addCleanup(lambda: saved.unlink(missing_ok=True))
        self.assertEqual(self.run_mint().returncode, 0)
        moved = pending_start_path(self.root.parent / "proj-008-saved-filters")
        self.addCleanup(lambda: moved.unlink(missing_ok=True))
        self.assertFalse(saved.exists())
        self.assertEqual(moved.read_text(encoding="utf-8"), "2026-12-15T10:00:00Z")

    def test_a_project_in_a_subfolder_of_the_repo_keeps_its_place_in_the_worktree(self):
        app = self.root / "apps" / "web"
        (app / ".specify").mkdir(parents=True)
        (app / "specs").mkdir()
        done = subprocess.run([sys.executable, str(MINT), "--short-name", "x", "--worktree"],
                              cwd=app, capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)
        project = self.root.parent / "proj-001-x" / "apps" / "web"
        self.assertTrue((project / "specs" / "001-x").is_dir())
        self.assertIn(f"Open it: code {project}", done.stderr.replace("'", ""))

    def test_spec_kit_commands_that_git_ignores_reach_the_worktree(self):
        (self.root / ".gitignore").write_text(".claude/\n.kilo/\n", encoding="utf-8")
        for rel in (".claude/skills/speckit-plan/SKILL.md", ".claude/skills/mine/SKILL.md", ".kilo/workflows/speckit.plan.md"):
            (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
            (self.root / rel).write_text("body", encoding="utf-8")
        (self.root / ".specify" / "integrations").mkdir()
        for agent, rel in (("claude", ".claude/skills/speckit-plan/SKILL.md"), ("kilocode", ".kilo/workflows/speckit.plan.md")):
            (self.root / ".specify" / "integrations" / f"{agent}.manifest.json").write_text(
                json.dumps({"files": {rel: "x"}}), encoding="utf-8")
        done = self.run_mint()
        self.assertEqual(done.returncode, 0, done.stderr)
        tree = self.root.parent / "proj-008-saved-filters"
        self.assertTrue((tree / ".claude/skills/speckit-plan/SKILL.md").is_file())
        self.assertTrue((tree / ".kilo/workflows/speckit.plan.md").is_file())
        self.assertFalse((tree / ".claude/skills/mine").exists())

    @unittest.skipIf(os.name == "nt", "Windows has no file mode that makes the copy fail")
    def test_a_setup_failure_removes_the_worktree_and_branch_so_a_retry_works(self):
        locked = self.root / ".specify" / "secret.txt"
        locked.write_text("x", encoding="utf-8")
        locked.chmod(0)
        self.addCleanup(locked.chmod, 0o644)
        done = self.run_mint()
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("it was removed", done.stderr)
        self.assertFalse((self.root.parent / "proj-008-saved-filters").exists())
        self.assertEqual(git(self.root, "branch", "--list", "008-saved-filters"), "")
        locked.chmod(0o644)
        self.assertEqual(self.run_mint().returncode, 0)

    def test_a_committed_specify_file_in_the_worktree_is_never_overwritten(self):
        (self.root / ".specify" / "init-options.json").write_text('{"edited": true}', encoding="utf-8")
        self.assertEqual(self.run_mint().returncode, 0)
        tree = self.root.parent / "proj-008-saved-filters"
        self.assertEqual((tree / ".specify" / "init-options.json").read_text(encoding="utf-8"), "{}")

    def test_an_existing_folder_where_the_worktree_goes_stops_the_run(self):
        (self.root.parent / "proj-008-saved-filters").mkdir()
        done = self.run_mint()
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("already exists", done.stderr)
        self.assertEqual(list((self.root.parent / "proj-008-saved-filters").iterdir()), [])
        self.assertFalse((self.root / "specs" / "008-saved-filters").exists())

    def test_an_existing_branch_with_the_folder_name_stops_the_run(self):
        done = self.run_mint("--number", "9")
        self.assertEqual(done.returncode, 0, done.stderr)
        git(self.root, "worktree", "remove", "--force", str(self.root.parent / "proj-009-saved-filters"))
        again = self.run_mint("--number", "9")
        self.assertNotEqual(again.returncode, 0)
        self.assertIn("Branch 009-saved-filters already exists", again.stderr)
        self.assertFalse((self.root.parent / "proj-009-saved-filters").exists())


if __name__ == "__main__":
    unittest.main()
