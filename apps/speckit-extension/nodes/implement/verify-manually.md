---
id: verify-manually
name: Verify it by hand
summary: Writes a list of things to click and what should happen, then waits for a person to try them.
kind: gate
command: implement
reads: [implement-exec]
---
**Stop and have a person use it.** Before this step is called done, write the click-through and hand it over.

Green tests are not the same claim as working software. A run can finish with every test passing, every review clean, and a button that does nothing, because the tests assert what the code does and nobody opened the thing.

Write `<feature_directory>/verify.md`, one check per acceptance scenario and Verification plan step in the spec, in the order a person would actually do them; the **Verify** lines in `plan.md` are only a seed. Keep the steps already in the file:

```markdown
# Verify by hand: [FEATURE NAME]

Each step is something to do and what should happen. Press Pass or Fail for what you
see, not what you expect. Press Skip when you cannot do a step, and say why.

- [ ] **Do:** open the todo list with three items, one starred
      **See:** the starred one shows a filled star; the others are outlines
- [ ] **Do:** click Starred in the header
      **See:** the list shows only the starred item, and the count reads 1
- [ ] **Do:** reload the page
      **See:** the star and the filter selection both survive

## What did not work

_(leave empty if everything above passed; otherwise one `- **Step N:** what happened` line per failed check)_
```

Rules for writing it:

- **Keep each See on one line.** Steps may sit under several headings; **Step N** counts them through the whole file.
- **One line per acceptance scenario**, plus one per requirement that produced something visible. A scenario with no line means nobody will look at it.
- **Say what to do and what to see, separately.** "Check the filter works" is not a check; it asks the reader to invent the test and grade their own invention.
- **Start every path from a state the reader can reach**, not from where the implementation happened to be.
- **Include the boring ones.** The dead button is always on the path somebody assumed was fine.

Then **stop and ask the person to run it**, and never tick a step or run `speckit.companion.mark-complete` yourself: both say a person saw it. In the viewer they press **Pass**, **Fail** or **Skip** on each step of `verify.md`. When they tell you here instead, write what they said into the file, a tick for a pass and one `- **Step N:** …` line under `## What did not work` or `## Skipped` for the rest, and record each passed step as a check:

```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --verified '{"what": "<the step's Do text>", "result": "passed by hand"}'
```

Anything that failed is work in this spec, not a follow-up: it is a requirement that was reported done and is not. Fix it, then ask the person to check that step again.

**Unattended** (the dispatched prompt or `.spec-context.json` says `unattended: true`, or the input says `workflow engine step`): write `verify.md`, leave every step open and go on with the rest of the run. While a step is open, the spec stays at `implemented`. Say in your summary: `Waits for a person's check: <n> steps in <feature_directory>/verify.md`.
