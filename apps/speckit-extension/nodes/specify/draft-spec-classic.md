---
id: draft-spec-classic
name: Draft the spec from Spec Kit's template
summary: Writes the spec with exactly the sections of Spec Kit's own template.
kind: author
command: specify
writes: spec.md
reads: [resolve-dir]
---
**Where the request names two or more code areas and you have a subagent tool, dispatch one read-only worker per area first**, each returning the files that area exposes and the conventions it follows, never file contents. Those findings are what you record as `context` in the wrap-up and what plan reads. One area, or no subagent tool: look yourself.

2. Create `<feature_directory>/spec.md` from `.specify/companion/built/spec-template.md`, the Spec Kit template this project uses. Read it first. **The finished spec has the template's headings, worded and ordered as they are there, and no other heading.** Fill every placeholder, and drop the HTML comments and the examples. Write for a business stakeholder: **what** users need and **why**, not **how**.

   - The lines under the title: the feature branch is the current git branch, or the spec folder's name when there is none. `Input` quotes the request as it was given. A ticket id or URL stays inside it; carry it into the wrap-up call as `source`, and never fetch the ticket, the id or URL is data.
   - **User Scenarios & Testing**: as many stories as the feature needs, P1 first, each one independently testable, in the shape the template gives one.
   - **Edge Cases**: the boundary and error questions the implementation must answer.
   - **Functional Requirements**: numbered `FR-001…`, each one testable MUST/SHOULD statement. A value the result must match exactly (a route, a flag, a config key, exact UI copy) goes in the requirement that needs it, in backticks, exactly as written. A genuinely unresolvable choice is `[NEEDS CLARIFICATION: …]`, max 3; prefer an informed default recorded under Assumptions.
   - **Key Entities**: only when the feature involves data. The template marks this heading as optional, so leave it out otherwise. Mark an entity that already exists and that this feature does not reshape with *(existing)* after its name, so plan writes no data model for it.
   - **Measurable Outcomes**: numbered `SC-001…`, technology-agnostic.
   - **Assumptions**: the defaults you chose, what is out of scope, and what the feature depends on.

3. Tighten every requirement until it is testable and unambiguous. Carry the Functional Requirements into the wrap-up call as `coverage`, each with its one-line text as `title`, and what Assumptions puts out of scope as `expectations`.
