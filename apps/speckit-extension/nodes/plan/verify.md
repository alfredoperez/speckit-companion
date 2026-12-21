---
id: verify
name: List how to check it by hand
summary: Ends the plan with up to six checks a person can run by hand.
kind: author
command: plan
reads: [plan-doc]
---
**End `plan.md` with a Verify section**: the spec's **Verification plan** as at most six `- [ ] **Do:** … **See:** … (FR-###)` lines a person can run by hand, each starting from a state they can reach and ending with the requirement it proves. Keep it at `simple` size too. A person walks these after implement, so no task in `tasks.md` walks them.
