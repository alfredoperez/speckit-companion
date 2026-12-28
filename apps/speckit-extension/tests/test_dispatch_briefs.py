#!/usr/bin/env python3
"""Plan's dispatch is decided by a script, and the doctor sees whether it happened.

Prose that said "dispatch when…" was argued away by unattended runs. These tests hold
the replacement: the script prints briefs or says to work inline, each worker's
check-in reaches the trace, and a closed plan with no check-ins is named.

Stdlib `unittest` only.
"""
from __future__ import annotations

import importlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"
sys.path.insert(0, str(SCRIPTS))

doctor_checks = importlib.import_module("doctor_checks")
dispatch_briefs = importlib.import_module("dispatch-briefs")


def _tasks(start, n):
    return "\n".join(f"- [ ] **T{i:03d}** [P] task {i} · src/f{i}.ts" for i in range(start, start + n))


# Spec 612's Foundational phase: a tests block and an implementation block with no join between them,
# two waves of four, and a lone task after a join with no wave header.
FOUNDATIONAL_612 = f"""## Phase 1: Setup

- [ ] **T001** setup · package.json

## Phase 2: Foundational

### Tests

**Wave 1 — independent (different files):**

{_tasks(2, 7)}

### Implementation

**Wave 1 — independent (different files):**

{_tasks(9, 4)}

**⟶ Wait for Wave 1 to finish, then:**

{_tasks(13, 4)}

**⟶ Wait for Wave 2 to finish, then:**

{_tasks(17, 4)}

**⟶ Wait for Wave 3 to finish, then:**

- [ ] **T021** wire it · src/index.ts

## Phase 3: User Story 1 - Something (P1)

{_tasks(22, 6)}
"""


PLAN_CLOSED = [
    {"step": "plan", "kind": "start", "at": "2026-09-19T10:00:00Z", "by": "extension"},
    {"step": "plan", "kind": "complete", "at": "2026-09-19T10:10:00Z", "by": "ai"},
]


#: A spec that names a new entity and a new API, so plan calls for both design docs.
SPEC_BOTH = "# spec\n\n## Functional Requirements\n\nFR-001: expose a `POST /things` endpoint.\n\n### Key Entities\n\n- **Thing**: new record.\n"
#: The FIRM-12078 shape: a rename on an entity that already exists, no API.
SPEC_RENAME = ("# spec\n\n## Functional Requirements\n\nFR-001: Staff MUST be able to rename a stage.\n\n### Key Entities\n\n"
               "- **Stage** *(existing)*: a named group of tasks.\n\n## Success Criteria\n\n- the rest holds\n")


class DispatchBriefs(unittest.TestCase):
    def _feature(self, spec=SPEC_BOTH, **ctx):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        d = Path(tmp.name) / "specs" / "001-thing"
        d.mkdir(parents=True)
        (d / "thing.spec.md").write_text(spec)
        (d / ".spec-context.json").write_text(json.dumps({"history": PLAN_CLOSED, **ctx}))
        return d

    def _run(self, d, *args):
        return subprocess.run([sys.executable, str(SCRIPTS / "dispatch-briefs.py"),
                               "--feature-dir", str(d), *args], capture_output=True, text=True)

    def test_three_areas_print_one_reader_brief_each(self):
        d = self._feature(context=["area: src/a", "area: src/b", "area: src/c", "constraint: x"])
        out = self._run(d).stdout
        self.assertIn("Dispatch these 3 readers", out)
        self.assertIn("=== reader: 1 ===", out)
        self.assertIn("--checkin \"reader: 2\"", out)
        self.assertIn("`src/b`", out)

    def test_a_reader_brief_names_the_checkout_and_asks_for_no_write(self):
        d = self._feature(context=["area: src/a", "area: src/b", "area: src/c"])
        out = self._run(d).stdout
        brief = out.split("=== reader: 1 ===\n", 1)[1].split("\n", 1)[0]
        self.assertIn(f"Work only in `{d.resolve().parent.parent}`", brief)
        self.assertIn(f"`{d.resolve()}/.spec-context.json`", brief)
        self.assertNotIn("--checkin", brief, "a read-only worker cannot be asked to write its check-in")
        self.assertIn("As each reader returns its finding, record it:", out)

    def test_two_areas_are_read_inline(self):
        out = self._run(self._feature(context=["area: src/a", "area: src/b"])).stdout
        self.assertIn("Working inline", out)

    def test_with_no_spec_file_the_brief_names_spec_md(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertTrue(dispatch_briefs.spec_file(Path(tmp)).endswith("spec.md"))

    def test_many_areas_share_four_readers(self):
        d = self._feature(context=[f"area: src/f{i}.ts" for i in range(8)])
        out = self._run(d).stdout
        self.assertIn("Dispatch these 4 readers", out)
        self.assertIn("`src/f0.ts`, `src/f4.ts`", out)

    def test_one_area_works_inline(self):
        out = self._run(self._feature(context=["area: src/a"])).stdout
        self.assertIn("Working inline", out)

    def test_design_docs_dispatch_unless_simple(self):
        self.assertIn("Dispatch these 2 design docs", self._run(self._feature(size="normal"), "--docs").stdout)
        self.assertIn("Working inline", self._run(self._feature(size="simple"), "--docs").stdout)

    def test_a_rename_of_an_existing_entity_with_no_api_writes_no_design_doc(self):
        out = self._run(self._feature(SPEC_RENAME, size="normal"), "--docs").stdout
        self.assertIn("Working inline: no design document applies", out)
        self.assertIn("skip data-model.md: the spec names no new entity", out)
        self.assertIn("skip contracts/: the spec names no new or changed interface", out)
        self.assertNotIn("=== doc:", out)

    def test_each_design_doc_follows_its_own_signal(self):
        entity_only = "# spec\n\n## Key Entities\n\n- **Invoice**: a bill.\n- **Stage** *(existing)*: tasks.\n"
        api_only = "# spec\n\n## Functional Requirements\n\nThe GraphQL mutation gains a field.\n\n### Key Entities\n\n- **Stage** *(existing)*: x\n"
        self.assertEqual(dispatch_briefs.design_docs(self._feature(entity_only)), ["data-model.md"])
        self.assertEqual(dispatch_briefs.design_docs(self._feature(api_only)), ["contracts/"])
        out = self._run(self._feature(entity_only, size="normal"), "--docs").stdout
        self.assertIn("write data-model.md yourself; skip contracts/", out)

    def test_the_stock_key_entities_heading_counts(self):
        spec = "# spec\n\n### Key Entities *(include if feature involves data)*\n\n- **Invoice**: a bill.\n"
        self.assertEqual(dispatch_briefs.design_docs(self._feature(spec)), ["data-model.md"])

    def test_a_nested_bullet_under_an_existing_entity_is_not_a_new_entity(self):
        spec = "# spec\n\n### Key Entities\n\n- **Stage** *(existing)*: tasks.\n  - name: renamed\n"
        self.assertEqual(dispatch_briefs.design_docs(self._feature(spec)), [])

    def test_an_api_word_outside_requirements_does_not_call_for_contracts(self):
        spec = ("# spec\n\n## Edge Cases\n\n- The CLI and API stay as they are.\n\n"
                "## Functional Requirements\n\nFR-001: rename a stage.\n")
        self.assertEqual(dispatch_briefs.design_docs(self._feature(spec)), [])

    def test_a_pinned_endpoint_calls_for_contracts_under_the_new_and_the_old_heading(self):
        for heading in ("Exact values to keep", "Verbatim Constraints"):
            spec = f"# spec\n\n## Functional Requirements\n\nFR-001: rename a stage.\n\n## {heading}\n\n- endpoint `/things`\n"
            self.assertEqual(dispatch_briefs.design_docs(self._feature(spec)), ["contracts/"], heading)

    def test_any_interface_others_build_against_calls_for_contracts(self):
        def docs(rule):
            return dispatch_briefs.design_docs(self._feature(f"# spec\n\n## Functional Requirements\n\nFR-001: {rule}\n"))
        for rule in ("The store MUST publish an `order.paid` event.", "The library MUST export a `parse` function.",
                     "The report MUST use the file format of last year.", "A plugin MUST add its own panel.",
                     "The settings MUST be saved as a JSON file."):
            self.assertEqual(docs(rule), ["contracts/"], rule)
        for rule in ("A person MUST see the events of the day.", "The change MUST add no new library.",
                     "The page MUST show each file by name.", "A person MUST be able to publish an event and choose its event type.",
                     "A teacher MUST be able to export the class list.", "The heading MUST name the package that ships today."):
            self.assertEqual(docs(rule), [], rule)

    def test_an_unreadable_spec_keeps_both_design_docs(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(dispatch_briefs.design_docs(Path(tmp)), ["data-model.md", "contracts/"])

    def test_a_closed_plan_with_no_checkins_is_named(self):
        d = self._feature(context=["area: src/a", "area: src/b", "area: src/c"], size="normal")
        self._run(d)
        self._run(d, "--docs")
        _, findings = doctor_checks.check_dispatch(d, json.loads((d / ".spec-context.json").read_text()))
        titles = [f.title for f in findings]
        self.assertIn("plan read the code inline instead of dispatching 3 readers", titles)
        self.assertEqual(len(findings), 2)

    def test_checkins_from_an_earlier_run_do_not_count(self):
        d = self._feature(context=["area: src/a", "area: src/b"], size="normal")
        self._run(d, "--checkin", "reader: 1")
        ctx = json.loads((d / ".spec-context.json").read_text())
        ctx["history"] = [{"step": "plan", "kind": "start", "at": "2999-01-01T00:00:00Z", "by": "extension"},
                          {"step": "plan", "kind": "complete", "at": "2999-01-01T00:10:00Z", "by": "ai"}]
        self.assertEqual(doctor_checks.check_dispatch(d, ctx)[1], [], "nothing was offered in this run")

    def test_a_simple_run_folds_plan_so_plan_is_not_judged(self):
        d = self._feature(context=["area: src/a", "area: src/b"], size="simple")
        _, findings = doctor_checks.check_dispatch(d, json.loads((d / ".spec-context.json").read_text()))
        self.assertEqual(findings, [])

    def test_checkins_clear_the_finding(self):
        d = self._feature(context=["area: src/a", "area: src/b"], size="normal")
        for label in ("reader: 1", "doc: data-model.md"):
            self.assertEqual(self._run(d, "--checkin", label).returncode, 0)
        _, findings = doctor_checks.check_dispatch(d, json.loads((d / ".spec-context.json").read_text()))
        self.assertEqual(findings, [])


class FoundationalWaves(unittest.TestCase):
    def _feature(self, tasks_md, **ctx):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        d = Path(tmp.name) / "specs" / "001-thing"
        d.mkdir(parents=True)
        (d / "thing.spec.md").write_text("# spec\n")
        (d / "tasks.md").write_text(tasks_md)
        (d / ".spec-context.json").write_text(json.dumps({"history": PLAN_CLOSED, **ctx}))
        return d

    def _run(self, d, *args):
        return subprocess.run([sys.executable, str(SCRIPTS / "dispatch-briefs.py"),
                               "--feature-dir", str(d), *args], capture_output=True, text=True)

    def test_tests_and_implementation_are_separate_waves(self):
        waves = dispatch_briefs.foundational_waves(FOUNDATIONAL_612)
        self.assertEqual([len(w) for w in waves], [7, 4, 4, 4, 1])
        self.assertEqual(waves[4], ["T021"])

    def test_a_task_that_mentions_a_join_is_still_a_task(self):
        text = "## Phase 2: Foundational\n\n- [ ] **T001** split at `⟶ Wait` lines · a.py\n- [ ] **T002** b · b.py\n"
        self.assertEqual(dispatch_briefs.foundational_waves(text), [["T001", "T002"]])

    def test_plain_task_lines_count_and_fenced_ones_do_not(self):
        text = "## Phase 2: Foundational\n\n- [ ] T001 a\n* [ ] T002 b\n```\n- [ ] T003 example\n```\n"
        self.assertEqual(dispatch_briefs.foundational_waves(text), [["T001", "T002"]])

    def test_only_a_phase_heading_opens_foundational(self):
        text = "## Parallel Example: Foundational Tests\n\n- [ ] T009 x\n\n## Phase 2: Foundational\n\n- [ ] T001 a\n"
        self.assertEqual(dispatch_briefs.foundational_waves(text), [["T001"]])

    def test_only_the_next_unfinished_wave_is_briefed(self):
        out = self._run(self._feature(FOUNDATIONAL_612), "--waves").stdout
        for label in ("wave: 1.1", "wave: 1.3"):
            self.assertIn(f"=== {label} ===", out)
        self.assertNotIn("wave: 1.4", out, "seven tasks make three workers of two tasks or more")
        self.assertNotIn("wave: 2.", out, "a later wave must wait for this one's join line")
        self.assertIn("build T002, T005, T008 from", out)
        self.assertIn("--by ai --did", out)

    def test_four_edits_to_four_files_stay_inline(self):
        small = "## Phase 2: Foundational\n\n" + _tasks(1, 4) + "\n\n## Phase 3: User Story 1 - x (P1)\n"
        self.assertIn("Build Foundational wave 1 yourself: T001, T002, T003, T004",
                      self._run(self._feature(small), "--waves").stdout)

    def test_many_tasks_on_few_files_stay_inline(self):
        same = "\n".join(f"- [ ] **T{i:03d}** edit · `src/config.ts`" for i in range(1, 7))
        text = "## Phase 2: Foundational\n\n" + same + "\n\n## Phase 3: User Story 1 - x (P1)\n"
        self.assertIn("yourself", self._run(self._feature(text), "--waves").stdout)

    def test_files_are_read_from_code_spans_and_plain_paths(self):
        text = "- [ ] **T001** a in `src/a.ts` and src/b/c.py\n- [ ] **T002** no file named here\n"
        self.assertEqual(dispatch_briefs.task_files(text, ["T001", "T002"]), {"src/a.ts", "src/b/c.py", "T002"})

    def test_finished_tasks_move_it_to_the_next_wave_and_are_not_briefed_again(self):
        done = FOUNDATIONAL_612
        for n in range(2, 13):
            done = done.replace(f"- [ ] **T{n:03d}**", f"- [x] **T{n:03d}**")
        done = done.replace("- [ ] **T013**", "- [x] **T013**")
        out = self._run(self._feature(done), "--waves").stdout
        self.assertIn("Build Foundational wave 3 yourself: T014, T015, T016", out)

    def test_a_missing_foundational_phase_is_not_reported_as_done(self):
        out = self._run(self._feature("## Phase 2 — Foundational\n\n- [ ] T001 a\n"), "--waves").stdout
        self.assertIn("No `## Phase N: Foundational` heading", out)

    def test_a_wave_built_inline_on_instruction_is_not_faulted(self):
        history = PLAN_CLOSED + [
            {"step": "implement", "kind": "start", "at": "2000-01-01T00:00:00.000Z", "by": "extension"},
            {"step": "implement", "kind": "complete", "at": "2999-01-01T00:00:00.000Z", "by": "ai"},
        ]
        partial = FOUNDATIONAL_612.replace("- [ ] **T002**", "- [x] **T002**").replace("- [ ] **T003**", "- [x] **T003**")
        partial = partial.replace("- [ ] **T004**", "- [x] **T004**").replace("- [ ] **T005**", "- [x] **T005**")
        d = self._feature(partial, size="simple")
        ctx = {"history": history, "size": "simple"}
        self.assertIn("yourself", self._run(d, "--waves").stdout)
        self.assertEqual(doctor_checks.check_dispatch(d, ctx)[1], [])

    def test_leading_trailing_and_back_to_back_joins_leave_no_empty_waves(self):
        text = ("## Phase 2: Foundational\n\n**⟶ Wait for Setup, then:**\n\n- [ ] T001 a\n\n"
                "**⟶ Wait, then:**\n**⟶ Wait again, then:**\n\n- [ ] T002 b\n\n**⟶ Wait, then:**\n")
        self.assertEqual(dispatch_briefs.foundational_waves(text), [["T001"], ["T002"]])

    def test_small_waves_stay_inline(self):
        small = "## Phase 2: Foundational\n\n" + _tasks(1, 3) + "\n\n## Phase 3: User Story 1 - x (P1)\n"
        self.assertIn("Build Foundational wave 1 yourself: T001, T002, T003", self._run(self._feature(small), "--waves").stdout)

    def test_a_closed_implement_that_skipped_its_wave_workers_is_named(self):
        history = PLAN_CLOSED + [
            {"step": "implement", "kind": "start", "at": "2026-09-19T11:00:00Z", "by": "extension"},
            {"step": "implement", "kind": "complete", "at": "2026-09-19T11:30:00Z", "by": "ai"},
        ]
        big = "## Phase 2: Foundational\n\n" + "\n\n**⟶ Wait, then:**\n\n".join(
            _tasks(1 + 8 * w, 8) for w in range(2)) + "\n\n## Phase 3: User Story 1 - x (P1)\n"
        d = self._feature(big, size="simple")
        ctx = {"history": history, "size": "simple"}
        (d / ".spec-context.json").write_text(json.dumps(ctx))
        _, findings = doctor_checks.check_dispatch(d, ctx)
        self.assertEqual(findings, [], "a spec never offered wave workers is not faulted")
        for done_through in (0, 8):
            text = big
            for n in range(1, 1 + done_through):
                text = text.replace(f"- [ ] **T{n:03d}**", f"- [x] **T{n:03d}**")
            (d / "tasks.md").write_text(text)
            self._run(d, "--waves")
        (d / "tasks.md").write_text(big)
        _, findings = doctor_checks.check_dispatch(d, ctx)
        self.assertIn("implement built 2 Foundational waves inline instead of dispatching their workers",
                      [f.title for f in findings])
        for label in [f"wave: {w}.{n}" for w in (1, 2) for n in (1, 2, 3)]:
            self._run(d, "--checkin", label)
        _, findings = doctor_checks.check_dispatch(d, ctx)
        self.assertIn("implement built 2 Foundational waves inline instead of dispatching their workers",
                      [f.title for f in findings], "three of four workers per wave is not all of them")
        for label in ("wave: 1.4", "wave: 2.4"):
            self._run(d, "--checkin", label)
        _, findings = doctor_checks.check_dispatch(d, ctx)
        self.assertEqual(findings, [])


if __name__ == "__main__":
    unittest.main()
