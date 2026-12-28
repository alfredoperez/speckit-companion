---
id: finalize-classic
name: Finalise the spec for a full run
summary: Saves what the step learned and closes it, with plan and tasks always to follow.
kind: control
command: specify
reads: [draft-spec]
---
**Output**: `<feature_directory>/spec.md` and nothing else. This workflow does not size the change: plan and tasks always run and write `plan.md` and `tasks.md`, however small the change is and even when the request asks for a small run.

**Capture the whole wrap-up in one call.** Everything this step learned goes in a single `--batch`: what it worked *from* (the areas investigated, the constraints honored), the distilled intent, what is out of scope, and the workflow identity.

```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --batch '{
  "context": ["area: <path or subsystem>", "constraint: <rule honored>"],
  "expectations": ["<out-of-scope item>", "<another>"],
  "coverage": [{"req": "FR-001", "title": "<the requirement's one-line text>"}],
  "set": {"intent": "<one-line goal>", "workflow": "companion"}
}'
```

Best-effort as a whole: skip silently if `python3` is unavailable. Omit `expectations` and `context` when there is nothing worth recording; never invent either. A ticket the request names adds `"source": "<that ticket, as written>"` to `set`, and an earlier spec folder the request says it extends or supersedes adds `"extends"` or `"supersedes"` with that folder. **`workflow` is the one field that is not optional**: without it the shared writer defaults to `speckit`, and a later footer advance dispatches the stock command.

**Record completion.** After `spec.md` is written, close the specify step. The extension stamps the real end, so do **not** hand-write an `ai` complete for specify:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step specify --status specified --kind complete --by extension
```
