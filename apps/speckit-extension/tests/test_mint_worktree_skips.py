"""--worktree steps aside where a new worktree makes no sense, and the spec is made in place."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

MINT = Path(__file__).resolve().parents[1] / "scripts" / "mint-spec-dir.py"


def git(cwd, *args):
    subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=cwd,
                   capture_output=True, text=True, check=True)


class WorktreeSkips(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name).resolve()

    def project(self, path):
        (path / ".specify").mkdir(parents=True)
        (path / "specs").mkdir()
        return path

    def run_mint(self, cwd):
        return subprocess.run([sys.executable, str(MINT), "--short-name", "x", "--worktree"], cwd=cwd,
                              capture_output=True, text=True, env={"PATH": "/usr/bin:/bin", "GIT_CEILING_DIRECTORIES": str(self.base)})

    def siblings(self):
        return sorted(p.name for p in self.base.iterdir())

    def test_a_folder_without_git_gets_the_spec_in_place(self):
        root = self.project(self.base / "plain")
        done = self.run_mint(root)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(done.stdout.strip(), "specs/001-x")
        self.assertIn("No worktree: this folder is not a git repository", done.stderr)
        self.assertEqual(self.siblings(), ["plain"])

    def test_a_repository_with_no_commit_gets_the_spec_in_place(self):
        root = self.project(self.base / "fresh")
        git(root, "init", "-q")
        done = self.run_mint(root)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(done.stdout.strip(), "specs/001-x")
        self.assertIn("No worktree: the repository has no commit to branch from", done.stderr)
        self.assertEqual(self.siblings(), ["fresh"])

    def test_a_linked_worktree_gets_the_spec_in_place(self):
        main = self.project(self.base / "main")
        git(main, "init", "-q", "-b", "main")
        git(main, "add", "-A")
        git(main, "commit", "-q", "--allow-empty", "-m", "init")
        git(main, "worktree", "add", "-q", "-b", "side", str(self.base / "side"))
        linked = self.base / "side"
        (linked / ".specify").mkdir(exist_ok=True)
        done = self.run_mint(linked)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(done.stdout.strip(), "specs/001-x")
        self.assertIn("No worktree: this folder is already a linked worktree", done.stderr)
        self.assertTrue((linked / "specs" / "001-x").is_dir())
        self.assertEqual(self.siblings(), ["main", "side"])


if __name__ == "__main__":
    unittest.main()
