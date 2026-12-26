---
id: ask-choice
name: Ask about an open choice
summary: On a small change, asks the one choice your request left open and waits for your answer. Larger changes ask it in the plan.
kind: gate
command: specify
reads: [review-first]
---
**Stop here before a small change moves on, and ask its open choice.** Only when the verdict skips plan (`simple`, unless this project's routing note says otherwise). When plan runs, ask nothing: plan asks. An auto run stops here too: it skips approvals, not a choice nobody made.

Go through `Check this assumption:`, Assumptions and every default you put in the spec. A choice is open when the request's own words do not settle it and the answer changes what a user sees, what it costs or what can break. A label, an order or a starting value you made up is an open choice: writing it down as an assumption does not settle it. Print the one that matters most, or that there is none:

```
[companion] Open choice: <the question, or none>
```

With `none`, or when a `by: you` decision in `.spec-context.json` already answers this very question, ask nothing and go on. Otherwise make the `Check this assumption:` line `[NEEDS CLARIFICATION: <the question>]`, which holds this step open, and write no `plan.md`, `tasks.md` or wrap-up call yet. Ask with at most three options and your recommendation first, then **end your turn and wait**:

| What is open | Options |
|---|---|
| [the question, in the user's terms] | A. [option] (recommended) · B. [option] · C. [option] |

**Your choice**: _[wait for the user's response]_

**Only the person's own words about this question answer it.** "Looks good", "continue" or an approved gate does not: ask again. "You pick" does, and takes the recommendation. Record the answer the moment it arrives, replace the marker and correct `spec.md` to match, then go on:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --decision '{"decision": "<the answer, in their terms>", "id": "ask-choice-specify", "by": "you"}'
```

**Unattended** (the dispatched prompt or `.spec-context.json` says `unattended: true`, or the input says `workflow engine step`): never pick for them. Record the question as a concern:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Asked choice: <the question>", "step": "specify"}'
```
Then end the whole run here, an auto run too, with the question and its options in the summary. Record no size and leave the marker and the specify step open. When the person answers, go on from here in the same spec folder. Under the workflow engine, say how: run this command naming the folder with the answer, then resume the run.
