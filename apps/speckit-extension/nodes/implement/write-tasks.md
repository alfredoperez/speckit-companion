---
id: write-tasks
name: Write the task list inside the build
kind: author
command: implement
writes: tasks.md
reads: []
---
**Build starts by writing its own task list, and nothing stops between the list and the code.** This overrides the outline above: do not dispatch workers, do not run `dispatch-briefs.py`. If `tasks.md` already exists (a small change wrote it), skip this node.

1. Read `.specify/feature.json` for the feature directory. The step's start is already stamped, above. Load `plan.md` and the feature spec (`spec.md`), both required, plus `data-model.md`, `contracts/`, and `research.md` if present.

2. Create `<feature_directory>/tasks.md` organized **by slice**. This spec has no user stories: a slice is a group of the plan's **Acceptance checks** (`AC-###`) that prove one piece of behavior, so each slice can be built, tested and delivered on its own. Wherever a later step says "user story", read "slice". Use the line format `- [ ] **T###** [P?] [S#] Description · exact/file/path → AC-###`:
   - **One line a task, twelve words of description at most**: what to write, never how. The plan holds the how and the checks; do not restate a check's given, when or then. The whole of `tasks.md` stays under 450 words.
   - **Every task names the acceptance check that proves it**, as `→ AC-###` at the end of its line (several, comma-separated, when it serves several). A test task is the check itself: `Test AC-### <its condition in six words>`. A task no check can prove (a note, a rename) ends `→ none`.
   - `[P]` marks a task that is **independent** of the others in its wave: a different file with no incomplete dependency, so it can be built in any order or in parallel.
   - `[S#]` maps the task to its slice for traceability.

3. **Group each phase's work into ordered waves, never a flat list**, so a reader sees at a glance *which tasks are independent* and *where work has to wait*:
   - A **wave** is a set of tasks that touch different files and don't depend on each other, so they can be built in any order. Head it with a line like `**Wave 1 — independent (different files):**` and tag each of its tasks `[P]`.
   - Between waves, write an explicit join line, `**⟶ Wait for Wave 1 to finish, then:**`, before the tasks that depend on the previous wave. Those form the next wave, or run singly.
   - A wave of one is fine: a single task, no `[P]`. Same-file or dependent tasks are **never** in the same wave. Group every genuinely independent task of the phase into one wave, so the dependency boundaries are honest.

4. Group the waves into phases, in this order:
   - **Phase 1: Setup**: project structure, config, and tooling prerequisites shared by everything.
   - **Phase 2: Foundational**: core infrastructure that BLOCKS all stories (shared models/types, providers, routing, persistence). No user-story work begins until this phase is done.
   - **Phase 3 onward: one phase per slice**, headed `## Phase N: Slice N - <title>`, the slice the others build on first. For each slice: a `### Tests` block with exactly one task per acceptance check the slice owns, each naming the `AC-###` and its condition in six words, tested through the public surface (the rendered screen, the CLI, the API), never by reading storage or a store, written to fail first. **No other test tasks**, except one unit test task for a rule with several branches that the checks reach only once (name the rule and its branches). The slice's test count stays at or under its checks plus those rules; then `### Implementation` laid out as waves (foundation and models first, then the independent components/UI wave, then the integration wave), then a **Checkpoint** line stating the story is now independently functional and testable.
   - **Final phase: Polish**: cross-cutting cleanup, docs, and validation against the spec's Success Criteria. It includes one task that runs the test and lint suites against the Success Criteria, unless a hook under `commands.implement.hooks.after.implement-exec` in `.specify/companion.yml` carries `owns: validation` (any other hook there does not count): then write `- [ ] **T###** Validate against Success Criteria — owned by the project's post-implement validation hook (no separate suite run)` instead, so the suites run in exactly one place.

5. **Every file has exactly one owner phase.** Before writing the list, walk the files the plan names and give each to one phase. A file two stories would both touch is either foundational, so it goes in Phase 2 and is built before any story starts, or it is split so each story owns its own file (two service files, not one both edit). Open each story phase with one line, `Files: <the files it owns>`, and name the test files it owns under `### Tests`. Writing the list is one pass. Before you finish, grep your own list. A path appearing under two phases is the defect to fix here, not to discover there.

6. End with a **Dependencies & Execution Order** section of at most four bullets: first the phase order as one arrow line using each phase's short name (`Setup → Foundational → Slice 1 → Slice 2 → Polish`), then only the waits a reader could not guess. Each task names the concrete file it creates or edits.

7. **Capture the requirement→task map** so "which tasks cover FR-X?" is answerable from the context file (best-effort; skip silently if `python3` is unavailable, and the implement step fills each requirement's tests later). Carry each requirement's one-line text as its `title`, so the requirement is captured as readable content and not just an id:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step implement --batch '{
     "coverage": [
       {"req": "FR-001", "title": "<the requirement one-line text>", "tasks": "T001,T004"},
       {"req": "FR-002", "title": "<…>", "tasks": "T005"}
     ],
     "step_summary": {"summary": "<task count + phase shape in one line>"}
   }'
   ```

**Output**: `<feature_directory>/tasks.md`. Go straight on to the next node.
