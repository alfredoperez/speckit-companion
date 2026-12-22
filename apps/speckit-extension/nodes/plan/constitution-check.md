---
id: constitution-check
name: Check against the constitution
summary: Checks the plan against the project's rules, and asks you before building anything your request makes break one.
kind: gate
command: plan
reads: [plan-doc]
---
3. **Constitution Check**: add a `## Constitution Check` section to `plan.md` as a table: one row per constitution principle with a PASS / justified-violation assessment. This is a gate before Phase 0 research, re-checked after Phase 1 design. **Only the person grants an exception to a binding rule** (a MUST, a "never", a "non-negotiable"). That the request asks for the behavior is not the exception, and never the justification.

   - **Your design breaks the rule**, and another design delivers the request within it: use that design and ask nothing.
   - **The request itself breaks the rule**, because no design delivers it and follows the rule: ask, as below. When a `by: you` decision in `.spec-context.json`, or the person's own words in the request or this input, already names the rule and says to keep it or set it aside, do not ask again: record it and follow it, as below. When this input answers the question left on the `Decide:` line or in an `Asked choice:` concern, that is the answer even if it does not repeat the rule.
   - **Neither**: ask nothing and say nothing about this check outside the table.

   Justify each granted exception in a short **Complexity Tracking** table (violation | why needed | simpler alternative rejected). Omit Complexity Tracking when there are none; ERROR on an unjustified gate failure.

   **To ask, stop here, before research, tasks or code.** Put the question on the `Decide:` line of `plan.md`, before any other choice there. When the plan has no such line, open it with a `## Decisions needed` section above the Summary that holds only this line. The marker holds this step open:

   ```
   Decide: [NEEDS CLARIFICATION: <the rule, quoted> <the behavior the request asks for that breaks it> Follow the rule or make an exception?] No tasks or code before the answer.
   ```

   Ask with one row per broken rule and your recommendation marked, then **end your turn and wait**:

   | The rule | What you asked for | Options |
   |---|---|---|
   | "[the rule, in the constitution's words]" | [the behavior that breaks it] | A. Follow the rule: [what the request loses] (recommended) · B. Make an exception, for this change only: [what then happens] |

   **Your choice**: _[wait for the user's response]_

   "Looks good", "continue" or an approved gate does not answer it: ask again. "You pick" does, and takes the recommendation. Record the answer the moment it arrives:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --decision '{"decision": "<the answer, in their terms, naming the rule>", "id": "rule-<principle>", "by": "you"}'
   ```
   Put the answer on the `Decide:` line in place of the marker, and in the principle's row: PASS when the rule stands, or a justified violation the person granted. Correct `plan.md` and `spec.md` wherever they assume the other option. Then go on with the plan.

   **Unattended** (the dispatched prompt or `.spec-context.json` says `unattended: true`, or the input says `workflow engine step`): never pick for them. Leave the marker on the `Decide:` line and record the question as a concern:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Asked choice: <the question>", "step": "plan"}'
   ```
   Then end the whole run here, an auto run too, with the question and its options in the summary. Leave the plan step open: it stays in progress until the person answers and runs plan again.
