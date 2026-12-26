---
id: size-budget
name: Apply the size budget
summary: Reads the size of the change and decides how long the task list gets.
kind: control
command: tasks
reads: []
---
**Right-size this task list to the change.** Before drafting, read the recorded size from the spec's context: `.spec-context.json` → the `size` field (treat a missing value as `normal`). **Apply the budget to the step below, omitting anything it says to skip.**

- **`normal`**: produce the full phased task list exactly as the step describes. No trimming.
- **`oversized`**: produce the same full phased task list, and open it with a short **Scale note**, one or two sentences naming how many files and areas the change spans and what a reader should watch for. Size never trims here. An oversized change gets *more* signposting, not less.
- **`simple`**: a small change needs the tasks, not the ceremony. Produce a **lean** list:
  - **No baseline or setup task** for "run install/build to confirm green". That is not real work.
  - Group by phase still (Setup if any → Foundational → the work → Polish), but **drop the per-story `Goal` / `Independent Test` / `Checkpoint` blocks**. A small change ships in one pass, not as separate demoable slices.
  - End with a **one-line** dependency note (what blocks what), **not** the full "Dependencies & Execution Order" and "Parallel Opportunities" prose.
  - Keep every task line precise (the `T###`, the exact file, the requirement). Trim the framing, never the tasks.

This budget governs the step that follows. Where it would produce something the budget skips, omit it.
