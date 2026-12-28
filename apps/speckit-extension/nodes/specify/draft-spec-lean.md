---
id: draft-spec-lean
name: Draft a short spec
summary: Writes a short spec. What changes, the stories, the requirements, what stays out and what was assumed.
kind: author
command: specify
writes: spec.md
reads: [resolve-dir]
---
**Look at the code yourself, at most three reads or searches**, only to see where the change lands. No reader workers. Record what you found as `context` in the wrap-up call.

2. Create `<feature_directory>/spec.md` with these sections, in order, and no others. Write **what** users need and **why**, not **how**, in plain words. Say each fact once: a rule that is a requirement is not repeated in a story, an edge case or an assumption. When the brief names a ticket id or URL, or carries a `Source:` line, put one `**Source**: <ticket>` line under the title, copied exactly; never fetch it.

   - `## What changes`: exactly two plain sentences on what changes for the user. No list, no id, no file or function name.
   - `## User Scenarios & Testing`: one `### User Story N - <short title> (Priority: P1|P2|P3)` per independent slice, P1 first. Under each, one sentence for the journey and one or two `**Given** … **When** … **Then** …` lines. No "why this priority" and no "independent test" line.
   - `## Requirements`, then `### Functional Requirements`: numbered `FR-001…`, each one testable MUST statement. The edge cases that change what gets built (empty input, reload, two at once, a failure) are requirements here, not a section of their own.
   - `## Non-goals`: what this change leaves out, one line each.
   - `## Assumptions`: the default you chose for each thing the request left open, one line each.
   - `## Exact values to keep` *(only when the request pins exact values)*: every literal the result must match, in backticks, exactly as written.

   **Build what was asked and nothing more.** Behaviour the request does not name goes under Non-goals, never into a requirement, even when it looks like a natural extra.

   The length follows the request: about 300 words for a small one, and never more than about 600.

3. Tighten every requirement until it is testable. Write `spec.md` and no other file: no checklist file, and nothing under `checklists/`. Carry the Functional Requirements into the wrap-up call as `coverage`, each with its one-line text as `title`.
