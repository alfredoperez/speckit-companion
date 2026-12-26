# Feature Specification: A workflow run ends where a step-by-step run ends

**Source**: #1174

## User Scenarios & Testing

### User Story 1 - Work converge adds gets built (Priority: P1)

Converge finds a missing test and adds a task. The run builds it and converges again.

**Why this priority**: the run ended with the added task open.

**Independent Test**: run the workflow on a spec whose first build misses something.

**Acceptance Scenarios**:

1. **Given** converge added tasks, **When** it ends, **Then** the run builds them and converges once more.
2. **Given** tasks are still open after two rounds, **When** the run ends, **Then** the spec stays at implemented with a concern that names them.

### User Story 2 - A question stops the run (Priority: P2)

The spec asks which colour. The run stops there and goes on once it is answered.

**Why this priority**: the run planned past the question.

**Independent Test**: run the workflow on an unclear request.

**Acceptance Scenarios**:

1. **Given** the spec still asks something, **When** specify ends, **Then** the run stops before plan.
2. **Given** the question is answered, **When** the run is resumed, **Then** it goes on with plan.

### User Story 3 - The project's own setup is followed (Priority: P3)

A project that plans even small changes gets a plan, here and in Auto.

**Why this priority**: the simple route was fixed in the workflow file.

**Independent Test**: turn off the simple shortcut and run a small change.

**Acceptance Scenarios**:

1. **Given** the project routes simple to every step, **When** a small change runs, **Then** plan and tasks run.
2. **Given** the spec has its own worktree, **When** plan starts, **Then** it works in the worktree.
3. **Given** a named place is filled, **When** the run reaches it, **Then** the project's step runs.

### Edge Cases

- A spec whose check found nothing is completed without converge.
- A pointer left on a finished spec stops the run instead of planning the old spec.

## Requirements

- **FR-001**: The run MUST build the tasks converge adds and converge again, once.
- **FR-002**: An open question in the spec MUST stop the run until it is answered.
- **FR-003**: The project's routing MUST decide which steps run, in Auto too.
- **FR-004**: Later steps MUST work in the spec's worktree when it has one.
- **FR-005**: Each gate MUST show the file it is about.
- **FR-006**: A project MUST be able to add steps at named places without editing the file.

## Success Criteria

- **SC-001**: Nine runs on Spec Kit's own engine end in the expected state.

## Non-goals

None.

## Change-level rules

- The two gates and their inputs keep their names.

## Verification plan

Run `specify workflow run speckit-companion` on a small project and approve both gates.

## Assumptions

None.

## Approach

- One script answers what the engine cannot know: where the spec is, which steps are left and whether to go round again
- The workflow file is one path with conditions, not three copies of the same steps
