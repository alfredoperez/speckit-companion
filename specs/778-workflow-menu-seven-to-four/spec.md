# Cut the workflow menu from seven to four

**Source**: #1332

## What changes

The New workflow window offers four templates instead of seven: Normal, Turbo, Guided and Classic. What the removed templates did is still there as single steps a person can add to any workflow, and workflows already saved keep running as they were.

## User Scenarios & Testing

### User Story 1 - Pick from four (Priority: P1)

A person opens New workflow and sees four templates that really differ.

**Why this priority**: it is the request.

**Independent Test**: open the window and count the templates.

**Acceptance Scenarios**:

1. **Given** a project with no workflow of its own, **When** the person opens New workflow, **Then** it lists Normal, Turbo, Guided and Classic and nothing else.
2. **Given** a workflow made from Guided, **When** it is built, **Then** the spec and the plan open with what to review first, an open choice is asked, and a person checks the result by hand.

### User Story 2 - A saved workflow keeps working (Priority: P1)

A person who made a workflow from a removed template updates the extension and carries on.

**Why this priority**: a broken build stops the project.

**Independent Test**: build a saved copy of each earlier template before and after the change and compare.

**Acceptance Scenarios**:

1. **Given** a saved copy of More checks, Brownfield, Forward specs, Roadmap, Turbo or Classic, **When** it is built, **Then** the commands are the same as before.

### User Story 3 - Add one step to Normal (Priority: P2)

A person on Normal adds only the step they want, such as finding an earlier spec.

**Why this priority**: it replaces the removed templates.

**Independent Test**: add each step to a Normal workflow the way the builder does and build.

**Acceptance Scenarios**:

1. **Given** a Normal workflow, **When** the person adds any one step a removed template used, **Then** the commands build with that step in them.

### Edge Cases

- Asking for a removed template by its old name gives a clear refusal and writes no file.
- "Ask about an open choice" needs "Open with what to review" in the same step; without it the change is refused with the reason.

## Requirements

### Functional Requirements

- **FR-001**: The New workflow window MUST list exactly Normal, Turbo, Guided and Classic as templates.
- **FR-002**: Guided MUST add only what to review first in the spec and plan, the open choice, and the check by hand.
- **FR-003**: Every step a removed template used MUST be addable to a Normal workflow, and the commands MUST build.
- **FR-004**: A workflow saved from any earlier template MUST build the same commands as before.
- **FR-005**: An old template name MUST be refused with a message and MUST NOT leave a file behind.
- **FR-006**: The window, the site and the changelogs MUST name only the four templates and say where the removed ones went.

## Success Criteria

- **SC-001**: Six of six saved templates build with no difference.
- **SC-002**: The window lists four templates.

## Non-goals

- Changes to Classic (#1333)
- Names, messages and the run record (#1334)
- Changing what any step tells the assistant

## Rules for this change

- No step file changes, so no workflow can move.
- The 0.44 release notes stay as they are.

## Verification plan

Build a saved copy of each template on main and on this branch and compare. Add each step to a Normal workflow and build. Look at the window in Storybook.

## Assumptions

- Guided keeps the More checks picture: it shows the "Decisions needed" box, which Guided writes with the same step.
- The window keeps its alphabetical order after Normal.

## Approach

- `guided.yml` replaces `more-checks.yml`; `brownfield.yml`, `forward-specs.yml` and `roadmap.yml` are deleted. Their steps are already listed as optional, so nothing is added there.
- Tests hold the removed templates as saved copies and add each step to Normal through the builder's write path.
- The window's pictures, the fixtures, the Keeping specs card, the site and the changelogs follow.
