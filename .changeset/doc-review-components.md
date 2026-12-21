---
"speckit-viewer": minor
---

Four review parts render from the new nodes' markdown: the Decisions needed card, the decision card with pictures and one pick, the unverified pill, and the verify checklist with Pass, Fail and Skip. A plan that already chose shows its approach as settled, with nothing to pick. `runDocRefinement` takes optional `ids` to send only those comments. Their choices come out as `reviewChoice`, `pickOption` and `verifyResult` actions.
