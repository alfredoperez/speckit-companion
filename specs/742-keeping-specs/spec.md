# Show how a project keeps its specs

**Source**: #1146

## User Scenarios & Testing

### User Story 1 - See and change how specs are kept (Priority: P1)

A person opens Project setup, sees which of Spec Kit's four ways this project keeps its specs, and gets the one step that leads to each of the others.

**Why this priority**: Companion works one way and says nothing about the rest.

**Independent Test**: ignore the specs folder from the tab, then read which card is marked.

**Acceptance Scenarios**:

1. **Given** a project that commits its specs, **When** the tab opens, **Then** Forward is marked.
2. **Given** a project where git ignores the specs folder, **When** the tab opens, **Then** Constitution only is marked.
3. **Given** the reconcile extension installed, **When** the tab opens, **Then** Back into the spec is marked.
4. **Given** a yes to ignoring the folder, **When** it is done, **Then** only `.gitignore` changed.

### Edge Cases

- Specs already committed stay in git: the card shows the command that untracks them, and Companion does not run it.
- A folder with no git: the card says why it can't be used.
- Several spec folders: all of them must be ignored for the mark.

## Requirements

- **FR-001**: The mark MUST be read from the project on every look, and nothing MUST be saved for it.
- **FR-002**: The only write MUST be lines added to the project's `.gitignore`, after a yes.
- **FR-003**: The tab MUST NOT delete, move or archive a spec.
- **FR-004**: The reconcile extension MUST be reached through its repository or an address the person gives.

## Success Criteria

- **SC-001**: The marked card matches what git and the extension registry say.

## Approach

A Keeping specs tab with four cards in the Project setup window. The host asks git about the spec folders and reads the extension registry each time it sends the window its state.
