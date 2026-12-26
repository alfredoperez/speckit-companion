---
"speckit-viewer": minor
---

A plan that stopped at a question says so. Pass the question as `planQuestion` on the viewer state (`planQuestionOf` from `speckit-viewer/core/planQuestion` reads it from the plan's text). The header then reads "Waiting for you" and the plan's step stops spinning. The question's row has a button for each answer and sends the new `answerPlan` action; without an `answer`, the host asks for the person's own words.
