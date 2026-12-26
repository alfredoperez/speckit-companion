# Checks and findings are rows, the failed one first

**Source**: #1221

## User Scenarios & Testing

### User Story 1 - See what failed without a sideways scroll (Priority: P1)

A person opens a bug's Test and the failed check is the first row, with its result, its name and why.

**Why this priority**: a long command pushed the result out of view.

**Independent Test**: open a failed Test at 1180px and at 420px.

**Acceptance Scenarios**:

1. **Given** a table of checks, **When** the Test opens, **Then** each check is a row: result, name, note, and a folded command.
2. **Given** a failed check, **When** the Test opens, **Then** it is the first row, then passed, then skipped and not run.
3. **Given** a research finding, **When** it draws, **Then** its source and confidence are marks under its text.

### Edge Cases

- A result that is not on the list shows as written, with no mark, after the passed ones.
- A column the viewer does not know joins the note.
- A table with no result column stays a table.
- A finding whose source is an assumption has a hollow dot and the word Assumption.

## Requirements

- **FR-001**: Each check MUST show its result first, then its name and note, and hide its command until "Command" is pressed.
- **FR-002**: Failed checks MUST come first.
- **FR-003**: Nothing on the Test page MUST scroll sideways.
- **FR-004**: An assumption MUST look different from a sourced finding.
- **FR-005**: No cell or finding MUST lose a word.

## Success Criteria

- **SC-001**: The result of every check is in view at 420px.

## Non-goals

- The Bug story's checks and the Decision's scorecard.

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- Tests that render the sample documents, and pictures at both widths.

## Assumptions

- The heading keeps the document's words; its count comes with the shared section heading.

## Approach

One function draws a report section by section before the renderer sees it. A section it cannot read stays as written.
