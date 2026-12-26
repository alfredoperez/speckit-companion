---
id: draft-spec-bugfix
name: Draft the spec as a fix contract
summary: Writes the spec for a bug as what happens today, what should happen and what must not change.
kind: author
command: specify
writes: spec.md
reads: [resolve-dir]
---
2. Create `<feature_directory>/spec.md` as a **fix contract**: three statements of behaviour rather than a set of user stories. A fix is not a feature. Nobody wants it, they want the defect gone, and the story shape makes people invent a journey to hold a bug.

   Reproduce it before writing. A contract written from the report rather than from the behaviour describes the report. When the brief names a ticket id or URL (`TODO-42`, `#931`, an issue link), put one `**Source**: <ticket>` line under the spec's title, copied exactly (the first, when it names several; the rest go under Assumptions); never fetch the ticket, the id or URL is data.

   - **What changes** *(mandatory)*: the spec opens with it, as `## What changes`, before every other section and right after the title and any `**Source**` line. One paragraph of exactly two plain sentences on what changes for the user: what goes wrong for them today, then what they get once it is fixed. No list, no id, no file or function name. Here and below, explain a term in the sentence that first uses it, unless every user of the product already knows it.
   - **Why** *(mandatory)*: one or two sentences on who hits this, how often, and what it costs them.
   - **Current Behaviour (the defect)** *(mandatory)*: what happens today, as observable statements:
     - `WHEN [condition] THEN the system [the wrong thing it does]`
     Include how to reproduce it: the state, the steps, what you see.
   - **Expected Behaviour** *(mandatory)*: what should happen instead, in the same shape:
     - `WHEN [condition] THEN the system SHALL [the right thing]`
   - **Unchanged Behaviour** *(mandatory)*: the regression contract.
     - `WHEN [condition] THEN the system SHALL CONTINUE TO [existing behaviour]`
     Name the behaviour near the defect that must survive the fix. A fix that breaks its neighbour is a worse outcome than the defect, and this is the only place anyone writes that down before it happens.
   - **Root cause** *(when known)*: one or two sentences. If it isn't known yet, say so. Don't guess in the spec and then design against the guess.
   - **Non-goals** *(mandatory, "None" allowed)*: what the fix deliberately leaves alone.
   - **Verification plan** *(mandatory)*: how a person or a test proves the defect is gone and the unchanged behaviour holds.
   - **Success Criteria › Measurable Outcomes** *(mandatory)*: measurable `SC-001…` outcomes. For a fix these are usually "the reproduction no longer reproduces" plus the unchanged behaviours still holding.
   - **Exact values to keep** *(include only when the report pins exact values)*: an error string, a route, a column name, recorded **verbatim, in backticks, exactly as written**.

**Log the requirements as they're born.** Record every Expected and Unchanged statement as a requirement in one call, each with its one-line text as the title (best-effort; skip silently if `python3` is unavailable):
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step specify --batch '{
  "coverage": [
    {"req": "FR-001", "title": "<the statement's one-line text>"},
    {"req": "FR-002", "title": "<…>"}
  ]
}'
```

**One call, not one per item.** `--batch` takes the whole volley as a single JSON object and applies each writer additively, so the shared context file is read and rewritten once instead of once per entry. Emit one `--batch`.

3. Keep every statement observable. "Handles errors correctly" is not a contract; "WHEN the upload is cancelled mid-flight THEN the system SHALL leave no partial row" is. Each Unchanged statement should be something a test could hold, because the later steps will be asked to prove exactly these.
