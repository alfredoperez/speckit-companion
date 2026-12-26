# The closing call is the loudest sentence

**Source**: #1223

## User Scenarios & Testing

### User Story 1 - Know what to do at once (Priority: P1)

A person reaches the end of a Test and reads "Do not close the bug." before anything else in that section.

**Why this priority**: the one sentence that matters looked like every other paragraph.

**Independent Test**: open a failed Test and scroll to its recommendation.

**Acceptance Scenarios**:

1. **Given** a report with a recommendation, **When** it opens, **Then** its first sentence is larger and darker than the text under it.
2. **Given** an idea's Decision, **When** it opens, **Then** the verdict and the first sentence of its rationale lead the page in the document's own words.

### Edge Cases

- One sentence only: it is the call, and there is no reason line.
- A full stop inside code, a file name or an open question ends no sentence.
- A section that opens with a list stays as written.

## Requirements

- **FR-001**: The first sentence of a closing section MUST be set larger and darker than its reason.
- **FR-002**: The reason MUST follow in body text, with no box.
- **FR-003**: The words MUST be the document's own.

## Success Criteria

- **SC-001**: The call reads first on Test, Concept and Decision at both widths.

## Non-goals

- The Bug story's own call

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- Tests that render the sample documents, and pictures at both widths.

## Assumptions

- "Recommendation", "Recommended option" and "Verdict & Rationale" are the closing sections.

## Approach

One function splits a closing section at its first sentence. The report pages and the Decision page share it.
