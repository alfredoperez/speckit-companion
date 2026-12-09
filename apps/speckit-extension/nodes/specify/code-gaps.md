---
id: code-gaps
name: Say what the code does not tell us
summary: Lists what the code could not answer, and the tests and shared code this change touches.
kind: author
command: specify
reads: [resolve-dir]
---
**Add a What the code does not tell us section to `spec.md`**, after Assumptions: what you looked for and did not find, the existing tests that pin behaviour this change alters (by file), and shared code this change touches. Claims about how code behaves today live here only, each citing `path:line` or ending `(unverified)`, and this section may name code where the rest of the spec does not.
