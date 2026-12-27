# The Copilot board stops offering converge again, and fits when narrowed

**Source**: #1275

## User Scenarios & Testing

### User Story 1 - See that a spec is done (Priority: P1)

A person in a plain Spec Kit project presses Run converge. It finds nothing. The board says the spec is done.

**Why this priority**: the board kept asking for a check that had already passed.

**Independent Test**: run converge from the board on a finished build and let the turn end.

**Acceptance Scenarios**:

1. **Given** a finished build, **When** converge is sent, **Then** the board shows converge as running.
2. **Given** converge ran and added no task, **When** its turn ends, **Then** the spec is Completed and no step is offered.
3. **Given** converge added tasks, **When** its turn ends, **Then** the board offers implement.
4. **Given** the tasks converge added are all ticked, **When** the board reads the folder, **Then** the spec is Completed.

### User Story 2 - Read the board in a narrow pane (Priority: P1)

A person narrows an open board and every line still fits.

**Why this priority**: the end of a long path was cut off.

**Independent Test**: open a spec at 1280px, narrow the page to 360px, and look for sideways scroll.

**Acceptance Scenarios**:

1. **Given** an Overview with a long path or an unbroken line, **When** the page is narrowed, **Then** it wraps.
2. **Given** a 360px pane, **When** the header draws, **Then** no button covers the title.

### Edge Cases

- A turn that was cancelled, failed or stopped at a question does not complete the spec.
- A project with Companion's recorder keeps its own record; the board writes nothing for converge there.

## Requirements

- **FR-001**: The board MUST record a converge it sent as finished, and the spec as completed, when its turn reported "Converged" with every task still ticked and `tasks.md` unchanged.
- **FR-002**: The board MUST NOT complete a spec when the turn ended without that report.
- **FR-003**: A stock spec whose Convergence tasks are all ticked MUST show as completed.
- **FR-004**: The Overview MUST have no sideways scroll at 360px.

## Success Criteria

- **SC-001**: No step is offered after a clean converge.
- **SC-002**: Every tab of six sample specs fits at 900, 760, 480 and 360px after narrowing an open page.

## Non-goals

- Resizing the panel's page inside the Copilot app, which only the app can do

## Change-level rules

- The board writes the run record only where Companion's recorder is not installed.

## Verification plan

- Server tests for both outcomes, and a page test that narrows an open board.

## Assumptions

- Stock converge writes nothing when it finds nothing, so the line it must report in the chat is the only proof.

## Approach

- `server.mjs` follows a converge it sent like any other step, and `run-record.mjs` writes its start, finish and `completed`.
- `spec-rules.mjs` reads a ticked Convergence phase as converge done.
- `extension.mjs` passes on what the agent said.
- The Overview wraps long words, and the board's header hides its text label for the live dot when narrow.
