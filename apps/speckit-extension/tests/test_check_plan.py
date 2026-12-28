#!/usr/bin/env python3
"""Tests for the plan's call-path and code block check (check_plan.py).

Stdlib `unittest` only — run with:

    python3 -m unittest discover -s apps/speckit-extension/tests -p "test_*.py"
"""

from __future__ import annotations

import importlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

EXT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(EXT / "scripts"))
cp = importlib.import_module("check_plan")

SERVER = "\n".join(
    ["// header"] * 9
    + ["function settle(at) {", "  reviewRuns();", "}", "", "function reviewRuns() {", "}"]
) + "\n"


def calls(*rows: str, title: str = "The run settles") -> str:
    return "\n".join([f"```calls {title}".rstrip(), *rows, "```"]) + "\n"


class Repo(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        (self.root / "src").mkdir()
        (self.root / "src" / "server.mjs").write_text(SERVER, encoding="utf-8")
        self.spec = self.root / "specs" / "001-x"
        self.spec.mkdir(parents=True)

    def tearDown(self):
        self._tmp.cleanup()

    def check(self, text: str, size: str | None = None) -> dict:
        return cp.check_text(text, "plan.md", self.root, size)

    def rules(self, text: str, size: str | None = None) -> list:
        return [(f["level"], f["rule"]) for f in self.check(text, size)["findings"]]

    def run_main(self, plan: str, *extra: str) -> tuple:
        (self.spec / "plan.md").write_text(plan, encoding="utf-8")
        out = io.StringIO()
        with redirect_stdout(out):
            code = cp.main(["--feature-dir", str(self.spec), "--root", str(self.root), "--no-record", *extra])
        return code, out.getvalue()


def code(info: str, *body: str, pins: tuple = ()) -> str:
    return "\n".join([f"```{info}", *body, "```", *pins]) + "\n"


GOOD = calls(
    "  settle() @ src/server.mjs:10",
    "~   reviewRuns() @ src/server.mjs:14",
    "+   writeRecord() @ src/server.mjs:12",
    "+     recordStep() **new** @ src/run-record.mjs",
)


class AStockPlanIsUntouched(Repo):
    def test_a_plan_with_no_blocks_prints_nothing_and_exits_0(self):
        code, out = self.run_main("# Plan\n\n```bash\nnpm test\n```\n")
        self.assertEqual((code, out), (0, ""))

    def test_a_calls_fence_shown_inside_another_fence_is_not_read(self):
        self.assertEqual(self.check("````markdown\n" + calls("nonsense") + "````\n")["blocks"], 0)


class AGoodBlock(Repo):
    def test_passes_clean(self):
        report = self.check(GOOD)
        self.assertEqual((report["blocks"], report["lines"], report["findings"]), (1, 4, []))

    def test_says_so_in_one_line(self):
        code, out = self.run_main(GOOD)
        self.assertEqual(code, 0)
        self.assertIn("Every cited file and line checks out", out)

    def test_declares_every_path_for_the_bench(self):
        declared = self.check(GOOD)["declared"]
        self.assertEqual([d["mark"] for d in declared], [" ", "~", "+", "+"])
        self.assertTrue(declared[3]["new"])
        self.assertIsNone(declared[3]["line"])

    def test_json_is_printed_even_with_no_blocks(self):
        code, out = self.run_main("# Plan\n", "--json")
        self.assertEqual((code, json.loads(out)["blocks"]), (0, 0))

    def test_crlf_input_reads_the_same(self):
        self.assertEqual(self.check(GOOD.replace("\n", "\r\n"))["findings"], [])

    def test_other_lines_naming_a_file_the_plan_creates_pass(self):
        moved = calls("  settle() @ src/server.mjs:10",
                      "+   recordStep() **new** @ src/run-record.mjs",
                      "~     reviewRuns() @ src/run-record.mjs", title="Moved")
        second = calls("  recordStep() @ src/run-record.mjs", title="Second")
        self.assertEqual(self.rules(moved + "\n" + second), [])

    def test_a_line_number_in_a_file_the_plan_creates_is_refused(self):
        text = calls("  settle() @ src/server.mjs:10", "+   recordStep() **new** @ src/run-record.mjs",
                     "~     reviewRuns() @ src/run-record.mjs:4")
        self.assertIn(("ERROR", "malformed"), self.rules(text))

    def test_a_note_line_under_the_block_is_allowed(self):
        self.assertEqual(self.rules(GOOD + "note: called, not changed.\n"), [])


class Errors(Repo):
    def test_a_cited_file_that_does_not_exist(self):
        self.assertIn(("ERROR", "missing-file"), self.rules(calls("  settle() @ src/nope.mjs:3")))

    def test_a_removed_function_in_a_file_that_does_not_exist(self):
        self.assertIn(("ERROR", "missing-file"),
                      self.rules(calls("  settle() @ src/server.mjs:10", "-   gone() @ src/old.mjs:4")))

    def test_a_line_past_the_end_of_the_file(self):
        self.assertIn(("ERROR", "line-out-of-range"), self.rules(calls("  settle() @ src/server.mjs:99")))

    def test_a_new_file_that_already_exists(self):
        self.assertIn(("ERROR", "new-exists"),
                      self.rules(calls("+ settle() **new** @ src/server.mjs")))

    def test_a_new_file_that_exists_because_the_build_made_it(self):
        (self.spec / ".spec-context.json").write_text(
            json.dumps({"history": [{"step": "implement", "kind": "start"}]}), encoding="utf-8")
        plan = calls("+ settle() **new** @ src/server.mjs", "~   reviewRuns() @ src/server.mjs",
                     "~   reviewRuns() @ src/server.mjs:14")
        self.assertEqual(json.loads(self.run_main(plan, "--json")[1])["findings"], [])


    def test_new_on_a_changed_line(self):
        self.assertIn(("ERROR", "malformed"), self.rules(calls("~ settle() **new** @ src/a.mjs")))

    def test_new_with_a_line(self):
        self.assertIn(("ERROR", "malformed"), self.rules(calls("+ settle() **new** @ src/a.mjs:3")))

    def test_no_marker_column(self):
        self.assertIn(("ERROR", "malformed"), self.rules(calls("settle() @ src/server.mjs:10")))

    def test_no_location(self):
        self.assertIn(("ERROR", "malformed"), self.rules(calls("  settle()")))

    def test_an_odd_indent(self):
        self.assertIn(("ERROR", "malformed"),
                      self.rules(calls("  settle() @ src/server.mjs:10", "~  reviewRuns() @ src/server.mjs:14")))

    def test_a_level_skipped(self):
        self.assertIn(("ERROR", "malformed"),
                      self.rules(calls("  settle() @ src/server.mjs:10", "~     reviewRuns() @ src/server.mjs:14")))

    def test_a_second_entry_point(self):
        self.assertIn(("ERROR", "malformed"),
                      self.rules(calls("  settle() @ src/server.mjs:10", "  reviewRuns() @ src/server.mjs:14")))

    def test_tabs(self):
        self.assertIn(("ERROR", "malformed"),
                      self.rules(calls("  settle() @ src/server.mjs:10", "~ \treviewRuns() @ src/server.mjs:14")))

    def test_a_path_outside_the_repo(self):
        self.assertIn(("ERROR", "malformed"), self.rules(calls("  settle() @ ../secret.txt:1")))

    def test_an_unclosed_or_empty_block(self):
        self.assertIn(("ERROR", "malformed"), self.rules("```calls The run\n  settle() @ src/server.mjs:10\n"))
        self.assertIn(("ERROR", "malformed"), self.rules("```calls The run\n```\n"))

    def test_strict_exits_1_on_an_error_and_plain_exits_0(self):
        bad = calls("  settle() @ src/nope.mjs:3")
        self.assertEqual(self.run_main(bad)[0], 0)
        self.assertEqual(self.run_main(bad, "--strict")[0], 1)


class Warnings(Repo):
    def test_a_symbol_not_near_its_line(self):
        self.assertEqual(self.rules(calls("  recordStep() @ src/server.mjs:1")),
                         [("WARNING", "symbol-not-near")])

    def test_a_new_function_is_not_looked_for(self):
        self.assertEqual(self.rules(calls("+ brandNew() @ src/server.mjs:1")), [])

    def test_a_block_over_twelve_lines(self):
        rows = ["  settle() @ src/server.mjs:10"] + ["    reviewRuns() @ src/server.mjs:14"] * 12
        self.assertIn(("WARNING", "too-long"), self.rules(calls(*rows)))

    def test_more_than_three_blocks(self):
        self.assertIn(("WARNING", "too-many-blocks"), self.rules(GOOD * 4))

    def test_more_than_one_note_line(self):
        self.assertIn(("WARNING", "long-note"), self.rules(GOOD + "note: one.\nnote: two.\n"))

    def test_an_existing_path_with_no_line(self):
        self.assertEqual(self.rules(calls("  settle() @ src/server.mjs")), [("WARNING", "no-line")])

    def test_a_block_with_no_title(self):
        self.assertEqual(self.rules(calls("  settle() @ src/server.mjs:10", title="")),
                         [("WARNING", "no-title")])

    def test_a_block_in_a_simple_spec(self):
        self.assertIn(("WARNING", "simple-size"), self.rules(GOOD, size="simple"))

    def test_the_size_is_read_from_the_spec(self):
        (self.spec / ".spec-context.json").write_text('{"size": "simple"}', encoding="utf-8")
        _code, out = self.run_main(GOOD)
        self.assertIn("simple-size", out)

    def test_warnings_never_fail_strict(self):
        self.assertEqual(self.run_main(calls("  settle() @ src/server.mjs"), "--strict")[0], 0)


CITE = code("js src/server.mjs:10-12 hl=11", "function settle(at) {", "  reviewRuns();", "}",
            pins=("pin 11: the only caller.",))
SKETCH = code("ts sketch src/new.ts hl=1,2-3", "export function add(a, b) {", "    return a + b;", "}",
              pins=("", "pin 2: no rounding here.", "PIN 3: closes it."))


class AFenceThatIsNotACodeBlock(Repo):
    def test_is_ignored(self):
        for info in ("ts", "ts title", "bash npm test", "ts sketchy src/a.ts", "ts src/a.ts:12",
                     "mermaid sketch a.mmd",
                     "sketch src/a.ts", ""):
            report = self.check(code(info, "anything", pins=("pin 9:",)))
            self.assertEqual((info, report["code_blocks"], report["findings"]), (info, 0, []))

    def test_prints_nothing(self):
        self.assertEqual(self.run_main(code("ts title", "let a;")), (0, ""))

    def test_a_calls_block_is_never_one(self):
        self.assertEqual(self.check(code("calls src/a.ts:1-2", "x"))["code_blocks"], 0)

    def test_a_code_block_shown_inside_another_fence_is_not_read(self):
        self.assertEqual(self.check("````markdown\n" + code("ts sketch", "x") + "````\n")["code_blocks"], 0)


class AGoodCodeBlock(Repo):
    def test_a_citation_passes_clean(self):
        report = self.check(CITE)
        self.assertEqual((report["code_blocks"], report["blocks"], report["findings"]), (1, 0, []))

    def test_a_sketch_passes_clean(self):
        self.assertEqual(self.check(SKETCH)["findings"], [])

    def test_a_sketch_may_name_a_file_that_exists(self):
        self.assertEqual(self.rules(code("js sketch src/server.mjs", "let a;")), [])

    def test_trailing_spaces_are_not_a_difference(self):
        self.assertEqual(self.rules(code("js src/server.mjs:10-10", "function settle(at) {  ")), [])

    def test_a_blank_line_counts_as_a_line(self):
        self.assertEqual(self.rules(code("js src/server.mjs:12-14", "}", "", "function reviewRuns() {")), [])

    def test_says_so_without_naming_call_paths(self):
        code_, out = self.run_main(CITE + SKETCH)
        self.assertEqual(code_, 0)
        self.assertEqual(out, "[plan-check] plan.md: 2 code blocks. Every cited file and line checks out.\n")

    def test_is_counted_beside_the_call_paths(self):
        _code, out = self.run_main(GOOD + CITE)
        self.assertIn("plan.md: 1 call path, 4 lines, 1 code block.", out)

    def test_tasks_md_is_read(self):
        (self.spec / "tasks.md").write_text(code("js src/nope.mjs:1-1", "x"), encoding="utf-8")
        code_, out = self.run_main("# Plan\n", "--strict")
        self.assertEqual(code_, 1)
        self.assertIn("tasks.md:1", out)

    def test_tasks_md_with_no_code_block_changes_nothing(self):
        (self.spec / "tasks.md").write_text(GOOD, encoding="utf-8")
        self.assertEqual(self.run_main("# Plan\n"), (0, ""))
        self.assertTrue(self.run_main(GOOD)[1].startswith("[plan-check] plan.md: 1 call path, 4 lines."))


class CodeBlockErrors(Repo):
    def malformed(self, text: str):
        self.assertEqual(self.rules(text), [("ERROR", "malformed")], text)

    def test_a_cited_file_that_does_not_exist(self):
        self.assertEqual(self.rules(code("js src/nope.mjs:1-1", "x")), [("ERROR", "missing-file")])
        self.assertEqual(self.rules(code("js src:1-1", "x")), [("ERROR", "missing-file")])

    def test_a_range_past_the_end_of_the_file(self):
        self.assertEqual(self.rules(code("js src/server.mjs:15-16", "}", "")), [("ERROR", "line-out-of-range")])

    def test_a_body_not_as_long_as_its_range(self):
        finding = self.check("# Plan\n\n" + code("js src/server.mjs:10-12", "function settle(at) {"))["findings"][0]
        self.assertEqual((finding["rule"], finding["level"], finding["where"]), ("range-mismatch", "ERROR", "plan.md:3"))

    def test_a_sketch_with_no_file(self):
        self.malformed(code("ts sketch", "let a;"))
        self.malformed(code("ts sketch hl=1", "let a;"))

    def test_a_path_the_viewer_would_refuse(self):
        self.malformed(code("ts sketch C:/Users/a.ts", "let a;"))
        self.malformed(code("ts sketch a\\..\\b.ts", "let a;"))

    def test_numbers_too_long_to_be_lines(self):
        self.malformed(code("ts src/a.ts:1-" + "9" * 5000, "let a;"))
        self.malformed(code("ts sketch src/a.ts hl=" + "9" * 5000, "let a;"))
        self.malformed(code("ts sketch src/a.ts", "let a;", pins=("pin " + "9" * 5000 + ": hi",)))

    def test_a_path_too_long_to_open_never_crashes(self):
        self.assertEqual(self.rules(code("ts " + "a" * 300 + ".ts:1-1", "x")), [("ERROR", "missing-file") if sys.platform == "win32" else ("WARNING", "unreadable")])

    def test_a_first_word_the_viewer_draws_its_own_way_is_not_a_code_block(self):
        for word in ("code", "Calls", "title=x"):
            self.assertEqual(self.rules(code(word + " sketch ../a.ts", "let a;")), [], word)

    def test_a_word_that_is_not_hl(self):
        self.malformed(code("ts sketch src/a.ts wide", "let a;"))
        self.malformed(code("ts sketch src/a.ts hl=1 hl=1", "let a;"))
        self.malformed(code("js src/server.mjs:10-10 title", "function settle(at) {"))

    def test_a_bad_hl_value(self):
        for hl in ("hl=", "hl=a", "hl=1,", "hl=2-1", "hl=1-2-3", "hl=1;2"):
            self.malformed(code(f"ts sketch src/a.ts {hl}", "let a;", "let b;", "let c;"))

    def test_a_path_outside_the_repo(self):
        self.malformed(code("ts sketch ../a.ts", "let a;"))
        self.malformed(code("ts sketch /etc/a.ts", "let a;"))
        self.malformed(code("ts ../a.ts:1-1", "let a;"))

    def test_a_range_that_is_not_one(self):
        self.malformed(code("js src/server.mjs:0-1", "a", "b"))
        self.malformed(code("js src/server.mjs:12-10", "a"))

    def test_an_empty_or_unclosed_block(self):
        self.malformed("```ts sketch src/a.ts\n```\n")
        self.malformed("```ts sketch src/a.ts\n\n```\n")
        self.malformed("```ts sketch src/a.ts\nlet a;\n")

    def test_a_highlight_outside_the_lines_shown(self):
        self.malformed(code("ts sketch src/a.ts hl=2", "let a;"))
        self.malformed(code("js src/server.mjs:10-10 hl=1", "function settle(at) {"))

    def test_a_pin_outside_the_lines_shown(self):
        self.malformed(code("ts sketch src/a.ts", "let a;", pins=("pin 2: why.",)))
        self.malformed(code("js src/server.mjs:10-10", "function settle(at) {", pins=("pin 1: why.",)))

    def test_a_pin_with_no_text_names_its_own_line(self):
        finding = self.check(code("ts sketch src/a.ts", "let a;", pins=("pin 1:  ",)))["findings"][0]
        self.assertEqual((finding["rule"], finding["where"]), ("malformed", "plan.md:4"))

    def test_strict_exits_1_on_an_error_and_plain_exits_0(self):
        bad = code("js src/nope.mjs:1-1", "x")
        self.assertEqual(self.run_main(bad)[0], 0)
        self.assertEqual(self.run_main(bad, "--strict")[0], 1)


class CodeBlockWarnings(Repo):
    def test_cited_text_that_differs_from_the_file(self):
        findings = self.check(code("js src/server.mjs:10-12", "function settle(at) {", "  other();", "{"))["findings"]
        self.assertEqual([(f["level"], f["rule"], f["where"]) for f in findings],
                         [("WARNING", "text-differs", "plan.md:3")])
        self.assertIn("line 11", findings[0]["message"])

    def test_a_sketch_over_twelve_lines(self):
        self.assertEqual(self.rules(code("ts sketch src/a.ts", *["let a;"] * 12)), [])
        self.assertEqual(self.rules(code("ts sketch src/a.ts", *["let a;"] * 13)),
                         [("WARNING", "sketch-too-long")])

    def test_a_citation_has_no_line_budget(self):
        self.assertEqual(self.rules(code("js src/server.mjs:1-13", *["// header"] * 9,
                                         "function settle(at) {", "  reviewRuns();", "}", "")), [])

    def test_more_than_three_pins(self):
        pins = tuple(f"pin {n}: why." for n in (1, 1, 2, 3))
        self.assertEqual(self.rules(code("ts sketch src/a.ts", "a", "b", "c", pins=pins[:3])), [])
        self.assertEqual(self.rules(code("ts sketch src/a.ts", "a", "b", "c", pins=pins)),
                         [("WARNING", "too-many-pins")])
        self.assertEqual(self.rules(code("js src/server.mjs:1-1", "// header", pins=("pin 1: why.",) * 4)),
                         [("WARNING", "too-many-pins")])

    def test_a_pin_may_name_a_word_of_its_line(self):
        self.assertEqual(self.rules(code("ts sketch src/a.ts", "return render(body);", pins=("pin 1 `render`: why.",))), [])
        self.assertEqual(self.rules(code("ts sketch src/a.ts", "return render(body);", pins=("pin 1 `draw`: why.",))),
                         [("WARNING", "pin-word-not-found")])

    def test_the_first_line_that_is_not_a_pin_ends_the_pins(self):
        self.assertEqual(self.rules(code("ts sketch src/a.ts", "a", pins=("pin 1: why.", "note: x", "pin 9:"))), [])

    def test_warnings_never_fail_strict(self):
        self.assertEqual(self.run_main(code("ts sketch src/a.ts", *["let a;"] * 13), "--strict")[0], 0)


def states(*rows: str, title: str = "A review") -> str:
    return "\n".join([f"```states {title}".rstrip(), *rows, "```"]) + "\n"


LIFECYCLE = states(
    "Draft: Edited. (start)",
    "Sent: Waiting.",
    "Held: Parked. (proposed)",
    "Done: Merged. (final)",
    "Draft -> Sent: submit",
    "Sent -> Held: park (proposed)",
    "Held -> Sent: resume (proposed)",
    "Sent -> Done: approve",
    "grid:",
    "Draft | Sent | Done",
    ".     | Held | .",
)


class StateBlocks(Repo):
    def test_a_good_lifecycle_passes_clean(self):
        report = self.check(LIFECYCLE)
        self.assertEqual((report["state_blocks"], report["states"], report["findings"]), (1, 4, []))

    def test_a_plan_with_only_states_is_reported(self):
        code, out = self.run_main(LIFECYCLE)
        self.assertEqual(code, 0)
        self.assertIn("1 state block (4 states)", out)

    def test_an_unreachable_state(self):
        text = states("A: One. (start)", "B: Two. (final)", "C: Three. (final)", "A -> B: go", "grid:", "A | B | C")
        self.assertEqual(self.rules(text), [("ERROR", "unreachable")])

    def test_a_dead_end_not_marked_final(self):
        text = states("A: One. (start)", "B: Two.", "A -> B: go", "grid:", "A | B")
        self.assertEqual(self.rules(text), [("ERROR", "dead-end")])

    def test_a_state_missing_from_the_grid(self):
        text = states("A: One. (start)", "B: Two. (final)", "A -> B: go", "grid:", "A | .")
        self.assertEqual(self.rules(text), [("ERROR", "not-in-grid")])

    def test_no_grid_at_all(self):
        text = states("A: One. (start) (final)")
        self.assertIn(("ERROR", "not-in-grid"), self.rules(text))

    def test_an_arrow_naming_an_unknown_state(self):
        text = states("A: One. (start)", "B: Two. (final)", "A -> B: go", "A -> Z: lost", "grid:", "A | B")
        self.assertEqual(self.rules(text), [("ERROR", "unknown-state")])

    def test_a_grid_naming_an_unknown_state(self):
        text = states("A: One. (start) (final)", "grid:", "A | Q")
        self.assertIn(("ERROR", "unknown-state"), self.rules(text))

    def test_more_than_eight_states(self):
        names = "ABCDEFGHI"
        rows = [f"{n}: One." + (" (start)" if n == "A" else "") for n in names]
        rows += [f"{a} -> {b}: go" for a, b in zip(names, names[1:])]
        rows += ["grid:", "A B C D", "E F G H", "I"]
        self.assertIn(("ERROR", "over-budget"), self.rules(states(*rows)))

    def test_more_than_ten_arrows_is_a_warning_not_an_error(self):
        base = ["A: One. (start)", "B: Two.", "C: Three. (final)"]
        arrows = [f"{a} -> {b}: go" for a, b in [("A", "B"), ("B", "A")] * 5] + ["B -> C: done"]
        report = self.check(states(*base, *arrows, "grid:", "A | B | C"))
        self.assertIn(("WARNING", "over-budget"), [(f["level"], f["rule"]) for f in report["findings"]])
        self.assertEqual(report["errors"], 0)
        self.assertIn("11 arrows, at most 10", report["findings"][0]["message"])
        ten = self.check(states(*base, *arrows[1:], "grid:", "A | B | C"))
        self.assertEqual(ten["findings"], [])

    def test_a_grid_past_four_by_three(self):
        rows = ["A: One. (start)", "B: Two.", "C: Three.", "D: Four.", "E: Five. (final)",
                "A -> B: go", "B -> C: go", "C -> D: go", "D -> E: go", "grid:", "A B C D E"]
        self.assertIn(("ERROR", "over-budget"), self.rules(states(*rows)))

    def test_a_state_with_no_sentence_and_a_repeated_name(self):
        text = states("A:", "B: Two. (start)", "B: Again.", "grid:", "B")
        self.assertEqual([r for r in self.rules(text) if r[1] == "malformed"], [("ERROR", "malformed")] * 2)

    def test_an_unclosed_or_empty_block(self):
        self.assertIn(("ERROR", "malformed"), self.rules("```states The run\nA: One.\n"))
        self.assertIn(("ERROR", "malformed"), self.rules("```states The run\n```\n"))

    def test_the_screen_a_state_shows_is_not_part_of_the_sentence(self):
        text = states("A: One. shows login-form (start)", "B: Two. (final)", "A -> B: go", "grid:", "A | B")
        self.assertEqual(self.rules(text + screen("title: Login", head="login-form The login form", notes=())), [])
        self.assertEqual(self.rules(text), [("ERROR", "unknown-screen")])
        self.assertIn("state A shows screen login-form, which no screen block defines",
                      self.check(text)["findings"][0]["message"])

    def test_a_screen_no_state_shows_warns_once_each_and_never_fails_strict(self):
        linked = states("A: One. shows one (start)", "B: Two. (final)", "A -> B: go", "grid:", "A | B")
        two = screen("text: a", head="one The one", notes=()) + screen("text: b", head="two The two", notes=())
        rules = lambda t: [r for r in self.rules(t) if r[1] == "screen-not-shown"]
        self.assertEqual(rules(linked + two), [("WARNING", "screen-not-shown")])
        warn = [f for f in self.check(linked + two)["findings"] if f["rule"] == "screen-not-shown"][0]
        self.assertEqual(warn["message"], "screen `two` is not shown by any state: end the state it belongs to "
                         "with `shows two`, or leave it if it belongs to none")
        self.assertEqual(len(rules(LIFECYCLE + two)), 2)
        self.assertEqual(rules(two), [])
        self.assertEqual(self.run_main(linked + two, "--strict")[0], 0)

    def test_more_than_two_blocks_and_a_block_with_no_title_warn(self):
        self.assertIn(("WARNING", "too-many-blocks"), self.rules(LIFECYCLE * 3))
        self.assertIn(("WARNING", "no-title"), self.rules(LIFECYCLE.replace("A review", "")))

    def test_a_block_in_a_simple_spec_warns(self):
        self.assertIn(("WARNING", "simple-size"), self.rules(LIFECYCLE, size="simple"))

    def test_strict_exits_1_on_a_state_error(self):
        bad = states("A: One. (start)", "grid:", "A")
        self.assertEqual((self.run_main(bad)[0], self.run_main(bad, "--strict")[0]), (0, 1))

    def test_a_states_fence_inside_another_fence_is_not_read(self):
        self.assertEqual(self.check("````markdown\n" + LIFECYCLE + "````\n")["state_blocks"], 0)


class TheProjectCopyIsTheShippedNode(unittest.TestCase):
    def test_this_repos_node_file_matches_the_shipped_part(self):
        repo = EXT.parents[1]
        for name in ("call-paths.md", "code-pins.md"):
            shipped = (EXT / "presets" / "_parts" / name).read_text(encoding="utf-8")
            mine = (repo / ".specify" / "companion" / "nodes" / name).read_text(encoding="utf-8")
            self.assertEqual(mine, shipped, name)


GOOD_PARTS = [
    "title: Settings",
    "row:",
    "  field: Name (changed) (1)",
    "  button: Save (new) (2)",
    "list: General | Account | Billing",
]
GOOD_NOTES = ["1: Name is editable. It was read only.", "2: Save is new. It writes the record."]


def screen(*rows: str, head: str = "settings The settings page", notes=GOOD_NOTES) -> str:
    return "\n".join([f"```screen {head}".rstrip(), *rows, "```", *notes]) + "\n"


class AGoodScreen(Repo):
    def test_passes_clean(self):
        report = self.check(screen(*GOOD_PARTS))
        self.assertEqual((report["errors"], report["warnings"]), (0, 0))
        self.assertEqual((report["screens"], report["parts"]), (1, 5))

    def test_says_so_in_one_line(self):
        code, out = self.run_main(screen(*GOOD_PARTS))
        self.assertEqual(code, 0)
        self.assertIn("1 screen, 5 parts", out)
        self.assertIn("Every screen holds to its grammar", out)

    def test_calls_and_screens_in_one_plan_are_counted_apart(self):
        report = self.check(calls("  settle() @ src/server.mjs:10") + "\n" + screen(*GOOD_PARTS))
        self.assertEqual((report["blocks"], report["screens"]), (1, 1))

    def test_a_screen_with_no_dots_needs_no_notes(self):
        self.assertEqual(self.rules(screen("text: Plain", notes=[])), [])

    def test_a_screen_shown_inside_another_fence_is_not_read(self):
        self.assertEqual(self.check("````markdown\n" + screen("nonsense") + "````\n")["screens"], 0)

    def test_crlf_input_reads_the_same(self):
        self.assertEqual(self.check(screen(*GOOD_PARTS).replace("\n", "\r\n"))["errors"], 0)

    def test_the_side_file_is_read_too(self):
        (self.spec / "screens.md").write_text(screen(*GOOD_PARTS), encoding="utf-8")
        code, out = self.run_main("# Plan\n")
        self.assertEqual(code, 0)
        self.assertIn("1 screen", out)


class ScreenErrors(Repo):
    def test_an_unknown_part_kind(self):
        self.assertIn(("ERROR", "unknown-part"), self.rules(screen("image: logo.png", notes=[])))

    def test_a_line_with_no_kind(self):
        self.assertIn(("ERROR", "malformed"), self.rules(screen("just words", notes=[])))

    def test_a_dot_with_no_note(self):
        self.assertIn(("ERROR", "dot-without-note"), self.rules(screen(*GOOD_PARTS, notes=GOOD_NOTES[:1])))

    def test_a_note_with_no_dot(self):
        self.assertIn(("ERROR", "note-without-dot"), self.rules(screen("text: a (1)", notes=GOOD_NOTES)))

    def test_the_same_note_twice(self):
        rules = self.rules(screen("text: a (1)", notes=["1: One. Two.", "1: Again. Two."]))
        self.assertIn(("ERROR", "malformed"), rules)

    def test_the_same_dot_twice(self):
        self.assertIn(("ERROR", "malformed"), self.rules(screen("text: a (1)", "text: b (1)", notes=["1: One. Two."])))

    def test_a_duplicate_screen_name(self):
        text = screen("text: a", head="home Home") + "\n" + screen("text: b", head="home Home again")
        self.assertEqual(self.rules(text).count(("ERROR", "duplicate-screen")), 1)

    def test_an_odd_indent(self):
        self.assertIn(("ERROR", "bad-indent"), self.rules(screen("row:", "   text: a", notes=[])))

    def test_a_tab(self):
        self.assertIn(("ERROR", "bad-indent"), self.rules(screen("row:", "\ttext: a", notes=[])))

    def test_a_level_skipped(self):
        self.assertIn(("ERROR", "bad-indent"), self.rules(screen("row:", "    text: a", notes=[])))

    def test_a_part_under_a_part_that_is_not_a_row(self):
        self.assertIn(("ERROR", "bad-indent"), self.rules(screen("text: a", "  text: b", notes=[])))

    def test_an_indented_first_line(self):
        self.assertIn(("ERROR", "bad-indent"), self.rules(screen("  text: a", notes=[])))

    def test_more_than_fourteen_parts(self):
        rows = [f"text: part {i}" for i in range(15)]
        self.assertIn(("ERROR", "over-budget"), self.rules(screen(*rows, notes=[])))
        self.assertNotIn(("ERROR", "over-budget"), self.rules(screen(*rows[:14], notes=[])))

    def test_more_than_five_dots(self):
        rows = [f"text: part {i} ({i + 1})" for i in range(6)]
        notes = [f"{i + 1}: Lead {i}. Rest." for i in range(6)]
        self.assertIn(("ERROR", "over-budget"), self.rules(screen(*rows, notes=notes)))
        self.assertNotIn(("ERROR", "over-budget"), self.rules(screen(*rows[:5], notes=notes[:5])))

    def test_a_row_with_text_or_a_part_with_none(self):
        self.assertIn(("ERROR", "malformed"), self.rules(screen("row: side by side", "  text: a", notes=[])))
        self.assertIn(("ERROR", "malformed"), self.rules(screen("button:", notes=[])))

    def test_an_empty_list_item(self):
        self.assertIn(("ERROR", "malformed"), self.rules(screen("list: a | | b", notes=[])))

    def test_no_name_or_a_name_that_is_not_one_word(self):
        self.assertIn(("ERROR", "malformed"), self.rules(screen("text: a", head="", notes=[])))
        self.assertIn(("ERROR", "malformed"), self.rules(screen("text: a", head='a"b Title', notes=[])))

    def test_an_unclosed_or_empty_block(self):
        self.assertIn(("ERROR", "malformed"), self.rules("```screen home Home\ntext: a\n"))
        self.assertIn(("ERROR", "malformed"), self.rules("```screen home Home\n```\n"))

    def test_strict_exits_1_on_an_error_and_plain_exits_0(self):
        bad = screen("image: logo.png", notes=[])
        self.assertEqual(self.run_main(bad)[0], 0)
        self.assertEqual(self.run_main(bad, "--strict")[0], 1)


class ScreenWarnings(Repo):
    def test_more_than_two_screens(self):
        text = "\n".join(screen("text: a", head=f"s{i} Screen {i}", notes=[]) for i in range(3))
        self.assertIn(("WARNING", "over-budget"), self.rules(text))

    def test_a_screen_with_no_title(self):
        self.assertIn(("WARNING", "no-title"), self.rules(screen("text: a", head="home", notes=[])))

    def test_a_screen_in_a_simple_spec(self):
        self.assertIn(("WARNING", "simple-size"), self.rules(screen(*GOOD_PARTS), size="simple"))

    def test_warnings_never_fail_strict(self):
        self.assertEqual(self.run_main(screen("text: a", head="home", notes=[]), "--strict")[0], 0)


class TheScreensNodeIsMirrored(unittest.TestCase):
    def test_this_repos_node_file_matches_the_shipped_part(self):
        repo = EXT.parents[1]
        shipped = (EXT / "presets" / "_parts" / "screens.md").read_text(encoding="utf-8")
        mine = (repo / ".specify" / "companion" / "nodes" / "screens.md").read_text(encoding="utf-8")
        self.assertEqual(mine, shipped)

    def test_the_part_leaves_the_check_to_the_block_picker_and_the_recorder(self):
        shipped = (EXT / "presets" / "_parts" / "screens.md").read_text(encoding="utf-8")
        self.assertNotIn("--verify-run", shipped)
        self.assertNotIn("check_plan.py", shipped)

    def test_this_repos_states_node_file_matches_the_shipped_part(self):
        repo = EXT.parents[1]
        shipped = (EXT / "presets" / "_parts" / "states.md").read_text(encoding="utf-8")
        mine = (repo / ".specify" / "companion" / "nodes" / "states.md").read_text(encoding="utf-8")
        self.assertEqual(mine, shipped)

    def test_the_states_part_leaves_the_check_to_the_block_picker_and_the_recorder(self):
        shipped = (EXT / "presets" / "_parts" / "states.md").read_text(encoding="utf-8")
        self.assertNotIn("--verify-run", shipped)
        self.assertNotIn("check_plan.py", shipped)


class ThePickerPrintsTheCheck(unittest.TestCase):
    def test_the_check_comes_from_the_block_picker_once(self):
        script = EXT / "scripts" / "plan-blocks.py"
        out = subprocess.run([sys.executable, str(script), "--feature-dir", "nowhere", "calls", "states"],
                             capture_output=True, text=True).stdout
        self.assertEqual(out.count("check_plan.py"), 1)

    def test_no_part_carries_the_check_itself(self):
        for name in ("call-paths", "code-pins", "states", "screens"):
            self.assertNotIn("check_plan.py", (EXT / "presets" / "_parts" / f"{name}.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
