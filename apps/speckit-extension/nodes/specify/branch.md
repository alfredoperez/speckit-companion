---
id: branch
name: Take the short or the full path
summary: Sends the change down the path its size calls for, short or full.
kind: control
command: specify
reads: [classify-size]
---
7. **Branch on the verdict.** What a verdict skips is this project's choice: `simple` skips plan and tasks unless this project's routing note above says otherwise.

   - **The verdict skips plan and tasks: minimal mode.** Read `.specify/memory/constitution.md` when it exists: no plan step will check it, so the Approach and the tasks must follow its rules. Write **three lean files** in this one pass so the file-driven views (top stepper, sidebar, implement progress) reconcile with the history-driven fold. Never a single combined spec file:
     - Append an **Approach** section to the already-written `spec.md`: the files to touch and any dependencies, in a few bullets. This is the plan content, inline, and stays the plan source-of-truth.
     - Write `<feature_directory>/plan.md` as a **short pointer** to the spec's Approach (its title, then one sentence a reader can follow: the change was small enough to skip a separate plan, with links to `./spec.md#approach` and `./tasks.md`). Do **not** duplicate the approach bullets; `plan.md` references them.
     - Write `<feature_directory>/tasks.md` carrying the **real task checklist**: a dependency-ordered list, one per line as `- [ ] **T001** [P?] <description> + <path>` (`[P]` marks tasks that can run in parallel). This MUST be the actual checklist, not a pointer: implement progress counts these checkboxes, so a pointer would read 0/0. Include one test task per requirement, testing it through the public surface in the condition it states.

     Put the task checklist **only** in `tasks.md`. A second copy in the spec would drift. `spec.md` keeps the Approach; `tasks.md` owns the tasks.

     **Hooks other extensions put on plan and tasks still count.** When `.specify/extensions.yml` lists any under `hooks.before_plan`, `after_plan`, `before_tasks` or `after_tasks` whose `extension` is not `companion`, follow "Hooks of a folded step" in `.specify/extensions/companion/commands/reference/speckit-hooks.md`.

     Do **not** run `speckit.companion.plan` or `speckit.companion.tasks`: the three lean files plus the lifecycle fold below record those steps as satisfied.
   - **It skips only plan.** Do the same, without `tasks.md`: the tasks step writes it.
   - **It skips neither, or tasks alone: full pipeline.** Write `spec.md` only: no appended Approach section, no `plan.md` / `tasks.md` here, no lifecycle fold. Plan and tasks are produced and recorded by their own `speckit.companion.plan` and `speckit.companion.tasks` runs.
