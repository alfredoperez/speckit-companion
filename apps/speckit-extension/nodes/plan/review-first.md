---
id: review-first
name: Open with what to review
summary: Opens the plan with the one choice to make, the riskiest file and what must not break.
kind: author
command: plan
reads: [plan-doc]
---
**Open `plan.md` with a `## Decisions needed` section**, above the Summary: exactly three labelled lines. `Decide:` the one choice between designs a person makes before build; `Decide: none` when there is no real choice. When the spec's `Check this assumption:` turns out to be such a choice, it is this line, and the spec's line stays a fact to confirm. `Riskiest file:` the path where a mistake costs most, and why. `Must not break:` the existing behaviour this change most likely breaks. Keep this section at `simple` size too.
