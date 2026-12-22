# Feature Specification: Group the Specs list by project

**Source**: #1070

## User Scenarios & Testing

### User Story 1 - See which project each spec belongs to (Priority: P1)

Someone has several repositories open in one window. The Specs list shows a row for each one with its number of specs. Inside a row are the Active, Completed and Archived groups they already know.

**Why this priority**: today the list shows one repository and hides the others.

**Independent Test**: open two projects and read the list.

**Acceptance Scenarios**:

1. **Given** two open projects with specs, **When** the list loads, **Then** it shows one row per project with its name and total, and each row holds that project's own groups.
2. **Given** a project with no specs, **When** the list loads, **Then** its row says `no specs yet`.
3. **Given** two projects in folders with the same name, **When** the list loads, **Then** each row also names its parent folder.
4. **Given** a project without the Companion extension, **When** its row is opened, **Then** Get Companion is inside that row and installs into that project.
5. **Given** one open project, **When** the list loads, **Then** it is the list of today, with no project row.

### User Story 2 - An action touches only the spec it was asked for (Priority: P1)

Two repositories each have a spec `001-login`. Deleting, archiving or resuming one never touches the other.

**Why this priority**: deleting the wrong spec loses work.

**Independent Test**: with the same spec path in two projects, run each action on the second and read both folders.

**Acceptance Scenarios**:

1. **Given** the same spec path in two projects, **When** Delete is confirmed on the second project's row, **Then** only the second project's folder is gone.
2. **Given** the same, **When** Archive, Mark as Completed, Reactivate, Set Status or a group's bulk action runs, **Then** only the row's own project changes.
3. **Given** a selection across both projects, **When** a bulk action runs, **Then** each spec changes in its own project.
4. **Given** several open projects, **When** Delete or a group's bulk action asks for confirmation, **Then** the question names the project.
5. **Given** the same, **When** Reveal, Show Terminal, Resume or Converge runs on a row, **Then** it uses that row's project.

### User Story 3 - The list stays current and searchable (Priority: P2)

The list follows changes in every open project, and the filter finds a project by name.

**Why this priority**: a stale list hides finished work, but nothing is lost.

**Independent Test**: filter by a project's name, then add and remove a project folder.

**Acceptance Scenarios**:

1. **Given** a filter that matches a project's name, **When** the list loads, **Then** all of that project's specs show and projects without a match are hidden.
2. **Given** a filter that matches one spec, **When** the list loads, **Then** only its project shows, and it is open.
3. **Given** a folder with Spec Kit files is added or removed, **When** the window changes, **Then** its row comes or goes.
4. **Given** a project's worktree is open as its own project, **When** the list loads, **Then** its specs show once, under that project.

### Edge Cases

- A running step marks only the spec it runs on, not a spec with the same name in another project.
- A project's other worktrees that are not open keep their specs inside that project, read-only as today.
- Collapse all and expand all act on specs, as today.
- The welcome messages for an empty list show only with one project, because several projects always have rows.

## Requirements

### Functional Requirements

- **FR-001**: With two or more open projects, the list MUST show one row per project with its name and number of specs, in the window's folder order, holding that project's own groups.
- **FR-002**: A project with no specs MUST say `no specs yet`, and projects with the same folder name MUST show their parent folder.
- **FR-003**: Get Companion MUST appear inside each project that lacks the extension and install into that project.
- **FR-004**: Every row action MUST act on the row's own project, for one row, a selection and a group.
- **FR-005**: With several projects, the question before Delete and before a group's bulk action MUST name the project.
- **FR-006**: The filter MUST also match project names, hide projects without a match and open the ones it finds.
- **FR-007**: The list MUST follow file changes, worktrees and folders added or removed for every open project.
- **FR-008**: A worktree that is open as its own project MUST NOT also show inside another project.
- **FR-009**: With one open project, the list, its rows and their actions MUST be the ones of today.

## Success Criteria

### Measurable Outcomes

- **SC-001**: With the same spec path in two projects, 100% of the row actions change only the row's own project.
- **SC-002**: No existing test of the one-project list changes its expected result.

## Non-goals

- New Spec and Open Workflow Builder on the project row, which ship with their own slices.
- Bugs, Ideas, Steering and living specs, which stay on the window's project.

## Change-level rules

- Open folders are read only in `core/projectRoot.ts`.
- A row's path is never joined to the window's project.

## Verification plan

1. Run the tests with two temporary projects that share a spec path.
2. At the release check, open two projects in one window, delete a spec from the second and look at both folders.

## Assumptions

- The window's own project starts open and the others start closed. VS Code then remembers what the person opened.
- With a filter on, the count is the number of specs that match, as the groups already do.

## Verbatim Constraints

- `no specs yet`
- `platform-web (28)`: a project row's name and count.
