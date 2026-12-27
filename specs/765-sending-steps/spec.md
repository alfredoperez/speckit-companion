# A step runs only when its assistant took it

**Source**: #1283

## User Scenarios & Testing

### User Story 1 - Trust that a running step runs (Priority: P1)

A person sends a step, or a new bug or idea, and the page says it runs only when the assistant took it.

**Why this priority**: a step that looks busy blocks the spec, and a closed screen loses what was typed.

**Independent Test**: send a step to a chat that does not open.

**Acceptance Scenarios**:

1. **Given** a chat that does not open, **When** a step is sent, **Then** the step goes back to where it was.
2. **Given** the same chat, **When** a new bug is sent, **Then** its screen stays open with the text.
3. **Given** a command that is not installed where it would run, **When** its step is sent, **Then** nothing is sent, a message says so, and the step goes back.
4. **Given** a terminal that waits for an answer, **When** its command runs, **Then** the message goes away.

### User Story 2 - Reach the spec that was clicked (Priority: P1)

Each command works on its own spec and is recorded there.

**Why this priority**: a command on another spec changes the wrong files.

**Independent Test**: send steps from two specs with one assistant.

**Acceptance Scenarios**:

1. **Given** a Wibey session on one spec, **When** another spec sends a step, **Then** it gets a session of its own.
2. **Given** a spec inside a change, **When** Clarify runs, **Then** the spec's record has it and the change folder has no record.
3. **Given** a folder pattern with `**`, `{a,b}` or backslashes, **When** a spec file opens, **Then** it is known as part of its spec.

### Edge Cases

- A command about no spec, such as Constitution, never goes into a spec's Wibey session.
- A Wibey terminal restored after a reload no longer says its spec, so a spec's step opens a new one.

## Requirements

- **FR-001**: A step MUST read as running only after its assistant took the command.
- **FR-002**: A Wibey session MUST serve one spec.
- **FR-003**: Companion MUST be looked for in the project the command runs in.
- **FR-004**: A folder pattern MUST name the same folders wherever it is read.
- **FR-005**: A step MUST be recorded on the spec it was sent for.
- **FR-006**: The waiting message MUST close when the command runs.

## Success Criteria

- **SC-001**: No step stays running after a send that failed.

## Non-goals

- Reading whether a person pressed Enter in a chat that was only filled in

## Change-level rules

- None

## Verification plan

- One failing test first for each requirement.

## Assumptions

- A chat that opened with the command filled in took it, since no assistant says more.

## Approach

- The chat assistants throw when nothing opened, as the terminal ones do, so every sender's own failure path applies.
- One reader turns a folder pattern into a match, in place of three.
