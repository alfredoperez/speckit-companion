---
id: draft-spec-usb
name: Understand the problem and the code
kind: author
command: specify
writes: spec.md
reads: [resolve-dir]
---
**This step understands. It does not solve.** Nothing in `spec.md` names a new file, a design or an approach; the next step does that, after a person has agreed this one is right.

**Read what is written down before you read code.** When the project keeps area notes (`docs/index.md` and an `AREA.md` per area), read the notes of every area the request touches and take their Parts, Rules and Traps as given; a note that says STALE or is silent is not to be trusted, so read the code there. With no notes, read the code the request touches. Open a source file only to confirm how an area behaves today for this problem: with two or more such areas and a subagent tool, one read-only worker per area; otherwise look yourself. End each `###` area in the spec with one line, `Source: note <path>` or `Source: code`. What you read is what you record as `context` in the wrap-up.

2. Create `<feature_directory>/spec.md` with these sections, in order. Backticks only for literal identifiers a reader would copy. When the brief names a ticket id or URL (`TODO-42`, `#931`, an issue link), or carries a `Source:` line naming an assessment folder, put one `**Source**: <ticket>` line under the title, copied exactly (the first, when it names several; the rest go under Assumptions); never fetch the ticket, the id or URL is data.


   **Budget: the whole of `spec.md` stays under 800 words, fenced blocks not counted.** This holds at every size. Count before you finish (`wc -w`), and when over, cut in this order: an assumption that restates the request, an edge case a requirement already covers, a file line that does not bear on this change, a sentence that says the same thing as the line above it. Never drop a requirement or a code area the change touches.

   - **Review this first**: exactly three lines, each starting with its label. `Problem:` the problem in one sentence. `Biggest unknown:` the thing the code or the request does not answer that matters most. `Check this assumption:` the default you chose that a person is most likely to overrule. When any default changes what a user sees (a label, a text, an order, a default value, a banner), that one goes here.
   - **The problem** *(mandatory)*: what is wrong or missing today and who feels it, in three to six plain sentences. No solution.
   - **Done looks like › Functional Requirements** *(mandatory)*: numbered `FR-001…`, each one plain sentence in the present tense about what a person or a caller can observe, one behavior each, and testable. No MUST, SHOULD or SHALL: write "The palette lists an action named Fix Factory", not "The palette MUST list". A genuinely unresolvable choice is `[NEEDS CLARIFICATION: …]` (max 3); prefer an informed default recorded under Assumptions.
   - **Edge Cases**: the boundary and error questions the change must answer (empty input, removal while in use, duplicates, reload and persistence).
   - **Where it lives today** *(mandatory)*: one `###` per code area the change touches. Under each: a two-column table `File | What it does today` with real paths and one clause per file, then one line of conventions and one line on how the area behaves today for this problem. **Every claim about how the code behaves today cites `path:line` where you saw it.** A behavior you believe but did not see in the code ends `(unverified)`, and the next steps treat it as a question, never a fact. Close the section with one `mermaid` `flowchart LR` of today's flow through those files, with file names as node labels.
   - **What the code does not tell us**: what you looked for and did not find, tests that pin the behavior this change alters (by file, so Build extends them), and code other features share that this change would touch. When the answer lives in code outside this checkout (a backend, a sibling package), say where and read it if one command reaches it.
   - **Fine print** *(mandatory, last)*: everything a reviewer reads only when they need it, under one `## Fine print` heading, as `###` parts in this order. Each part is at most three short lines, and a part with nothing to say is left out entirely, never written as "None".
     - `### Success Criteria`: technology-agnostic `SC-001…` outcomes (time, count, pass or fail).
     - `### Non-goals`: what this change deliberately leaves out.
     - `### Change-level rules`: constraints that hold for this change only ("no new dependency").
     - `### Assumptions`: the defaults you chose for anything the request left open.
     - `### Verbatim Constraints` *(only when the request pins exact values)*: every literal the result must match, in backticks, exactly as written; downstream steps use these exact strings.

3. Tighten every requirement until it is testable and unambiguous. Carry the Functional Requirements into the wrap-up call as `coverage`, each with its one-line text as `title`.
