# Feature Specification: Choose the project in New Spec

**Source**: #1070

## User Scenarios & Testing

### User Story 1 - Say which project a new spec belongs to (Priority: P1)

Someone with several projects open writes a spec. A Project field above the brief says where it will be created, and they can change it without losing what they typed.

**Why this priority**: today every new spec goes to the window's project, whichever one the person meant.

**Independent Test**: open two projects, choose the second one, create a spec and read the terminal's folder.

**Acceptance Scenarios**:

1. **Given** several open projects, **When** New Spec opens, **Then** Project comes before Workflow and starts on the window's project.
2. **Given** a project's row in the Specs list, **When** its New Spec button is pressed, **Then** New Spec opens with that project chosen.
3. **Given** text in the brief, **When** the project changes, **Then** Workflow shows that project's choices and the text stays.
4. **Given** a chosen project, **When** the spec is created, **Then** the terminal opens there and the command, the workflow and the install offer are that project's.
5. **Given** the chosen project's folder leaves the window, **When** New Spec is open, **Then** it goes back to the window's project and says so.
6. **Given** one open project, **When** New Spec opens, **Then** it is the form of today.

## Requirements

### Functional Requirements

- **FR-001**: With several open projects, New Spec MUST show a Project field before Workflow, and above it in a narrow pane.
- **FR-002**: New Spec MUST start on the project of the row it was opened from, else on the window's project.
- **FR-003**: Changing the project MUST reload Workflow and the install offer, and keep the typed text and images.
- **FR-004**: Create Spec, Auto and custom commands MUST run in the chosen project.
- **FR-005**: An editor panel, which cannot change folder, MUST be told the chosen project's path.
- **FR-006**: When the chosen project leaves the window, New Spec MUST use the window's project and say so.
- **FR-007**: With one open project, New Spec MUST look and behave as today.

## Success Criteria

### Measurable Outcomes

- **SC-001**: 100% of new specs are created in the project the field shows.

## Non-goals

- New Bug and New Idea, which stay on the window's project.

## Assumptions

- An idea sent to New Spec keeps the project already chosen in an open form.
