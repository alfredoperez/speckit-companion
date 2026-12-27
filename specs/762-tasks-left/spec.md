# The Tasks page puts what is left first and counts it right

**Source**: #1263

## User Scenarios & Testing

### User Story 1 - See what is still to do (Priority: P1)

A person opens Tasks and reads the open tasks in full before any phase.

**Why this priority**: it is the one thing the page is opened for, and it sat inside folds.

**Independent Test**: open a list with five open tasks, one with none started and one that is finished.

**Acceptance Scenarios**:

1. **Given** open and done tasks, **When** the page opens, **Then** up to three open tasks show in full, each id jumps to its row, and "+2 more" counts the rest.
2. **Given** no task started, **When** the page opens, **Then** one row says which task is next.
3. **Given** every task done, **When** the page opens, **Then** no such block shows, "Hide done" is gone, and one press opens every phase.

### User Story 2 - Trust the counts (Priority: P1)

**Acceptance Scenarios**:

1. **Given** "Final Phase: Polish", "Phase N: Polish" or a section named only "Polish" that holds tasks, **When** the page draws, **Then** each is a phase and is counted.
2. **Given** a phase whose tasks name four files, **When** it draws, **Then** it says "4 files".

### Edge Cases

- A task with no id shows its text with no jump.
- Hide done was on when the last task finished: every row shows again.
- A task that names a file by its short name and by its path counts once.
- A section with no tasks, such as Notes, stays a section.

## Requirements

- **FR-001**: The page MUST open with up to three open tasks in full, or the next one when none is started.
- **FR-002**: Progress MUST be one proportional bar.
- **FR-003**: "Hide done" MUST show only when some tasks are done and some are not.
- **FR-004**: Every heading that holds tasks MUST be drawn and counted as a phase.
- **FR-005**: A phase's file count MUST cover every file its tasks name.
- **FR-006**: A finished list MUST open in one press.

## Success Criteria

- **SC-001**: No press on the page can leave it empty.

## Non-goals

- The wave layout and the task rows.

## Change-level rules

- A file with no phase heading at all still draws as plain Markdown.

## Verification plan

- One test per wrong count, and pictures from the stories.

## Assumptions

- The running task leads the open ones; the rest keep the file's order.

## Approach

One reader decides which headings are phases, and both the model and the drawing use it.
