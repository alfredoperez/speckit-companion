# Feature Specification: Spec page faults

**Source**: #1232

## User Scenarios & Testing

### User Story 1 - Trust what a row says (Priority: P1)

A reader sees "Covered" only on a requirement whose tasks are done.

**Why this priority**: A green word on open work is wrong, not ugly.

**Independent Test**: Draw a spec with one done and one open task.

**Acceptance Scenarios**:

1. **Given** a requirement named by an open task, **When** the spec is drawn, **Then** it says "Planned" with the count done.
2. **Given** a requirement whose tasks are all done, **When** the spec is drawn, **Then** it says "Covered".

### User Story 2 - Read the rows (Priority: P2)

Nothing overlaps, wraps early or hides for no reason.

**Why this priority**: The page is read more than it is acted on.

**Independent Test**: Draw a real spec wide and at 420px.

**Acceptance Scenarios**:

1. **Given** an edge case covered by a scenario, **When** it is drawn, **Then** its label takes the width it needs.
2. **Given** a requirement with no status, **When** it is drawn, **Then** its text takes the full width.
3. **Given** a story with three scenarios, **When** it is drawn, **Then** all three show.

### Edge Cases

- A clarification session with one answered question starts open.

## Requirements

### Functional Requirements

- **FR-001**: A requirement MUST say "Covered" only when every task that names it is done.
- **FR-002**: A status label MUST NOT cover the text beside it at any width.
- **FR-003**: A row with no status MUST use the full width.
- **FR-004**: A fold MUST NOT hide a single item.
- **FR-005**: Scenario labels MUST be as large as the text beside them.

## Success Criteria

- **SC-001**: One test per fault fails before the change.

## Non-goals

- Reference chips and the story index, which have their own tickets.

## Change-level rules

- None.

## Verification plan

- Draw two real specs and one made for the statuses, wide and narrow.

## Assumptions

- "Planned" is the word for a requirement with tasks that are not all done.

## Approach

- Give the status lane the width of its words and leave it out when it is empty.
- Decide "Covered" from the done tasks, in the requirement row.
