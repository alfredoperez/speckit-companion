# Search, add and remove workflows from Project setup

**Source**: #1145

## User Scenarios & Testing

### User Story 1 - Manage workflows without the terminal (Priority: P1)

A person adds a workflow from the tab, sees it on the board, and later turns it off, updates or removes it.

**Why this priority**: the tab lists workflows, but every change to one is a command today.

**Independent Test**: add the assessment workflow in a stock project and draw it.

**Acceptance Scenarios**:

1. **Given** a workflow Spec Kit adds by name, **When** Add is confirmed, **Then** it moves to Installed and can be drawn.
2. **Given** a turned-off workflow, **When** its row shows, **Then** its button is Turn on and Draw is in the menu.
3. **Given** a community workflow, **When** its row shows, **Then** it offers the repository and no Add.

### Edge Cases

- A workflow file put there by hand has no change Spec Kit can make, so its row offers only its file and Draw.

## Requirements

- **FR-001**: Add, update, turn on or off and remove MUST use the shared dialog and runner.
- **FR-002**: A row MUST have at most one button; Draw moves to the menu when another step comes first.
- **FR-003**: Drawing and opening the file MUST work as before.

## Success Criteria

- **SC-001**: A workflow can be added and drawn without the terminal.

## Approach

All four tabs become one list with one row, so the workflow tab only adds Draw and its own words.
