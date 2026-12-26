---
description: "Record the converge finish in .spec-context.json for the Companion GUI"
---

# Capture Converge Finish

Run this from the repository root to record that converge finished; if `python3` is missing, say the step was not recorded and carry on.

```bash
python3 .specify/extensions/companion/scripts/write-context.py --hook finish --step converge
```

Then make the offers a Companion run holds back. Only when the spec's `.spec-context.json` says `"workflow": "companion"` and `"status": "completed"`, and `.specify/extensions.yml` lists an enabled hook under `hooks.after_implement` with `optional: true` from an extension other than `companion`: emit each one's block, the way `.specify/extensions/companion/commands/reference/speckit-hooks.md` says for an optional hook in the after pass. Offer it, never run it yourself, and not twice in one session. Otherwise say nothing.
