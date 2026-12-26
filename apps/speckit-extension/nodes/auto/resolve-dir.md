---
id: resolve-dir
name: Resolve the spec folder
summary: Creates the numbered folder the new spec lives in and stores your request.
kind: control
command: auto
reads: []
---
1. **Leave the spec folder to specify.** The project chooses where a spec starts (in this checkout, on its own branch or in its own worktree), and the specify command below does it. A folder made here first would skip that choice. So make no folder, branch or worktree, never run `mint-spec-dir.py`, and record nothing yet: specify stamps its own start and stores the request.
   - `.specify/feature.json` still names the *previous* spec until specify has run. Never build on it.
   - When the request names a target path, or `SPECIFY_FEATURE_DIRECTORY` is set, specify uses that folder. Pass the request on as it is.
