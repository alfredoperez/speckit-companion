# A repository offers the projects in its folders

**Source**: #1168

## User Scenarios & Testing

### User Story 1 - Open the projects of a repository (Priority: P1)

A person who opens a repository at its root is offered the Spec Kit projects in its folders.

**Why this priority**: the window finds none and offers to set one up at the root.

**Independent Test**: open a repository with a project in apps/web.

**Acceptance Scenarios**:

1. **Given** a repository with projects in its folders and none at its root, **When** it is opened, **Then** the Specs view offers to open them.
2. **Given** several projects, **When** Open Projects is pressed, **Then** it asks which, with all picked.
3. **Given** a repository that is itself a project, **When** it is opened, **Then** nothing is offered.

### Edge Cases

- Installed packages, hidden folders and linked folders are not searched.
- The search stops three folders deep, and after 2,000 folders.

## Requirements

### Functional Requirements

- **FR-001**: The Specs view MUST offer to open projects found in the repository's folders
- **FR-002**: The search MUST skip installed packages and hidden folders
- **FR-003**: Open Projects MUST add the picked folders beside the open one
- **FR-004**: Setting up the root MUST stay possible

## Success Criteria

- **SC-001**: Two presses take a person from the repository to every project's specs.

## Non-goals

- Reading nested projects without opening them as folders

## Change-level rules

- A repository with a project at its root looks as it does today

## Verification plan

- Open a repository with a project in apps/web and press Open Projects

## Assumptions

- Projects sit at most three folders deep

## Approach

- Search the folders once when the window checks for Spec Kit
- Add the picked folders to the window, so every pane groups by project
