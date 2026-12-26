# Values stand in columns: ran, returned, expected

**Source**: #1220

## User Scenarios & Testing

### User Story 1 - Compare the wrong value with the right one (Priority: P1)

A person opens a bug's Assessment and reads what ran, what came back and what was expected on one line.

**Why this priority**: the two values that prove the bug sat at the end of a long command.

**Independent Test**: open the Assessment of a bug whose steps say "returns `3` instead of `13`".

**Acceptance Scenarios**:

1. **Given** a step that states both values, **When** the Assessment opens, **Then** it is a row: Ran, Returned, Expected.
2. **Given** a returned value that differs from the expected one, **When** the row draws, **Then** the returned value has an amber dot.
3. **Given** a Fix with a local verification, **When** it opens, **Then** each line is a row with what ran and what it gave.

### Edge Cases

- A step that states no value, or only one, stays in the numbered list with its own number.
- A step that is only a command joins the values stated by the step after it.
- A sentence that goes on after the values stays as written.
- A Fix's follow-ups gain no id and no status.

## Requirements

- **FR-001**: A step that states a returned and an expected value MUST be a row with three columns.
- **FR-002**: A returned value that differs MUST be marked.
- **FR-003**: Any other step MUST stay as written, with its number.
- **FR-004**: Nothing on the Assessment MUST scroll sideways.
- **FR-005**: A report MUST NOT show an id or a status its file does not hold.

## Success Criteria

- **SC-001**: Both values of every row are in view at 420px.

## Non-goals

- The proposed fix and its alternatives.

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- Tests that render the sample documents, and pictures at both widths.

## Assumptions

- "returns A instead of B" and "Observed: A. Expected: B." are the ways a step states its values.

## Approach

The steps of an Assessment and the lines of a Fix's verification are read one by one. What cannot be read stays as written.
