# Feature Specification: Tasks page faults

**Source**: #1234

## User Scenarios & Testing

### User Story 1 - Use the same controls everywhere (Priority: P1)

A reader on the Copilot board, in the viewer element or in VS Code filters tasks, opens a file and follows an id.

**Why this priority**: A control that does nothing looks broken.

**Independent Test**: Press each control in the element and on the board.

**Acceptance Scenarios**:

1. **Given** the viewer element, **When** a story is picked, **Then** only its tasks show.
2. **Given** the element, **When** a file name is pressed, **Then** the host gets `openFile`.
3. **Given** the board, **When** a requirement id on Tasks is pressed, **Then** the spec opens on that row.

### User Story 2 - Keep my place while a run works (Priority: P1)

A fold a reader opened stays open when the file changes.

**Why this priority**: A run ticks a task every few minutes, and each tick closed the phase being read.

**Independent Test**: Open a finished phase, change the file, look again.

**Acceptance Scenarios**:

1. **Given** a phase the reader opened, **When** the file changes, **Then** it stays open.
2. **Given** a phase nobody touched, **When** its last task is done, **Then** it closes as before.

### Edge Cases

- A phase added above does not move a fold to another phase.
- Another spec starts with its own folds.
- A press on the comment button in a heading is not a fold.

## Requirements

### Functional Requirements

- **FR-001**: The story filter, "Hide done", file names and id chips MUST work in VS Code and the element. The board MUST do the same, except that a file name there is plain text.
- **FR-002**: A wave's note MUST print as the file wrote it.
- **FR-003**: A fold a reader opened or closed MUST keep its state when the document is drawn again.
- **FR-004**: The story filter MUST list stories in number order.
- **FR-005**: A phase title MUST keep its size when it opens.
- **FR-006**: A tick that nothing would save MUST NOT be possible.
- **FR-007**: A bracket or full stop MUST stay on its chip's line, and divider lines MUST be straight.

## Success Criteria

- **SC-001**: One test per fault in the ticket's first table fails before the change.

## Non-goals

- The progress bar, "Hide done" when nothing is done, and one look for every chip. They wait for their drawings.

## Change-level rules

- The view asks its host through `onAction` and never talks to VS Code.

## Verification plan

- Press every control in the built element and on the board in Chrome.

## Assumptions

- Folds live for the session and are not written to disk.

## Approach

- Move the task controls, the id chips and the file clicks from the webview into the package's view, and let all three hosts install them.
- Restore folds and filters before paint, in the one place that draws the document.
