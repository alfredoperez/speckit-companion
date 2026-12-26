---
id: implement-exec
name: Execute the tasks
summary: Builds the tasks phase by phase and ticks each phase the moment its last task is done.
kind: author
command: implement
writes: tasks.md
reads: []
---
1. Work in the `<feature_directory>` you stamped the start in, above. Load `<feature_directory>/tasks.md`, `plan.md`, and the feature spec (`spec.md`, or `<short-name>.spec.md` in a project written before this), plus `data-model.md`, `contracts/` and `research.md` if present: an option `research.md` rejected stays rejected. Read `.specify/memory/constitution.md` when it exists and follow it in the code and the tests. An exception the person granted, a `by: you` decision that names the rule, is part of the rules. A task that breaks any other rule is a problem to report, not to build.

   **Then look at the spec's checklists.** When `<feature_directory>/checklists/` has files, count the open (`- [ ]`) and ticked (`- [x]`) items of each and show the counts as a table. Nothing open, or no such files: go on. Items open: ask `<n> checklist items are still open. Build anyway?` before you write any code, and wait for the answer. Ticking is the person's job, so never change a box. **Unattended** (the input or `.spec-context.json` says `unattended: true`) or a `workflow engine step`: ask nothing, record it and go on:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Built with <n> open checklist items: <file> (<n>)", "step": "implement"}'
   ```

2. Work `tasks.md` **phase by phase, in dependency order**: **Setup**, then **Foundational** (which blocks every story), then each **user-story** phase in priority order (P1 first), then **Polish**. `tasks.md` lays each phase out as ordered **waves** separated by `**⟶ Wait …**` join lines. The waves are a **dependency map**: tasks inside one wave are independent of each other, so any order is safe, and a `⟶ Wait` line marks where the next tasks depend on everything above it. **Execute wave by wave, in order, and stop at each `⟶ Wait` line until the wave above is done.** Halt on a failed task and report the cause.

   **On a new project, or when the change adds a tool that makes files, leave the ignore files right.** In a git repository, `.gitignore` covers what this stack makes: dependencies, build output, logs, coverage and `.env*` secrets. Do the same for a tool the change sets up that has its own ignore list (Docker, Prettier, Terraform, Helm, an ESLint config's `ignores`). Add only missing lines, never remove one, and never create an `.npmignore`: npm would stop reading `.gitignore`.

3. **One part, when the input names one.** When the input asks for one phase or one user story, build only that part's open tasks and leave the rest unticked. When a task it depends on is still open, build that one first and say so. The checks after this step then judge only the requirements those tasks name.

   **Otherwise build every phase yourself, in this one session.** Do not hand a phase or a wave to a worker: each one starts cold and reads the documents again, for the same result.

4. **Close each phase with one call the moment its last task is done**, listing that phase's tasks and no others:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --close-task <this phase's ids, e.g. T001,T002,T003> --by ai --did "<one line for the phase>" --files "<files>"
   ```
   One call folds the finishes, checks the boxes and times the phase as one unit, then prints the next phase's ids to close. Never close task by task or wave by wave, and never save the closes for the end of the step: phases closed together share one time, and the doctor reports it. Never hand-edit a checkbox.

5. **Run the project's own checks before you call this done.** Validating against the spec's **Functional Requirements** and **Success Criteria** by reading is not validation. Run the suite and the type-check or build the project actually uses, read from its `package.json` scripts, `Makefile`, or the repo's own instructions, and do not invent a command: a test you wrote and never executed is a guess about your own code.

   - **A test you authored that fails is your task, not a follow-up.** Fix it now.
   - **A pre-existing test your change invalidated is also yours.** Renaming what a component shows breaks the test asserting the old text. Updating it is part of the change, not scope creep.
   - **A test file that does not compile counts as failing.** Check the suite actually ran, not merely that the command exited.
   - **If you genuinely cannot run them**, because no test script exists or the environment forbids it, say so explicitly in the summary and record it as a concern below. Do not describe a read-through as though it were a run.

   **Then read your own diff and delete what it does not need**: a helper with one caller, a branch no input reaches, a wrapper that only forwards. Then report a short summary of what was built and anything left undone.

**Output**: working changes per `tasks.md`, with completed tasks checked off.
