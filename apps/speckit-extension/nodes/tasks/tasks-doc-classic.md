---
id: tasks-doc-classic
name: Write the task list from Spec Kit's template
summary: Writes the task list with exactly the sections and line format of Spec Kit's own template.
kind: author
command: tasks
writes: tasks.md
reads: []
---
1. Work in the `<feature_directory>` you stamped the start in, above. Load `plan.md` and `spec.md`, both required, plus `data-model.md`, `contracts/`, and `research.md` if present. Read `.specify/memory/constitution.md` when it exists: a rule about how work is done (tests first, a review, docs) shows in the tasks and their order. An exception the person granted, a `by: you` decision that names the rule, is part of the rules.

2. Create `<feature_directory>/tasks.md` from `.specify/companion/built/tasks-template.md`, the Spec Kit template this project uses. Read it first. **The finished list has the template's headings, worded and ordered as they are there, and no other heading**, whatever the size of the change. No scale note, no wave headers and no files line. Replace the sample tasks with real ones, fill every placeholder, and drop the front matter, the HTML comments and the bracketed notes.
   - **Path Conventions** names this project's real paths.
   - One phase per user story, in priority order, between Foundational and Polish, each with the template's goal, independent test, blocks and checkpoint. Number the phases in order. Setup and Foundational keep their heading when they have no task, with one line saying so.
   - **Dependencies & Execution Order**, **Parallel Example**, **Implementation Strategy** and **Notes** keep every part the template has, written for this feature's own stories and tasks. One Parallel Example, for the first story.

3. **Every task is one line in the template's format**: `- [ ] T001 [P] [US1] Description with the exact file path`, with the id plain, numbered in the order the work happens.
   - `[P]` marks a task in a different file from the others around it and with no open dependency. `[US1]` appears on story tasks only.
   - A file two stories would both touch is built in Foundational, or in the earliest story that needs it.
   - Tests only when they are asked for: by the request, the spec or a rule of the constitution. Then each story gets the template's tests block, written to fail first. Otherwise leave that block and its heading out, as the template says.
   - On a new project, or when the change adds a tool that makes files, one Setup task adds the ignore entries the stack needs.
   - Polish has one task that runs the project's test and lint suites against the Success Criteria, unless a hook under `commands.implement.hooks.after.implement-exec` in `.specify/companion.yml` carries `owns: validation` (any other hook there does not count): then that task says the hook owns it, so the suites run in exactly one place.

4. **When `data-model.md` exists, cite every constrained field in a task that builds it.** A field is constrained when the data model makes it required, limits its length or values, or validates it in any other way; a rule its type carries counts too. Name each as `data-model.md` plus its exact `Entity.field`, for example `(data-model.md Todo.starred, Todo.text)`, in at least one task that writes the code. A test task does not count. Walk the data model's fields once before you finish.

5. **Capture the requirement→task map** so "which tasks cover FR-X?" is answerable from the context file (best-effort; skip silently if `python3` is unavailable). Carry each requirement's one-line text as its `title`:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step tasks --batch '{
     "coverage": [
       {"req": "FR-001", "title": "<the requirement one-line text>", "tasks": "T001,T004"},
       {"req": "FR-002", "title": "<…>", "tasks": "T005"}
     ],
     "step_summary": {"summary": "<task count + phase shape in one line>"}
   }'
   ```

**Output**: `<feature_directory>/tasks.md` with the template's sections and no others.
