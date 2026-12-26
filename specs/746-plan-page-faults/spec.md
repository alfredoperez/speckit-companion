# Feature Specification: Plan page faults

**Source**: #1233

## User Scenarios & Testing

### User Story 1 - Trust the plan's counts and marks (Priority: P1)

A reader sees how many files are new or changed, however the plan marked them.

**Why this priority**: A wrong count misleads a review.

**Independent Test**: Draw a plan whose folder is marked new.

**Acceptance Scenarios**:

1. **Given** a folder marked new with three files, **When** the plan is drawn, **Then** the count says three new.
2. **Given** a file marked "(new)", "[NEW]" or "← new", **When** the plan is drawn, **Then** it counts as new.
3. **Given** a sketch of code, **When** it is drawn, **Then** its label is neutral and in lower case.

### User Story 2 - Read a call path (Priority: P1)

A reader sees every name and path in full.

**Why this priority**: The end of a path is the file name.

**Independent Test**: Draw a plan with long paths, wide and narrow.

**Acceptance Scenarios**:

1. **Given** a path longer than its room, **When** it is drawn, **Then** it wraps and nothing is cut.

### Edge Cases

- **EC-1**: A file in a new folder marked as changed counts as changed.
- **EC-2**: A note that says "created by" is a note, not a mark.

## Requirements

### Functional Requirements

- **FR-001**: File counts MUST include every file marked new or changed, on its own line or through its folder.
- **FR-002**: A call's name and path MUST show in full.
- **FR-003**: Nothing the plan wrote in lower case MUST print in capitals.
- **FR-004**: Green MUST NOT mark a sketch or a proposed state.
- **FR-005**: The plan's and the spec's titles MUST share one size and one left edge, with no empty strip above.
- **FR-006**: Cards, tables and text MUST end on one right edge.
- **FR-007**: A screen drawn inside States MUST show no note marker, since its notes are elsewhere.

## Success Criteria

- **SC-001**: One test per fault in the ticket's first table fails before the change.

## Non-goals

- The gate card, which waits for its drawing.

## Change-level rules

- None.

## Verification plan

- Draw two real plans wide and at 420px and compare the right edges.

## Assumptions

- The green and amber of added and changed lines stay: they are the colours of a diff, not of a status.

## Approach

- Read marks in one place in the tree parser and let a folder's mark cover its files.
- Fix the rest in the card styles.
