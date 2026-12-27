# A workflow run that waits or fails shows where a person looks

**Source**: #1270

## User Scenarios & Testing

### User Story 1 - Answer a run in another worktree (Priority: P1)

A person opens a spec from another worktree whose run waits for a review, and answers it there.

**Why this priority**: the run stands still, and the page says nothing.

**Independent Test**: open such a spec and press Approve.

**Acceptance Scenarios**:

1. **Given** a run waits in another worktree, **When** its spec opens, **Then** the footer has the review's own answers.
2. **Given** another window answered first, **When** a button is pressed, **Then** a message says so and nothing is sent.
3. **Given** the run waits at the same review again, **When** an older button is pressed, **Then** nothing is sent.

### User Story 2 - Hear about a run that failed early (Priority: P2)

A run stops before it writes a spec, and one message offers Resume.

**Why this priority**: today the failure shows only in the run's terminal.

**Independent Test**: let a run fail at its first step.

**Acceptance Scenarios**:

1. **Given** a run failed with no spec document, **When** its files say so, **Then** one message names the step it failed at and offers Resume.
2. **Given** a run with a spec, or a bug run, **When** it fails, **Then** no message shows, because its page does.

### Edge Cases

- The run asks in a terminal of another window: the footer says to answer it there.
- The run moves on while the terminal opens: nothing is sent.

## Requirements

- **FR-001**: A spec in another worktree MUST show and answer the run in that worktree.
- **FR-002**: A button MUST read the run again and send nothing when the run is not where the button was drawn.
- **FR-003**: A run that failed before it wrote a spec MUST show one message with Resume.

## Success Criteria

- **SC-001**: Once a run's files say it moved on, no window sends it another answer for the old stop.

## Non-goals

- Editing a spec from another worktree
- A list of all runs

## Change-level rules

- The answer is sent the same way as for a spec in the open project.

## Verification plan

- Tests for each requirement, and a picture of a worktree spec whose run waits.

## Assumptions

- Only a failure seen while the window is open is told, so old runs stay quiet at start.

## Approach

- `answerRun` compares the run, its step and when it stopped there with what the button carried.
- The worktree watchers follow `state.json` too.
- `readFailedRun` finds a failed run with no spec document.
