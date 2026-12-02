---
id: docs-and-rules
name: Name the docs and rules this change adds
---
**Add a `## Rules and docs` section to `plan.md`.** A spec records one change; the code docs and the project rules are what the next change reads. Name what this change adds to them, as two short lists:

- **Rules**: each exact line to add to the project's rules file (`CLAUDE.md` or `AGENTS.md`) or to a lint or test rule, and the file it goes in. Add a rule only for something the next change would get wrong without it.
- **Code docs**: for each code area in the spec's **Where it lives today**, the doc that describes that area (`docs/<area>.md`, or a `README.md` beside the code) and what this change makes true there. An area with no doc: say whether this change should start one.

Each fact goes in one place. If the code already says it, write nothing. Either list may read "None", with the reason in a few words. The build step makes these edits as tasks.
