# One row, one dialog and one way to run a change

**Source**: #1170

## User Scenarios & Testing

### User Story 1 - Change what a project has, and see how it went (Priority: P1)

A person adds, updates, turns off or removes a preset from Project setup, says yes in a dialog that shows the command, and reads the result on the row.

**Why this priority**: every tab needs the same row, question and runner; building them once keeps the tabs alike.

**Independent Test**: update a preset from the Presets tab, and make the command fail once.

**Acceptance Scenarios**:

1. **Given** a preset with a newer version, **When** Update is pressed, **Then** a dialog shows what changes and the exact command.
2. **Given** a change that runs, **When** another row is read, **Then** its button says what it waits for.
3. **Given** a command that ends with an error, **When** it ends, **Then** the row says so and offers Retry.
4. **Given** a preset a catalog only lists, **When** its row shows, **Then** it offers the repository and no Add.

### Edge Cases

- A terminal that reports nothing: the project's files answer, and after two minutes the row says to look at the terminal.
- A catalog out of reach: what could be read still shows, with Retry.
- An update that failed after the old copy was removed: Retry adds it again.

## Requirements

- **FR-001**: A row MUST show on, off, update waiting, available, listed only, running, waiting and failed.
- **FR-002**: The dialog MUST show the exact command, and Escape MUST close only the dialog.
- **FR-003**: One change MUST run at a time in a project.
- **FR-004**: A result MUST be read from the project's files, not from the exit code alone.
- **FR-005**: The host MUST check every id, and refuse an add the catalogs do not allow.
- **FR-006**: Opening the window MUST write nothing in the project.

## Success Criteria

- **SC-001**: The Presets tab does all its changes through the shared row, dialog and runner.

## Approach

A runner on the host owns the change in flight and one terminal per project; a catalog reader follows Spec Kit's own order and keeps its copy in the editor's storage. The page gets both in the setup message and draws them with one row and one dialog.
