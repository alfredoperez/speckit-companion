# Draw every kind of workflow step, slice 2: branches and loops

**Source**: #1173

## User Scenarios & Testing

### User Story 1 - See the steps a branch or a loop holds (Priority: P1)

A person reads a branch on the board and sees each way through it, with the steps and their hooks.

**Why this priority**: the steps inside a branch are hidden today, and their hooks with them.

**Independent Test**: draw a workflow with an `if`, a `switch` and a loop.

**Acceptance Scenarios**:

1. **Given** a branch, **When** the board draws it, **Then** each way shows its steps under its own words.
2. **Given** a command inside a loop, **When** it has hooks, **Then** they show and can be switched there.

### Edge Cases

- A step inside a branch is not drawn a second time under "Steps you run yourself".
- Nesting deeper than eight levels is not drawn.

## Requirements

- **FR-001**: The steps of `if`, `switch`, `while`, `do-while` and `fan-out` MUST show inside their step.
- **FR-002**: Hooks MUST show, switch and be added on a held step as on any other.

## Success Criteria

- **SC-001**: Every step in the file is on the board.

## Approach

A row can hold ways through, each with rows of its own. The lane's card becomes a part that draws itself again for what it holds.
