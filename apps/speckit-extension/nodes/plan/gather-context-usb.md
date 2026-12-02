---
id: gather-context-usb
name: Read what Understand found
kind: investigate
command: plan
reads: []
---
1. Read `.specify/feature.json` for the feature directory. The step's start is already stamped, above. Load the feature spec (`<feature_directory>/spec.md`) and `.specify/memory/constitution.md` if present. **Plan against the words the person used.** The record holds the request this run started from under `request`, word for word. Read it beside the spec, and where the two differ, the request is what was asked.

**The spec's "Where it lives today" is the map of the code, and a person has agreed it.** Do not rediscover it. Do not run `dispatch-briefs.py` and dispatch no reader or worker. Open a source file only when the map names it and you are about to change or cite a line in it, and read each such file once, in one call with the others. If you need a file the map does not name, open that one file and list it in `plan.md` under **Where the code changes** with the note `not in the map`. When the project keeps area notes, read the **Rules** and **Traps** in the `AREA.md` of each area you will change before you decide the change: the plan breaks none of them, and a trap that applies is named in the plan.
