---
id: check-requirements
name: Check the requirements against the code
summary: Has a fresh worker read each requirement against the code and call it met, missing or at risk.
kind: gate
command: implement
reads: [implement-exec]
---
6a. **Read the recorded size first**: `.spec-context.json` → the `size` field, where a missing value means `normal`. At `simple` size, skip this check; at `normal` or `oversized`, run it.

**Hand the requirements and the diff to one worker that knows nothing about how you built this.** Re-reading your own work confirms your own reasoning, which is how a run ships a broken feature with every test green — so this check is only worth anything done by someone else.

Dispatch one worker in the foreground and take its answer in this same turn; never start it in the background and end your turn, because the step then sits idle until a notification arrives. Give it these and nothing else: the **Functional Requirements** from `spec.md` verbatim, the diff of what this run changed (against the commit implement started from, new files included), the project's conventions and, when there are any, the earlier decisions below. No plan, no task list, no summary of your approach. Those are what you want checked; handing them over is what breaks the check, because a worker told why the code is right will agree that it is right.

**Earlier decisions.** When `.spec-context.json` has `extends` or `supersedes`, open the `.spec-context.json` in each folder it names (a path from the project root, or a folder name under the specs folder) and take its `decisions`: each `decision`, `why` and `rejected`, with that spec's folder. Read them there and copy them into no file. Follow the direct link only. No link, a link that leaves this project or points at this spec, or a record you cannot read: leave them out.

Ask for one line per requirement, one of three verdicts, judging each requirement **as written** rather than as the implementation narrows it:

- **`met`** — name the code that satisfies it, not a restatement of it.
- **`missing`** — nothing in the diff does this.
- **`at risk`** — something does this and something else can undo it. Name both. This is the verdict that earns the node: a requirement can be satisfied in one place and defeated a few lines later by code that was already there, and both readings look reasonable alone. Tell it to say, too, whether a test covers the real screen the requirement describes or a component built inside the test file, because the second proves nothing about the app.

With earlier decisions in hand, ask for one more line for each one the diff goes against, and none for the rest:

- **`conflict`** — name the earlier decision, the spec that recorded it and the code that goes against it.

**A `conflict` closes in one of two ways.** Change the code so the decision holds, or, when the request means to change it, record a decision in this spec that names the earlier one, its spec and why it changed. Never edit the earlier record.

**An `at risk` closes with a test, never with an argument.** This is the whole point of the node and the one place it leaks: the reasoning that created a risk is the reasoning that will wave it away, and it sounds just as good the second time. A verdict answered with "that cannot happen because the library behaves this way" is not answered — that is a claim about the world, and the test is what settles it. Write the test that exercises the risk under the conditions the requirement names, not the conditions your implementation assumes. If the test passes, the risk was imaginary and you have proof. If you cannot write it, the risk is real and the code changes. A `missing` closes the same way: by code, not by explanation.

On a host without subagents, or when the worker fails, do the same check yourself from only those things: set the plan and the task list aside and read each requirement against the diff as if someone else wrote it. Keep what a failed worker returned, even if that is nothing: the record below asks for it.

Anything you still disagree with after that goes in your summary as an open concern, in one sentence, so the next reader sees it. When the check ran, never record this step done with an unanswered `missing` or `conflict`, or an untested `at risk`.
