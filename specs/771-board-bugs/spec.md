# The board lists bugs and ideas

**Source**: #1278

## User Scenarios & Testing

### User Story 1 - Read a bug or an idea on the board (Priority: P1)

A person who works in the Copilot app sees the project's bugs and ideas beside its specs, opens one, and runs its next step.

**Why this priority**: today they can be read only in VS Code.

**Independent Test**: open the board on a project with bugs and ideas, and press the button of one.

**Acceptance Scenarios**:

1. **Given** a project with a bug or an idea, **When** the board opens, **Then** a switch above the filter offers Specs, Bugs and Ideas with their counts.
2. **Given** a bug, **When** a person opens it, **Then** it shows its story, and an idea shows its decision.
3. **Given** the next step's button, **When** it is pressed, **Then** the chat gets the command VS Code sends.

### Edge Cases

- A project with neither looks as it does today.
- With the bug or assess extension turned off, the page offers no step and says how to turn it on.
- A step that is no longer the next one is refused.

## Requirements

- **FR-001**: The board MUST list bugs and ideas with their state, read by the code VS Code uses.
- **FR-002**: A bug MUST open on its story and an idea on its decision, followed by the reports written so far.
- **FR-003**: Their buttons MUST send the same commands as in VS Code.
- **FR-004**: A project without them MUST show no switch.

## Success Criteria

- **SC-001**: Every bug and idea of the sample project opens on the board with the same state as in VS Code.

## Non-goals

- Answering a report's open question from the board
- Approving a paused bug workflow from the board

## Change-level rules

- The step that turns an idea into a spec fills in New spec, since that is where the board starts one.

## Verification plan

- The server's tests on the sample project, and the board in Chrome, wide, narrow and dark.

## Assumptions

- Ideas come from the folder the workspace setting names, else from Spec Kit's own.

## Approach

- Draw option A: a kind switch above the filter. One reader module on the board, two routes, and the package's own pages rendered to text.
