# The Overview shows its concerns, and a solved one can be closed

**Source**: #1262

## User Scenarios & Testing

### User Story 1 - Read what is still in doubt (Priority: P1)

A person opens a run's Overview and reads the open concerns right after the checks, without opening the run log.

**Why this priority**: "10 concerns" was plain text, and the list sat in a closed fold at the bottom.

**Independent Test**: open a run with two open concerns and one solved.

**Acceptance Scenarios**:

1. **Given** open concerns, **When** the Overview opens, **Then** a Concerns section after Checks lists them, each with its task or step.
2. **Given** the header says "2 concerns", **When** a person presses it on any page, **Then** the Overview opens at that section.
3. **Given** a solved concern, **When** the section draws, **Then** it sits in a fold with how it was solved, and no count adds it.
4. **Given** no concerns, **When** the Overview opens, **Then** there is no section and no count.

### User Story 2 - Close a concern (Priority: P2)

A later step that solves a concern records how, so the next reader stops worrying about it.

**Acceptance Scenarios**:

1. **Given** a recorded concern, **When** the run closes it with a reason, **Then** the record keeps the concern, the reason, who and when.
2. **Given** a closed concern that comes back, **When** a run records it again, **Then** it is open again.
3. **Given** a note that matches no open concern, **When** a run tries to close it, **Then** the command says so and changes nothing.

### Edge Cases

- A concern an older record keeps as plain text can be closed too.
- A closed concern found by the diff scan stays closed while the scan still finds the same line.
- Every concern is solved: the section shows the fold, the header has no count.

## Requirements

- **FR-001**: The Overview MUST list open concerns after Checks, with solved ones folded.
- **FR-002**: The header count MUST hold open concerns only and lead to the section.
- **FR-003**: A run MUST be able to close a concern with how it was solved.
- **FR-004**: A concern recorded again after it was closed MUST be open.
- **FR-005**: Records written before this MUST read as they did.

## Success Criteria

- **SC-001**: No solved concern is counted anywhere on the page.

## Non-goals

- The Copilot board and the Claude Code mod: their own tickets.
- A button that closes a concern by hand.

## Change-level rules

- The record only gains a field; nothing stored changes shape.

## Verification plan

- Tests on the writer and the section, and pictures from the stories.

## Assumptions

- Five open concerns show, then a fold holds the rest, the way decisions and requirements do.

## Approach

`--resolve-concern` in the recorder writes `resolved` on the concern. The reader passes it through, one helper splits open from solved, and the section replaces the card in the run log.
