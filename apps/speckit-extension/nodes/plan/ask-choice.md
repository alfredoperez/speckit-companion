---
id: ask-choice
name: Ask about an open choice
summary: Asks the plan's one open choice at the review stop, waits for your answer, and corrects the plan if you pick another option.
kind: gate
command: plan
reads: [review-first]
---
**Ask the plan's open choice at the review stop, before this step closes.** An auto run stops here too: it skips approvals, not a choice nobody made. Go through `Decide:`, the spec's Assumptions and every default you put in the plan. A choice is open when the request's own words do not settle it and the answer changes what a user sees, what it costs or what can break. A label, an order or a starting value you made up is an open choice: writing it down as an assumption does not settle it. An `Asked choice:` concern with no `by: you` decision is still open, even when a gate was approved since. Print the one that matters most, or that there is none:

```
[companion] Open choice: <the question, or none>
```

With `none`, write `Decide: none`, or keep the answer about a rule that the line already holds, ask nothing and go on. When a `by: you` decision in `.spec-context.json` already answers this very question, name the answer there and go on.

Otherwise make the line `Decide: [NEEDS CLARIFICATION: <the question> A. <option> B. <option>] No tasks or code before the answer.`, which holds this step open. Say the plan is ready to review and that answering also approves the rest of it. Ask with at most three options and your recommendation first, then **end your turn and wait**:

| What is open | Options |
|---|---|
| [the question, in the user's terms] | A. [option] (recommended) · B. [option] · C. [option] |

**Your choice**: _[wait for the user's response]_

**Only the person's own words about this question answer it.** "Looks good", "continue" or an approved gate does not: ask again. "You pick" does, and takes the recommendation. Record the answer the moment it arrives:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --decision '{"decision": "<the answer, in their terms>", "id": "ask-choice-plan", "by": "you"}'
```
Put the answer on the `Decide:` line in place of the marker. If they picked another option, correct `plan.md`, its side files and the spec to match. Then close the step. This was the review stop, so do not stop for the plan again.

**Unattended** (the dispatched prompt or `.spec-context.json` says `unattended: true`, or the input says `workflow engine step`): never pick for them. Leave the marker on the `Decide:` line and record the question as a concern:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Asked choice: <the question>", "step": "plan"}'
```
Then end the whole run here, an auto run too, with the question and its options in the summary. Leave the plan step open: it stays in progress until the person answers and runs plan again.
