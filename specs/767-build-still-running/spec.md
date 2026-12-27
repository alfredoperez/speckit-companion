# A build does not read as done while its checks still run

**Source**: #1288

## User Scenarios & Testing

### User Story 1 - Know that the build is not finished yet (Priority: P1)

A person watches a build. The last task gets its tick, and the page says that the checks and the review still run. It offers **Mark complete** as the main button only once they end.

**Why this priority**: a person who trusts the button closes the spec before the review finds something.

**Independent Test**: close the last task of a build with the recorder and open the spec on each surface.

**Acceptance Scenarios**:

1. **Given** a build whose last task just closed, **When** the page opens, **Then** it says "All tasks done. Checks and review still running" and **Mark complete** is not the main button.
2. **Given** the assistant closes the step, **When** the page refreshes, **Then** it reads as before: Implemented, with **Mark complete** as the main button.
3. **Given** a build that stopped after its last task, **When** a person marks it complete by hand, **Then** the spec completes, and after an hour the page stops saying that anything runs.

### Edge Cases

- A project without the Companion recorder has no open run to read, so nothing changes there.
- A spec recorded before this change already has the run's end, so it reads as before.

## Requirements

- **FR-001**: The recorder MUST NOT end the implement run when the last task closes; only the step's own close ends it.
- **FR-002**: VS Code, the Copilot board and the mod MUST say that the checks and the review still run, from one shared rule.
- **FR-003**: **Mark complete** MUST stay available while they run, and MUST NOT be the main button.
- **FR-004**: A run left open for an hour MUST NOT read as running.
- **FR-005**: Completing a spec whose run was left open MUST end that run at its last task.

## Success Criteria

- **SC-001**: No surface offers **Mark complete** as the main action between the last task and the step's close.

## Non-goals

- Showing which check or reviewer runs now

## Change-level rules

- The status stays `implemented` from the last task on, so everything that reads it keeps working.

## Verification plan

- Close a task list with the recorder, read the record, and render it on the three surfaces.

## Assumptions

- An hour is long enough for the checks and the review; a side step uses the same limit.

## Approach

- The recorder leaves the run open, a rule in the viewer core reads "status implemented, last step entry is implement's start, active within the hour", and each surface shows it.
