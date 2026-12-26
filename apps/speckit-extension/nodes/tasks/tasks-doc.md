---
id: tasks-doc
name: Write the task list
summary: Writes the task list, one phase per story, in the order the work has to happen.
kind: author
command: tasks
writes: tasks.md
reads: []
---
1. Work in the `<feature_directory>` you stamped the start in, above. Load `plan.md` and the feature spec (`spec.md`, or `<short-name>.spec.md` in a project written before this), both required, plus `data-model.md`, `contracts/`, and `research.md` if present. Read `.specify/memory/constitution.md` when it exists: a rule about how work is done (tests first, a review, docs) shows in the tasks and their order. An exception the person granted, a `by: you` decision that names the rule, is part of the rules.

2. Create `<feature_directory>/tasks.md` organized **by user story**, so each story can be implemented, tested, and delivered as an independent increment. Use the line format `- [ ] **T###** [P?] [US#] Description · exact/file/path`:
   - `[P]` marks a task that is **independent** of the others in its wave: a different file with no incomplete dependency, so it can be built in any order or in parallel.
   - `[US#]` maps the task to a user story from the spec for traceability.

3. **Group each phase's work into ordered waves, never a flat list**, so a reader sees at a glance *which tasks are independent* and *where work has to wait*:
   - A **wave** is a set of tasks that touch different files and don't depend on each other, so they can be built in any order. Head it with a line like `**Wave 1 — independent (different files):**` and tag each of its tasks `[P]`.
   - Between waves, write an explicit join line, `**⟶ Wait for Wave 1 to finish, then:**`, before the tasks that depend on the previous wave. Those form the next wave, or run singly.
   - A wave of one is fine: a single task, no `[P]`. Same-file or dependent tasks are **never** in the same wave. Group every genuinely independent task of the phase into one wave, so the dependency boundaries are honest.

4. Group the waves into phases, in this order:
   - **Phase 1: Setup**: project structure, config, and tooling prerequisites shared by everything. On a new project, or when the change adds a tool that makes files, one task adds the ignore entries the stack needs.
   - **Phase 2: Foundational**: core infrastructure that BLOCKS all stories (shared models/types, providers, routing, persistence). No user-story work begins until this phase is done.
   - **Phase 3 onward: one phase per user story**, in priority order (P1 first = the MVP slice). For each story: a `### Tests` block with one task per requirement the story covers, each naming the requirement and the exact condition it states ("after a reload", "while offline") and testing it through the public surface (the rendered screen, the CLI, the API), never by reading storage or a store, written to fail first; then `### Implementation` laid out as waves (foundation and models first, then the independent components/UI wave, then the integration wave), then a **Checkpoint** line stating the story is now independently functional and testable.
   - **Final phase: Polish**: cross-cutting cleanup, docs, and validation against the spec's Success Criteria. It includes one task that runs the test and lint suites against the Success Criteria, unless a hook under `commands.implement.hooks.after.implement-exec` in `.specify/companion.yml` carries `owns: validation` (any other hook there does not count): then write `- [ ] **T###** Validate against Success Criteria — owned by the project's post-implement validation hook (no separate suite run)` instead, so the suites run in exactly one place.

5. **Every file has exactly one owner phase.** Before writing the list, walk the files the plan names and give each to one phase. A file two stories would both touch is either foundational, so it goes in Phase 2 and is built before any story starts, or it is split so each story owns its own file (`enqueue.service.ts` and `replay.service.ts`, not one service both edit). Open each story phase with one line, `Files: <the files it owns>`, and name the test files it owns under `### Tests`. Implement builds the phases one after another in one session, and a story that owns its files can be built, tested and checked on its own. Before you finish, grep your own list. A path appearing under two phases is the defect to fix here, not to discover there.

6. **When `data-model.md` exists, cite every constrained field in a task that builds it.** A field is constrained when the data model makes it required, limits its length or values, or validates it in any other way; a rule its type carries counts too. Name each as `data-model.md` plus its exact `Entity.field`, for example `(data-model.md Todo.starred, Todo.text)`, in at least one task that writes the code, before the ` · ` and the file path. A test task does not count, and neither does the field's name alone. A citation is not a file the phase owns. Walk the data model's fields once before you finish.

7. End with a **Dependencies & Execution Order** section: the phase dependencies (Setup → Foundational → stories → Polish) and a one-line restatement of each phase's waves (which wave blocks which). Each task names the concrete file it creates or edits.

8. **Capture the requirement→task map** so "which tasks cover FR-X?" is answerable from the context file (best-effort; skip silently if `python3` is unavailable, and the implement step fills each requirement's tests later). Carry each requirement's one-line text as its `title`, so the requirement is captured as readable content and not just an id:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step tasks --batch '{
     "coverage": [
       {"req": "FR-001", "title": "<the requirement one-line text>", "tasks": "T001,T004"},
       {"req": "FR-002", "title": "<…>", "tasks": "T005"}
     ],
     "step_summary": {"summary": "<task count + phase shape in one line>"}
   }'
   ```

**Output**: `<feature_directory>/tasks.md` organized by user story into dependency-ordered phases, each phase laid out as explicit waves with join points.
