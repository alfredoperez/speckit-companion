# One look for the reading pages

**Source**: #1268

## User Scenarios & Testing

### User Story 1 - Read colour and marks once (Priority: P3)

A person learns what a colour and a mark mean on one page, and they mean the same on the next.

**Why this priority**: nothing here is wrong, and it makes every page slower to read.

**Independent Test**: open a spec while its tasks run, wide and narrow, and tab through it.

**Acceptance Scenarios**:

1. **Given** a run, **When** the badge, the rail, the steps and the tasks draw, **Then** running has one colour.
2. **Given** a label that says no state, **When** it draws, **Then** it is neutral.
3. **Given** any fold, **When** it draws, **Then** it wears one chevron that turns as it opens.
4. **Given** a document, **When** a person tabs into it, **Then** the outline comes before the text.
5. **Given** a strip of tabs that does not fit, **When** it draws, **Then** the end that holds more fades.

### Edge Cases

- A phase or wave draws its chevron inside its own row, and gets no second one.
- A strip that fits fades nowhere.

## Requirements

- **FR-001**: Running MUST have one colour in every theme.
- **FR-002**: Labels that say no state MUST be neutral.
- **FR-003**: Every fold MUST wear the same mark.
- **FR-004**: The outline MUST come before the document in the tab order.
- **FR-005**: A cut tab strip MUST show which end holds more.

## Success Criteria

- **SC-001**: One rule draws the mark of every fold.

## Approach

The running colour is the info role, which every theme sets. One rule for `summary` replaces the marks of each part. The outline moves in the page, and the grid keeps it in its place.
