---
id: classify-size-simple
name: Treat the change as small
summary: Runs the change as small, with one short spec and then the code. A high-risk change still runs the full pipeline.
kind: control
command: specify
reads: [resolve-dir]
---
**This workflow treats every change as small.** The person chose that, so do not size the change yourself: the verdict is `simple`. Take **one bounded look at the code** (at most three reads or searches) to see what to change and whether one of the two exceptions holds:

- **High risk.** The change touches an item in **Contained risk** below. The verdict is `normal` and the full pipeline runs.
- **The request asks for more.** It says to run the full pipeline on this change. The verdict is `normal`.

<!-- speckit-companion:part sizing -->

<!-- /speckit-companion:part sizing -->

   Use this list for **Contained risk** only: an unclear or large change is still `simple` here, never `oversized`. Estimate `projectedFiles` and `projectedTasks` as you go, with `scopeSignal` `"none"`.

   **No later step settles open questions in this workflow.** Choose the most reasonable default for each one, write it under Assumptions, and leave no `[NEEDS CLARIFICATION]` marker in the spec.

   Print the verdict with its reason, then run the branch it names:

   ```
   [companion] Size: <simple|normal> (<reason>).
   ```

   The reason is `this workflow runs changes as small`, `risk not contained: touches <the high-risk item>, so the full pipeline runs`, or `you asked for the full pipeline`.
