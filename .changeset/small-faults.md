---
"speckit-viewer": minor
---

A spec with one story no longer lists it twice. A `diff` block wraps with its signs in their own column. A checklist needs no second-level heading. Verify says "passed", "failed", "skipped" and "Not run", and offers every step once. A wrapped Note, Warning or Purpose reads as markdown on every line. `toBlocks` keeps a list inside a list: an item is `{ text, lists }`, and `listItems` draws them.
