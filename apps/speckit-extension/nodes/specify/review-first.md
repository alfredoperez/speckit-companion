---
id: review-first
name: Open with what to review
summary: Opens the spec with the problem, the biggest unknown and one assumption for you to confirm.
kind: author
command: specify
reads: [resolve-dir]
---
**Put a `## Decisions needed` section in `spec.md` right after `## What changes`**, above User Scenarios: exactly three labelled lines. `Problem:` the problem in one sentence. `Biggest unknown:` what the code or the request leaves open that matters most. `Check this assumption:` one fact about today's code or its users that a person can confirm or deny, the default they are most likely to overrule; a default that changes what a user sees goes here. A choice between designs is not this line: it is the plan's `Decide:`.
