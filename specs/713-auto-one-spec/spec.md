# Feature Specification: Auto works on one spec, in one place

**Source**: #1156

## User Scenarios & Testing

### User Story 1 - Auto respects how the project starts a spec (Priority: P1)

A project starts each spec on its own branch or in its own worktree. Someone runs Auto there and gets the same place as when they run specify by hand.

**Why this priority**: with the worktree step, Auto makes no worktree and edits the main checkout.

**Independent Test**: run Auto in a project with each step and list the folders, branches and worktrees.

**Acceptance Scenarios**:

1. **Given** the branch step, **When** Auto runs, **Then** there is one spec folder, on a branch of its name.
2. **Given** the worktree step, **When** Auto runs, **Then** there is one worktree, and every later step works there.

### User Story 2 - A named spec wins (Priority: P2)

Someone points a run at a spec with a variable while the saved pointer names another.

**Why this priority**: the later steps read the saved pointer and could write in the wrong spec.

**Independent Test**: set the variable and read which folder the step uses.

**Acceptance Scenarios**:

1. **Given** `SPECIFY_FEATURE_DIRECTORY` names a spec, **When** plan, tasks or implement runs, **Then** it works in that spec.

### Edge Cases

- A request that names a folder uses that folder, on its own branch when the project has the branch step.

## Requirements

- **FR-001**: Auto MUST leave the spec folder, branch and worktree to the specify step.
- **FR-002**: Auto MUST run every later step in the folder specify made.
- **FR-003**: Plan, tasks and implement MUST use the folder the input names, then `SPECIFY_FEATURE_DIRECTORY`, then the saved pointer in `SPECIFY_INIT_DIR`.

## Success Criteria

- **SC-001**: One Auto run leaves one spec folder and, with the worktree step, one worktree.

## Non-goals

None.

## Change-level rules

None.

## Verification plan

Run Auto on one small request in two throwaway projects, one per step.

## Assumptions

None.

## Approach

- Auto stops making the folder; specify makes it, stamps its start and stores the request
- The shared start instruction states which folder a step works in; plan, tasks and implement use it
