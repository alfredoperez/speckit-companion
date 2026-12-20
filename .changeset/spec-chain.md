---
"speckit-viewer": minor
---

The Overview has a Spec chain card that draws every spec joined by extends and replaces links. Pass the joined specs as `specChain` on the viewer state. Without it, the card shows the links the spec's own record names. `extendsIsSpec`, `supersedesIsSpec`, `replacedBy` and `extendedBy` are gone from the viewer state, and so is the `SpecLink` type; `specChain` carries what they did.
