---
id: decision-log
name: List the decisions made for you
---
**Add a `## Decisions made for you` section to `plan.md`.** List every choice in this plan that neither the request nor the spec made: a library, where state lives, a name, a trade-off, a default. One table row each: `Decision | Other options | Why this one`. A choice with no real alternative is not a decision; leave it out. A row that rests on how the code behaves today cites `path:line`, or says `(unverified)` in Why this one. No decisions: write "None" and record nothing.

Record them in one call, one `--decision` per row, so a person can overrule any of them later:

```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --decision '{"decision": "<the choice>", "why": "<why this one>", "rejected": "<the other options>", "id": "plan-decision-<n>", "by": "ai"}'
```
