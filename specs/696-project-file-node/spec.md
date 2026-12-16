# A project file specify reads before drafting

**Source**: #1065

## User Scenarios & Testing

### User Story 1 - Specify knows what the project is for (Priority: P1)

A developer keeps a short project file: mission, who it is for, non-goals, stack and current focus. With the optional "Project context" node turned on, specify reads it before drafting, so each spec starts from what the product is for instead of rediscovering it. After drafting, specify checks the spec against the project's non-goals and flags any requirement that contradicts one.

**Why this priority**: Without it, a spec can quietly contradict the project's own non-goals.

**Independent Test**: Pick the node, build specify, and read the built command: it reads the project file before drafting and checks non-goals after.

**Acceptance Scenarios**:

1. **Given** the node is picked and the project file exists, **When** specify runs, **Then** it reads the file before drafting.
2. **Given** a requirement that contradicts a project non-goal, **When** the spec is drafted, **Then** specify records a concern naming both.
3. **Given** the file is missing, **When** specify runs, **Then** it says so in one line and goes on.
4. **Given** the file is over 60 lines, **When** specify reads it, **Then** it prints one warning that the file is over the size limit.

### User Story 2 - A first draft on an existing repo (Priority: P2)

On an existing repo, the developer runs the new project command. It reads the code and the README and writes a first draft of the project file for them to edit.

**Why this priority**: Nobody writes this file from a blank page; a draft makes the node usable on day one.

**Independent Test**: Read the command body and its registration.

**Acceptance Scenarios**:

1. **Given** no project file, **When** the developer runs the project command, **Then** a draft with the five sections, at most 60 lines, is written.
2. **Given** a project file already exists, **When** the command runs, **Then** it says so and changes nothing.

### User Story 3 - Off unless picked (Priority: P2)

Projects that do not pick the node see no change.

**Why this priority**: New pieces stay optional until a bench proves them.

**Independent Test**: Build the default specify: the node is absent but offered as an add-on.

**Acceptance Scenarios**:

1. **Given** a default project, **When** specify is built, **Then** it never reads the project file.
2. **Given** the Workflow Builder, **When** it lists specify's add-ons, **Then** "project-context" is offered.

## Edge Cases

- The file exists but is empty: treat it as missing.
- The project file and the request disagree: the request wins for this spec, and the conflict is a concern.
- The project command on a repo with no README: draft from the code alone.

## Requirements

### Functional Requirements

- **FR-001**: The extension MUST ship an optional specify node `project-context`, off by default and offered as an add-on.
- **FR-002**: When picked, the node MUST read `.specify/memory/project.md` before drafting, and say in one line when it is missing or empty.
- **FR-003**: The node MUST print one warning line when the project file is over 60 lines.
- **FR-004**: After drafting, the node MUST record a concern for each requirement that contradicts a project non-goal.
- **FR-005**: The extension MUST ship a command `speckit.companion.project` that drafts the project file with five sections (Mission, Who it is for, Non-goals, Stack, Current focus) in at most 60 lines.
- **FR-006**: The project command MUST never overwrite an existing project file.
- **FR-007**: The command MUST be registered in `extension.yml` and listed wherever commands are listed (extension README, commands doc, site reference); the node MUST have a node-model row and a changelog line.

## Success Criteria

### Measurable Outcomes

- **SC-001**: The default specify build is unchanged (parity check passes).
- **SC-002**: Tests prove the node is offered, off by default, and carries the file read, the 60-line limit and the non-goals check when picked.
- **SC-003**: Tests prove the command is registered and its body refuses to overwrite.

## Non-goals

- Changing Spec Kit's constitution file or format.
- A doctor check for the project file; the node's own warning covers the size limit.
- A roadmap or backlog section.

## Change-level rules

- No version bump; changelog under Unreleased only.
- No new dependency.

## Verification plan

1. Run the extension test suite, build check and shape parity.
2. In a sandbox, run the project command, edit the draft, pick the node, and run specify with a request that contradicts a non-goal: a concern appears.

## Assumptions

- A separate file rather than a constitution section, so Spec Kit's own file stays untouched.
- The size limit is 60 lines, checked by the node rather than the doctor, because the doctor checks one spec at a time.

## Verbatim Constraints

- Node id: `project-context`
- File: `.specify/memory/project.md`
- Command: `speckit.companion.project`
- Size limit: 60 lines
- Sections: `Mission`, `Who it is for`, `Non-goals`, `Stack`, `Current focus`
