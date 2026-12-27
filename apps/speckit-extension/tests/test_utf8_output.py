"""Every script reads and prints UTF-8, whatever code page Windows gives its pipes."""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"
CP1252 = {**os.environ, "PYTHONIOENCODING": "cp1252"}


class Utf8Output(unittest.TestCase):
    def test_every_script_a_person_or_the_editor_runs_asks_for_it(self):
        # The store's own entry point prints status names only.
        forgot = [f.name for f in sorted(SCRIPTS.glob("*.py")) if f.name != "spec_context.py"
                  and '__name__ == "__main__"' in (text := f.read_text(encoding="utf-8"))
                  and "    utf8_streams()\n" not in text]
        self.assertEqual(forgot, [])

    def test_a_build_does_not_crash_on_a_code_page_without_its_arrows(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / ".specify").mkdir()
            (Path(tmp) / ".specify" / "companion.yml").write_text(
                "commands:\n  plan:\n    hooks:\n      before:\n        research:\n          - type: prompt\n            text: go\n",
                encoding="utf-8")
            done = subprocess.run([sys.executable, str(SCRIPTS / "build-pipeline.py"), "--project", tmp, "--dry-run"],
                                  capture_output=True, encoding="utf-8", env=CP1252)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("would build", done.stdout)


if __name__ == "__main__":
    unittest.main()
