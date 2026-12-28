---
id: lean-plan
name: Keep the plan short
summary: Takes one short look at the code and holds the plan to a summary, the files to change and the key decisions.
kind: control
command: plan
reads: []
---
**This workflow always writes a short plan.** Do not read a size: the budget below holds for every change.

1. Work in the `<feature_directory>` you stamped the start in, above. Load `<feature_directory>/spec.md`, `.specify/memory/constitution.md` if present, and the `context` entries `specify` recorded in `.spec-context.json`.

   Then take **one bounded look at the code: at most six reads or searches**, yourself, with no reader workers. Stop as soon as you can name every file the change touches and the pattern each one follows.

The budget for the step below:

- `plan.md` holds three things: the **Summary**, a **Files to change** list (one line a file: the real path, never a pattern, then `new` or `changed` and what), and **Key decisions** (at most five Decision / why lines, each ending with the requirement it serves: `Serves FR-###`). About 200 words in all.
- Skip the Project Structure tree, the blocks (calls, code, states, screens), `research.md`, `data-model.md` and `contracts/`.
- Skip the Constitution Check section unless there is a real violation to flag. Still check the request against the rules.

Where the step below would produce something this budget skips, omit it. Do not produce it and then delete it.

**Check the decisions once, before you hand off.** Take each key decision and read every requirement in `spec.md` against it. Ask: is there a case where following this decision breaks that requirement? A condition in a decision ("only if", "unless", "when", "unchanged") is where they break, so check each one in the code, after `plan.md` is written:

1. Search for every place that changes the value the condition reads. This search is on top of the six above.
2. For each place found, not only the one you had in mind, ask what the person loses when it runs at the worst moment, and which requirement that breaks.
3. Fix the decision in `plan.md` when one breaks a requirement. When two requirements pull against each other, keep both by testing a narrower value.

**End your reply with the key decisions**, one line each, so the person sees them without opening the file. Under a decision with a condition, add one line: `Checked: <the value> is changed by <each file found>; <what that does>`. Do not wait for an answer.
