# Feature Specification: Switch projects in the Workflow Builder

**Source**: #1070

## User Scenarios & Testing

### User Story 1 - Shape and build any open project (Priority: P1)

Someone with several projects open looks at one project's workflow, then at another's, without changing a setting. A menu in the header names the project on the board.

**Why this priority**: today the board is locked to the window's project, and seeing another one means editing `speckit.projectFolder`.

**Independent Test**: open two projects, choose the second one in the menu, press Build and read which project's commands changed.

**Acceptance Scenarios**:

1. **Given** several open projects, **When** the Workflow Builder opens, **Then** the project menu comes before the workflow menu and says what each project runs and which ones wait for Build.
2. **Given** a project's row in the Specs list, **When** its Workflow Builder button is pressed, **Then** the board opens on that project, or moves there when it is already open.
3. **Given** another project is chosen, **When** Build is pressed, **Then** only that project's commands are written.
4. **Given** a change still being written, **When** another project is chosen, **Then** the change finishes in the project it was made in.
5. **Given** the shown project's folder leaves the window, **When** the board is open, **Then** it shows the window's project and says so.
6. **Given** one open project, **When** the board opens, **Then** it is the board of today.

## Requirements

### Functional Requirements

- **FR-001**: With several open projects, the Companion board, the stock board and the unreadable pipeline screen MUST show a project menu before the workflow menu.
- **FR-002**: Each entry MUST say Stock Spec Kit or SpecKit Companion, and a Companion entry MUST say built or not built.
- **FR-003**: Choosing a project MUST move the whole board there: what it draws, what it watches, what it writes, Build, Preview, presets, the constitution and the Companion install.
- **FR-004**: A change already asked for MUST finish in the project it was made in.
- **FR-005**: The Specs list MUST offer Open Workflow Builder on each project's row, before New Spec.
- **FR-006**: When the shown project leaves the window, the board MUST show the window's project and say so. An edit that is not saved keeps the board there until it is saved or dropped.
- **FR-007**: With one open project, the board MUST look and behave as today.
- **FR-008**: A click on the page of the project just left MUST change nothing, and leaving instructions being edited MUST ask first.

## Success Criteria

### Measurable Outcomes

- **SC-001**: 100% of builds and edits land in the project the menu names.

## Non-goals

- Two boards side by side.

## Assumptions

- Which stock workflow was being drawn is forgotten when the project changes.
