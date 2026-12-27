import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("ci_green", Path(__file__).with_name("ci-green.py"))
ci_green = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ci_green)


class OpenChecks(unittest.TestCase):
    def test_passed_and_skipped_checks_are_green(self):
        rollup = [{"name": "test", "conclusion": "SUCCESS"}, {"name": "windows", "conclusion": "SKIPPED"}, {"context": "deploy", "state": "SUCCESS"}]
        self.assertEqual(ci_green.open_checks(rollup), [])

    def test_a_failed_and_a_running_check_are_named(self):
        rollup = [{"name": "test", "conclusion": "FAILURE"}, {"name": "site-build", "conclusion": "", "status": "IN_PROGRESS"}]
        self.assertEqual(ci_green.open_checks(rollup), ["test: failure", "site-build: in_progress"])

    def test_a_pull_request_nothing_ran_on_is_not_green(self):
        self.assertEqual(ci_green.open_checks([]), ["no checks ran"])


class PullNumbers(unittest.TestCase):
    def test_only_the_number_a_squash_merge_ends_with(self):
        subjects = ["fix: a footer (#1294)", "test(desktop): no pull request", "docs: mentions #12 inside (#1260)"]
        self.assertEqual(ci_green.pull_numbers(subjects), [1260, 1294])


if __name__ == "__main__":
    unittest.main()
