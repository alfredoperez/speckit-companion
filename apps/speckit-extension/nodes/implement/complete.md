---
id: complete
name: Close implement
summary: Marks the build done once every task is ticked and the project's checks pass.
kind: control
command: implement
reads: []
---
10. **Close implement at `implemented`.** Once every task in `tasks.md` is checked off, the work validates and the mandatory `after_implement` hooks ran and passed, close the step. After a build of one part, make the same call with `--part` added: it ends this run, counts what is open and leaves the spec in progress. When the requirements check ran and its first answer found nothing, the call below completes the spec. Otherwise implement ends at `implemented`, and `converge` completes the spec when it finds nothing left to build.

   **"Validates" means the project's own checks ran and passed.** A spec MUST NOT be marked complete over a failing suite the run introduced: fix it, or leave the work open and say why. Where the checks genuinely could not be run, record that as a concern before closing, so the state reads "finished, unverified" instead of implying "finished, verified". Run from the repository root; the feature directory resolves on its own:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step implement --advance --by ai --set workflow=companion
   ```
   The `--set` pins which workflow ran the spec in the same write, so a mid-run join keeps Companion dispatch. This closes the implement step. The script alone decides between `implemented` and `completed`; never write either yourself. Best-effort and idempotent: if `python3` is unavailable, warn and skip without failing the host command.
