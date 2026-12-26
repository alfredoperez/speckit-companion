# Feature Specification: Record Clarify, Analyze and Checklist

**Source**: #1163

## User Scenarios & Testing

### User Story 1 - Every run is in the history (Priority: P1)

Someone types Clarify twice. The spec's history holds both runs with their start and finish.

**Why this priority**: a typed Clarify, Analyze or Checklist left no trace.

**Independent Test**: run Checklist in a terminal and open the Run log.

**Acceptance Scenarios**:

1. **Given** the extension is installed, **When** Clarify, Analyze or Checklist runs, **Then** its start and finish are in the history.
2. **Given** the same step ran before, **When** it runs again, **Then** the second run is recorded beside the first.

### User Story 2 - The spec stays where it was (Priority: P2)

Running one of the three changes nothing else.

**Why this priority**: a button press moved a planned spec back to specifying.

**Independent Test**: run Clarify on a planned spec and read its status.

**Acceptance Scenarios**:

1. **Given** a spec at any status, **When** one of the three runs, **Then** status and current step stay.
2. **Given** implement is running, **When** a checklist runs in the middle, **Then** implement keeps its own time.

### Edge Cases

- A run nobody finished ends where the next pipeline step starts, with no duration.
- A button, a hook and the assistant can report the same run and it is recorded once.

## Requirements

- **FR-001**: Clarify, Analyze and Checklist MUST be recorded with start and finish, typed or from a button.
- **FR-002**: They MUST show in the Run log with their times.
- **FR-003**: They MUST NOT change the spec's status or current step.
- **FR-004**: A command that starts with $speckit- MUST be recorded like one that starts with /speckit.
- **FR-005**: A run in the middle of a pipeline step MUST NOT change that step's time.

## Success Criteria

- **SC-001**: Two typed Clarify runs give two rows in the Run log.

## Non-goals

None.

## Change-level rules

- The pipeline's own steps are still recorded once.

## Verification plan

Type Checklist on a spec and open Run log in the Overview.

## Assumptions

None.

## Approach

- Three steps are named as running beside the pipeline, and the writers record their runs apart from the pipeline's rules
- Spec Kit's before and after hooks for the three call the writer
