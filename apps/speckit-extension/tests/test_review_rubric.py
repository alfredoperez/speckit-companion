"""Each independent reviewer reads one short rubric before the diff."""
import unittest
from pathlib import Path

EXT = Path(__file__).resolve().parent.parent
RUBRIC = EXT / "commands" / "reference" / "review-rubric.md"
IMPLEMENT = (EXT / "commands" / "speckit.companion.implement.md").read_text(encoding="utf-8")


class ReviewRubric(unittest.TestCase):
    def test_the_command_hands_it_over_by_the_path_it_installs_to(self):
        self.assertIn("`.specify/extensions/companion/commands/reference/review-rubric.md` before the diff", IMPLEMENT)

    def test_it_holds_every_rule_and_stays_short(self):
        text = RUBRIC.read_text(encoding="utf-8")
        for rule in ("Read only", "Duplication", "Code the change does not need", "Grade only changed lines",
                     "is advice", "A finding can be challenged", "a file and a line"):
            self.assertIn(rule, text)
        self.assertLess(len(text.split()), 300)


if __name__ == "__main__":
    unittest.main()
