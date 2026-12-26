# Feature Specification: A spec that needs a person's check waits for it

**Source**: #1161

## User Scenarios & Testing

### User Story 1 - The spec waits for the person (Priority: P1)

A project turned on the check by hand. Auto finishes the code and the spec stays open until someone looked.

**Why this priority**: a spec could complete with nobody looking.

**Independent Test**: finish a run with an open step in `verify.md` and read the status.

**Acceptance Scenarios**:

1. **Given** a step nobody marked, **When** converge finishes in Auto or in a workflow run, **Then** the spec stays at Implemented and says it waits.
2. **Given** every step passed or skipped, **When** converge finishes, **Then** the spec completes.

### User Story 2 - A failed step leads somewhere (Priority: P2)

Someone marks a step Fail and sends it to the assistant with what they saw.

**Why this priority**: Fail only wrote a line in a file.

**Independent Test**: mark a step Fail and press Fix failed steps.

**Acceptance Scenarios**:

1. **Given** a failed step, **When** the person presses Fix failed steps, **Then** the assistant gets the step and the note.
2. **Given** a passed step, **When** the person presses Pass, **Then** the record has it as a check, not as a concern.

### Edge Cases

- A step marked Pass and later Fail is no longer a check.
- A person can still press Mark complete at any time.

## Requirements

- **FR-001**: Converge MUST NOT complete a spec while a step of `verify.md` is open or failed.
- **FR-002**: The run MUST say that the spec waits for a check.
- **FR-003**: A step marked Pass MUST be recorded as a check.
- **FR-004**: A failed step MUST offer Fix failed steps, which sends the failed steps.
- **FR-005**: The docs MUST say Pass and Fail appear in `verify.md`, not in the plan.

## Success Criteria

- **SC-001**: No run completes a spec with an open hand check.

## Non-goals

- Marking steps on the Copilot board

## Change-level rules

None.

## Verification plan

Run Auto in a project with the Brownfield template, read the status, then mark the steps.

## Assumptions

None.

## Approach

- The one script that completes a spec after converge reads `verify.md` first
- The viewer records a pass, and a button sends the failed steps
