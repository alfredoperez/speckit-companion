# Manage Spec Kit extensions from Project setup

**Source**: #1143

## User Scenarios & Testing

### User Story 1 - Add and change any extension (Priority: P1)

A person sees what is installed, what Spec Kit adds by name and what its community catalog lists, and changes any of it from the tab.

**Why this priority**: Companion installs three extensions; every other one needs the terminal today.

**Independent Test**: add, turn off and remove an extension; add a community one from its address.

**Acceptance Scenarios**:

1. **Given** an extension Spec Kit adds by name, **When** Add is confirmed, **Then** it moves to Installed.
2. **Given** a community extension, **When** its row shows, **Then** its button opens the repository and its menu has "Add from a URL".
3. **Given** the git extension, **When** Remove is pressed, **Then** the dialog says Spec Kit stops making branches.
4. **Given** a Spec Kit with no extension command, **When** the tab opens, **Then** it is one banner with "Upgrade Spec Kit".

### Edge Cases

- An address with a sign-in, a space, a quote or a shell character is refused before anything runs.
- Companion's own extension adds itself through its usual install.

## Requirements

- **FR-001**: Rows MUST have at most one button, named for the next step; Remove MUST be last in the menu.
- **FR-002**: A listed-only extension MUST never be added by name.
- **FR-003**: Adding from a URL MUST say Spec Kit has not checked it and show the full address.
- **FR-004**: The update dialog MUST say that turned-off hooks come back on.
- **FR-005**: Remove MUST be able to keep the settings files.

## Success Criteria

- **SC-001**: Any extension can be managed without typing a command.

## Approach

The tab uses the shared row, dialog and runner. A change can carry an address or "keep the settings", both checked by the one command builder that the dialog and the host share.
