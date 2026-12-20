---
id: mark-claims
name: Mark claims nobody checked
summary: Makes every claim in the plan about today's code cite a file and line, or say it is unverified.
kind: author
command: plan
reads: [plan-doc]
---
**Source every claim `plan.md` and its side files make about how the code behaves today.** Each one cites the `path:line` you read it at, or ends `(unverified)`. Open the line before you cite it. Library behaviour recalled from memory is `(unverified)` too.

When a requirement or the approach depends on an `(unverified)` claim, check it now. If you cannot, make it a step a person runs under Verify, or the question on `Decide:`.
