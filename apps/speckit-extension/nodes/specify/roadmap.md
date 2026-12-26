---
id: roadmap
name: Split an oversized change
summary: When a change is too big for one spec, proposes smaller ones, waits for your yes, and links each to a roadmap.
kind: gate
command: specify
reads: [classify-size]
---
**Look at the size before you draft.** Take the first of these that fits:

- **`.spec-context.json` has `parent`: this spec is one slice of a roadmap.** Never split it again. Read its `spec.md`, the `roadmap.md` in the parent folder, and the `decisions` of each finished slice it needs. Then draft this slice only: keep its **Part of** line above the first section, and put what the other slices own under Non-goals.
- **The verdict is not `oversized`**: go on, and say nothing about slices.
- **The person already chose the size of this spec**: the request asks for one spec, or Spec Kit's `spec-size` extension is installed (`.specify/extensions/spec-size/`) and asked before this step. Go on with the scope they chose, and never size or ask twice.
- **Unattended** (the dispatched prompt or `.spec-context.json` says `unattended: true`, or the input says `workflow engine step`): never split a change on your own. Record it and go on with the whole change:
  ```bash
  python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Oversized: could be split into <slice>; <slice>; <slice>", "step": "specify"}'
  ```
- **Anything else**: propose the slices, as below.

**Cut slices a person can use one at a time.** Two to six of them. Each one delivers something that works and can be checked without the later ones, fits in a normal change, and cuts through every layer it needs: "the database", "the API" and "the screens" are not slices. Every part of the request lands in exactly one slice. A slice needs another only when it cannot work without it. When you cannot find two such slices, say so in one line and go on with one spec.

Create nothing yet. Show them, your recommendation first, then **end your turn and wait**:

**This is too big for one spec: <the one reason>.** I would split it into <n>:

| # | Slice | After it, a person can | Needs | Leaves out |
|---|---|---|---|---|
| 1 | <2 to 4 words> | <what works> | nothing | <what a later slice does> |

A. Split it like this (recommended) · B. Split it, with changes (say which) · C. Keep one spec

**Your choice**: _[wait for the user's response]_

"Looks good" about the table is A. An answer about anything else is not a yes: ask again.

**On C**, record it and go on with the whole change:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --decision '{"decision": "Keep one spec", "id": "roadmap", "by": "you"}'
```

**On A or B**, apply their changes and make the roadmap in one call. It writes `roadmap.md` in this folder, one numbered spec folder per slice with a short `spec.md` that names this one as its parent, and closes this step. Write in the language of the request:
```bash
python3 .specify/extensions/companion/scripts/roadmap.py --feature-dir <feature_directory> --answer "<the person's answer, in their words>" <<'COMPANION_ROADMAP'
{"title": "<the whole change>", "intent": "<its goal in one line>",
 "slices": [{"name": "<2 to 4 words for the folder>", "title": "<the slice>", "goal": "<what a person can do after it, from the verb on>",
             "includes": ["<part of the request>"], "leaves_out": ["<part>"], "needs": [<numbers of earlier slices>]}]}
COMPANION_ROADMAP
```
Then **end the specify command here**: write no spec, plan or tasks in this folder, and skip the steps below. Give the person the path of the roadmap, and what the script printed last: commit the roadmap and its slices, then run the command for the first slice from the folder it names.
