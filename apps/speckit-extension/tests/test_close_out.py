"""The close-out records who checked the requirements and what the author doubts, and the receipts say both."""
import json
import unittest

from test_receipts import Receipts as ReceiptsHarness


class CloseOut(unittest.TestCase):
    setUp, tearDown = ReceiptsHarness.setUp, ReceiptsHarness.tearDown
    git, write, receipts = ReceiptsHarness.git, ReceiptsHarness.write, ReceiptsHarness.receipts

    def batch(self, **doc):
        self.write("--step", "implement", "--batch", json.dumps(doc))

    def record(self):
        return json.loads((self.spec / ".spec-context.json").read_text(encoding="utf-8"))

    def test_a_fresh_worker_is_named_and_nothing_is_said_about_a_failure(self):
        self.batch(requirements_check={"ran": "worker"})
        out = self.receipts()
        self.assertIn("**Requirements check, reported by the agent:** by a fresh worker\n", out)
        self.assertNotIn("failed first", out)

    def test_a_session_check_says_what_the_failed_worker_left(self):
        self.batch(requirements_check={"ran": "session", "worker_left": "FR-001 to FR-003 met, then it stopped"})
        self.assertIn("by the session that wrote the code. A worker failed first and left: FR-001 to FR-003 met, then it stopped", self.receipts())

    def test_a_worker_that_left_a_blank_answer_reads_as_nothing(self):
        self.batch(requirements_check={"ran": "session", "worker_left": "  "})
        self.assertIn("A worker failed first and left: nothing", self.receipts())

    def test_a_skipped_check_says_so(self):
        self.batch(requirements_check={"ran": "skipped"})
        self.assertIn("reported by the agent:** skipped", self.receipts())

    def test_the_doubt_is_printed_and_cannot_mention_or_break_a_table(self):
        self.batch(least_sure="the retry | on slow phones, ask @someone")
        out = self.receipts()
        self.assertIn("**What the agent is least sure about:** the retry", out)
        self.assertNotIn("@someone", out)

    def test_a_comment_in_the_doubt_stays_readable(self):
        self.batch(least_sure="whether <!-- retries are safe")
        self.assertIn("whether &lt;!-- retries are safe", self.receipts())

    def test_a_plain_set_cannot_replace_the_check(self):
        self.batch(requirements_check={"ran": "worker"})
        self.write("--set", "requirements_check=robot")
        self.assertEqual(self.record()["requirements_check"], {"ran": "worker"})

    def test_an_unknown_way_to_run_refuses_the_whole_batch(self):
        self.batch(least_sure="first")
        before = self.record()
        for bad in ({"ran": "robot"}, {}, "worker", {"ran": "worker", "worker_left": 3}):
            import subprocess, sys
            from test_receipts import WRITER
            result = subprocess.run([sys.executable, str(WRITER), "--feature-dir", str(self.spec), "--step", "implement",
                                     "--batch", json.dumps({"requirements_check": bad, "least_sure": "second"})],
                                    cwd=self.root, capture_output=True, text=True)
            self.assertIn("requirements_check", result.stdout + result.stderr)
            self.assertEqual(self.record(), before)

    def test_the_tier_and_the_check_never_touch_each_other(self):
        self.write("--risk-raise", "high", "touches the store")
        risk = self.record()["risk"]
        self.batch(requirements_check={"ran": "worker"})
        self.assertEqual(self.record()["risk"], risk)
        self.write("--risk")
        self.assertEqual(self.record()["requirements_check"], {"ran": "worker"})

    def test_an_older_or_damaged_record_prints_neither_line(self):
        self.write("--verify-run", "Unit tests::true")
        clean = self.receipts()
        self.assertNotIn("Requirements check", clean)
        self.assertNotIn("least sure", clean)
        ctx = self.record()
        for bad in ("worker", {"ran": "robot"}, {"ran": ["worker"]}, ["worker"]):
            ctx.update(requirements_check=bad, least_sure=7)
            (self.spec / ".spec-context.json").write_text(json.dumps(ctx), encoding="utf-8")
            self.assertEqual(self.receipts(), clean)


if __name__ == "__main__":
    unittest.main()
