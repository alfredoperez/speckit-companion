"""Implement builds every phase in one session, and the shipped body says so.

Sealed runs of the hard task timed the code step at 12 to 21 minutes with a worker per large
phase (four runs) and 11 to 15 with none (four runs), all passing the same exam. Workers bought
no speed and added swing: each starts cold and reads the documents again. This pins the rule
where a future edit would otherwise quietly restore the fan-out.
"""
from __future__ import annotations

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BODY = ROOT / "commands" / "speckit.companion.implement.md"
NODE = ROOT / "nodes" / "implement" / "implement-exec.md"


class ImplementBuildsInOneSession(unittest.TestCase):
    def test_the_body_says_to_build_every_phase_yourself(self):
        for path in (NODE, BODY):
            self.assertIn("Build every phase yourself, in this one session", path.read_text(encoding="utf-8"))

    def test_implement_no_longer_hands_phases_or_waves_to_workers(self):
        text = NODE.read_text(encoding="utf-8")
        for claim in ("fan-out.md", "dispatch-briefs.py", "five or more files"):
            self.assertNotIn(claim, text, f"the implement node dispatches again: {claim!r}")

    def test_tasks_close_once_per_phase(self):
        text = NODE.read_text(encoding="utf-8")
        self.assertIn("Close each phase with one call", text)
        self.assertNotIn("close each wave", text.lower())


if __name__ == "__main__":
    unittest.main()
