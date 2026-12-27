# The Plan page opens on what matters, not on a passed gate

**Source**: #1264

## User Scenarios & Testing

### User Story 1 - Read the plan first (Priority: P1)

A person opens a plan and reads its summary; the passed constitution check is one line.

**Why this priority**: good news filled the first screen while the summary was cut.

**Independent Test**: open a plan whose check passed, one with a failed principle and one with no check.

**Acceptance Scenarios**:

1. **Given** a check that passed, **When** the plan opens, **Then** one line says "Constitution check 5 · All 5 pass", and a press shows the principles.
2. **Given** a failed or justified principle, **When** the plan opens, **Then** the check is open with that row first and its reason.
3. **Given** a four-sentence summary, **When** the plan opens, **Then** it reads in full.
4. **Given** a plan with no constitution check, **When** it opens, **Then** no such line shows.

### User Story 2 - Nothing is cut in silence (Priority: P2)

**Acceptance Scenarios**:

1. **Given** a narrow pane, **When** the file tree draws, **Then** each file keeps its note.
2. **Given** a code line longer than its card, **When** it draws, **Then** the edge shows there is more.
3. **Given** call paths, states or screens, **When** the headings draw, **Then** each has its count, as the other headings do.

### Edge Cases

- A check still pending stays open.
- Text under the check that is no row stays with it, inside the fold.
- A block that cannot be read is not counted.

## Requirements

- **FR-001**: A passed check MUST be one line that opens on a press; any other result MUST be open, with the rows that need a look first.
- **FR-002**: A summary of a few sentences MUST read without a press.
- **FR-003**: File notes MUST show at every width.
- **FR-004**: The headings of call paths, states and screens MUST carry a count.
- **FR-005**: A cut code line MUST show there is more.

## Success Criteria

- **SC-001**: With a passed check, the plan's summary and the next section fit the first screen.

## Approach

The check becomes a fold in the section markup the plan already has. The headings of the three block sections go through the shared section heading. Notes wrap under their file in a narrow pane, and a shade at the edge of a code block shows only while there is more to scroll to.
