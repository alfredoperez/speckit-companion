---
id: ask-first
name: Ask first when unclear
summary: Asks up to three questions before drafting when the request is unclear, instead of writing on a guess.
kind: gate
command: specify
reads: [resolve-dir]
---
**Ask before you draft when the request is unclear.** Take one bounded look at the code, at most three reads or searches. If you now know the outcome and where to change it, ask nothing and go on. A request that is clear but risky is not this node's case: the size check handles it.

If the outcome or where to change it is still unclear, print this line verbatim:

```
[companion] Request is unclear — asking before drafting.
```

Then ask at most three questions, the ones whose answers change what gets built, all at once, and wait:

| # | What is unclear | Options |
|---|---|---|
| 1 | [the question, in the user's terms] | A. [option] · B. [option] · C. something else |

**Your choice**: _[wait for the user's response]_

Record each answer the moment it arrives, keyed by its row, then size and draft the spec with the answers. A question the person skips becomes an assumption in the spec:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --decision '{"decision": "<the answer, in their terms>", "id": "ask-first-<n>", "by": "you"}'
```

**Unattended** (the dispatched prompt or `.spec-context.json` says `unattended: true`, or the input says `workflow engine step`): never guess. Record each open question as a concern, then stop before drafting and end the run with the questions in its summary:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Asked first: <the question>", "step": "specify"}'
```
Leave the specify step open: it stays in progress until the person answers and runs specify again, naming this folder.
