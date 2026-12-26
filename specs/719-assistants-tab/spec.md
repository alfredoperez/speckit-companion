# See and change which assistants a project is set up for

**Source**: #1171

## User Scenarios & Testing

### User Story 1 - Change a project's assistants (Priority: P1)

A person opens Project setup, sees which assistants Spec Kit wrote its commands for, and adds one, makes one the default, refreshes one or removes one.

**Why this priority**: today it takes the terminal, and Companion's own setting does not change the project.

**Independent Test**: in a project set up for one assistant, add a second and make it the default.

**Acceptance Scenarios**:

1. **Given** two installed assistants, **When** the tab opens, **Then** both are listed and one says Default.
2. **Given** an installed assistant Companion can send to, **When** it becomes the default, **Then** Companion sends to it too.
3. **Given** an installed assistant with missing command files, **When** the tab opens, **Then** its row says so and offers Refresh.
4. **Given** several assistants, **When** the project is upgraded, **Then** Companion's commands are there for each of them.

### Edge Cases

- An assistant with files the person edited: the dialog names them, since a refresh writes over them.
- An assistant Companion can't send to: the row and the dialog say so, and the setting stays.

## Requirements

- **FR-001**: The tab MUST list the installed assistants from the project's files and mark the default.
- **FR-002**: Add, make default, refresh and remove MUST ask in the shared dialog and show the exact commands.
- **FR-003**: Making one the default MUST change Companion's assistant when Companion can send to it.
- **FR-004**: An add, a refresh and an upgrade MUST leave the extensions' commands in place for every assistant.

## Success Criteria

- **SC-001**: A second assistant added from the tab has the same Companion commands as the first.

## Approach

Assistants are one more kind of the Project setup window. Its installed rows come from `.specify/integration.json` and the hashes Spec Kit keeps for each assistant's files. Spec Kit registers extension commands only for the active assistant, so an add or a refresh makes the new one active, then gives the default its place back.
