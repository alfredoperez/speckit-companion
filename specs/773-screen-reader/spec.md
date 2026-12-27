# The spec pages work with a screen reader

**Source**: #1290

## User Scenarios & Testing

### User Story 1 - Read a spec without a mouse or colour (Priority: P2)

A person using a screen reader, a keyboard or a touch screen can tell the controls of a spec page apart and hit them.

**Why this priority**: an accessibility scan found critical results on pages everyone reads.

**Independent Test**: scan every spec page story with axe.

**Acceptance Scenarios**:

1. **Given** a phase, **When** a screen reader reaches it, **Then** the fold and the comment button are two controls side by side.
2. **Given** a field table, **When** a screen reader reads it, **Then** each head is a column header.
3. **Given** a link inside a sentence, **When** it draws, **Then** an underline marks it.
4. **Given** ids or files in a stack, **When** they draw, **Then** each has room for a 24 pixel press.

### Edge Cases

- A press on the comment button never folds its phase.

## Requirements

- **FR-001**: A fold header MUST hold no other control.
- **FR-002**: Field tables MUST have column headers and cells.
- **FR-003**: Links in a sentence MUST have a mark besides colour.
- **FR-004**: Chips MUST have a 24 pixel target or the space for one.

## Success Criteria

- **SC-001**: A scan of the spec page stories has none of the five results left.

## Approach

The comment button moves out of the summary, inside the fold. The rest is roles and styles.
