---
id: no-size
name: Skip the size check
summary: Runs every change the same way, with no size check. Plan and tasks both run, each in a short form.
kind: control
command: specify
reads: [resolve-dir]
---
7. **This workflow does not size the change.** There is no verdict and no step is skipped: `plan` and `tasks` both run after this step, each in its short form.

   - The spec is `spec.md` only. No **Approach** section, no `plan.md` and no `tasks.md` here: the plan and tasks steps write those.
   - In the wrap-up call below, leave out `size`, `classification` and `approach`. Do not run the fold call.
   - **No later step settles open questions.** If the spec holds a `[NEEDS CLARIFICATION]` marker, replace it now with the most reasonable default, written under Assumptions.
