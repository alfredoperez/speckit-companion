---
id: tasks-doc-lean
name: Write a short task list
summary: Writes one flat task list in build order, with a test for each requirement and no phases per story.
kind: author
command: tasks
writes: tasks.md
reads: []
---
1. Work in the `<feature_directory>` you stamped the start in, above. Load `plan.md` and `spec.md`, both required. Read `.specify/memory/constitution.md` when it exists: a rule about how work is done (tests first, a review, docs) shows in the tasks and their order. Do not explore the code again: the plan already names the files.

2. Create `<feature_directory>/tasks.md` as **one flat list in build order**, under the title and a single `## Tasks` heading. No phases, no waves, no story headings, no goals, no checkpoints.
   - One line a task, in this format: `- [ ] **T###** [P?] <what to do> (FR-###) · exact/file/path`
   - `[P]` marks a task that touches different files from its neighbours and waits for none of them.
   - One task covers one piece of work, not one file: files that change together for one reason share a task, their paths separated by commas.
   - Every requirement has a test that checks it through the public surface (the rendered screen, the CLI, the API) in the condition it states ("after a reload"). Tests that live in one file are one task, which names each requirement it covers.
   - The last task runs the project's test and lint suites.

3. End with one line that says what blocks what. Nothing after it.

4. Check two things once: every file in the plan is in a task, and every requirement is in a test task.

5. **Capture the requirement→task map** (best-effort; skip silently if `python3` is unavailable):
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step tasks --batch '{
     "coverage": [
       {"req": "FR-001", "title": "<the requirement one-line text>", "tasks": "T001,T004"}
     ],
     "step_summary": {"summary": "<task count in one line>"}
   }'
   ```

**Output**: `<feature_directory>/tasks.md`, one flat list.
