---
"speckit-viewer": minor
---

A change split into slices shows as one piece of work. `linksOf` reads each record's `parent` and returns a `roadmap`: the parent and its slices in build order. The Overview draws it as a Roadmap card with each slice's status, on the parent and on every slice. The card is also exported from `speckit-viewer/view` as `RoadmapSection`.
