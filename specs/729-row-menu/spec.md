# Bug and idea rows have a menu

**Source**: #1168

## User Scenarios & Testing

### User Story 1 - Act on a bug or idea from its row (Priority: P1)

A person copies the path of a bug or idea, reveals its folder, or deletes it.

**Why this priority**: those rows have no menu, so this takes the file explorer.

**Independent Test**: right-click a bug.

**Acceptance Scenarios**:

1. **Given** a bug row, **When** Copy Path is pressed, **Then** the path from the project root is copied.
2. **Given** a bug row, **When** Reveal is pressed, **Then** its folder is shown.
3. **Given** a bug row, **When** Delete is pressed, **Then** it asks first, and names the folder.
4. **Given** the question, **When** it is cancelled, **Then** nothing is deleted.

### Edge Cases

- A folder that cannot be deleted says why.

## Requirements

### Functional Requirements

- **FR-001**: Bug and idea rows MUST offer Copy Path
- **FR-002**: Bug and idea rows MUST offer Reveal
- **FR-003**: Delete MUST ask before it removes anything

## Success Criteria

- **SC-001**: No folder is deleted without a yes.

## Non-goals

- Deleting several rows at once

## Change-level rules

- The menu order is the one Specs has

## Verification plan

- Right-click a bug and press Delete, then cancel

## Assumptions

- One row at a time is enough

## Approach

- Give the row its folder, and reuse the reveal commands
