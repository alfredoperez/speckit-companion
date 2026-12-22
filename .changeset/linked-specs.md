---
"speckit-viewer": minor
---

`<speckit-viewer>` takes the specs linked to the open one as `links`, so any host can draw the whole Spec chain card and the earlier decisions. `linksOf` in `speckit-viewer/core/specLineage` builds them from the project's `.spec-context.json` records, with the same rule VS Code uses. Clicking a linked spec comes out as an `openSpecFolder` action.
