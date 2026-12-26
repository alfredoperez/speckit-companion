# Bugs, Ideas and Steering know every open project

**Source**: #1168

## User Scenarios & Testing

### User Story 1 - See every project's bugs and ideas (Priority: P1)

A person with several projects open sees each one's bugs and ideas, and works on them in place.

**Why this priority**: the panes show one project and don't say which.

**Independent Test**: open two projects and look at Bugs.

**Acceptance Scenarios**:

1. **Given** two projects are open, **When** Bugs is opened, **Then** each project has its own row with its bugs inside.
2. **Given** two projects are open, **When** New Bug is pressed, **Then** it asks which project.
3. **Given** a bug of the second project is open, **When** a step is pressed, **Then** the command runs in the second project.
4. **Given** one project is open, **When** Bugs is opened, **Then** it looks as today.

### User Story 2 - Pick the project Steering shows (Priority: P2)

A person reads the rules of any open project.

**Why this priority**: Steering shows only the window's project.

**Independent Test**: press the Project row in Steering.

**Acceptance Scenarios**:

1. **Given** two projects are open, **When** another project is picked, **Then** its files show, project.md included.
2. **Given** the picked project is closed, **When** Steering is opened, **Then** it shows the window's project.

### Edge Cases

- Backing out of the project question opens nothing.
- An assistant in an editor panel stays in the window's folder, so its prompt names the project.

## Requirements

### Functional Requirements

- **FR-001**: Bugs and Ideas MUST group by project when more than one is open
- **FR-002**: New Bug and New Idea MUST ask which project when more than one is open
- **FR-003**: A bug or idea's step MUST run in its own project
- **FR-004**: Steering MUST show the picked project's files, project.md included

## Success Criteria

- **SC-001**: No action on a bug or idea reaches another project.

## Non-goals

- Projects nested in a repository
- The menu on a bug or idea row

## Change-level rules

- A window with one project looks as it does today

## Verification plan

- Open two projects, press New Bug and pick the second

## Assumptions

- The picked Steering project need not survive a reload

## Approach

- Group rows by project in the shared Bugs and Ideas pane, as Specs does
- Take the project from the page's own folder wherever a command is sent
- Give Steering its own picked project
