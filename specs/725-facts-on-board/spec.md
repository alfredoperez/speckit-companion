# The Copilot board shows what converge found and what is out of date

**Source**: #1167

## User Scenarios & Testing

### User Story 1 - See converge and out-of-date checks on the board (Priority: P1)

A person following a spec on the board sees what converge found and what changed since.

**Why this priority**: these facts show only in VS Code.

**Independent Test**: open a spec whose converge added a task on the board.

**Acceptance Scenarios**:

1. **Given** a spec whose converge added a task, **When** it is opened on the board, **Then** the Overview names the gap and the task.
2. **Given** code changed after a check ran, **When** the spec is opened, **Then** the check reads out of date.
3. **Given** a plan edited after its review, **When** the spec is opened, **Then** a line says the plan changed since the review.

### Edge Cases

- A spec with no run record, or a project without git, shows none of these and no error.

## Requirements

### Functional Requirements

- **FR-001**: The board MUST show the converge result
- **FR-002**: The board MUST show which checks are out of date
- **FR-003**: The board MUST say that a document changed since its review

## Success Criteria

- **SC-001**: The board and VS Code name the same gaps for one spec.

## Non-goals

- The Claude Code mod, which is the next slice

## Change-level rules

- The board uses the viewer package's reading of these facts, never its own

## Verification plan

- Open a spec whose converge added a task on the board

## Assumptions

- Facts are read again each time the spec is opened or its folder changes

## Approach

- Bundle `factsOf` from the viewer package for the board's server
- Read the facts when a spec's page is asked for, and pass them to the Overview
