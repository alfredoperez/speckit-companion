# Five old faults in the VS Code app

**Source**: #1281

## User Scenarios & Testing

### User Story 1 - Find a comment where it was written (Priority: P1)

A person opens a spec again and each comment sits on its own line.

**Why this priority**: a comment on another requirement changes what the reader thinks was asked.

**Independent Test**: comment on the third requirement of a list and open the spec again.

**Acceptance Scenarios**:

1. **Given** a comment on FR-003, **When** the spec opens again, **Then** it sits on FR-003.
2. **Given** that line's text was rewritten, **When** it opens, **Then** it stays on the saved line, which is the one Refine sends.

### User Story 2 - Send a command that means what it says (Priority: P2)

The palette, the issue button, the assistant's name and the empty panes all tell the truth.

**Why this priority**: each is a wrong fact, none loses work.

**Independent Test**: run each with the spec open in the viewer.

**Acceptance Scenarios**:

1. **Given** a spec open in the viewer, **When** Clarify runs from the palette, **Then** it runs on that spec.
2. **Given** the tasks step is at work, **When** the Tasks page shows, **Then** it offers no issues, and the command says why.
3. **Given** a command that failed to start, **When** it ends, **Then** the spec names the assistant it had before.
4. **Given** an empty Bugs or Ideas pane, **When** the command spelling changes, **Then** the pane shows the new one.

### Edge Cases

- A spec from another worktree is open: the palette does not run on it.
- Two lines hold the same text: the saved line wins.

## Requirements

- **FR-001**: A comment MUST come back on the line that holds its text, else on its saved line.
- **FR-002**: Issues MUST be made only from a finished task list.
- **FR-003**: The palette's commands MUST run on the spec open in the viewer.
- **FR-004**: Only a step that started MUST name its assistant.
- **FR-005**: The empty panes MUST follow the settings at once.

## Success Criteria

- **SC-001**: A comment on any requirement of a list comes back on that requirement.

## Non-goals

- Moving comments saved on a wrong line before this change

## Change-level rules

- None

## Verification plan

- One test for each requirement.

## Assumptions

- A command that ends with an error within a minute, before it recorded anything, never started.

## Approach

- The page draws a line without its bullet and marks, so the two are compared by their words, and by the row's id when it has one.
- A drawn row gets its file line from its id or its opening words. It was counted before, and could be one line off.
- The viewer says which spec has the focus.
- `noteSpecDispatch` watches the command it names, so every sender gets the rule.
