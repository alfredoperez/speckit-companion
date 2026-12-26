# A hook added to a bug step never runs

**Source**: #1153

## User Scenarios & Testing

### User Story 1 - Hook a bug step (Priority: P1)

A person draws the bug-fix workflow and adds a hook before the fix. It runs when the fix runs.

**Why this priority**: today the hook is saved under a name nothing reads.

**Independent Test**: draw the bug workflow, add a hook before Fix, read `.specify/extensions.yml`.

**Acceptance Scenarios**:

1. **Given** the bug workflow, **When** the board draws it, **Then** the lanes read Assess, Fix and Test.
2. **Given** a hook added before Fix, **When** it is saved, **Then** it is under `before_bug_fix`.

### User Story 2 - See every hook (Priority: P2)

A person sees the hooks on clarify and converge, and the ones that are off, on either board.

**Why this priority**: a hook nobody can see can't be turned on.

**Independent Test**: turn a git hook off and open both boards.

**Acceptance Scenarios**:

1. **Given** a run without clarify or converge, **When** the board is drawn, **Then** both sit under it and take hooks.
2. **Given** a hook that is off, **When** its node is opened on the Companion board, **Then** a switch turns it on.
3. **Given** a hook with a condition, **When** either board draws it, **Then** both say Spec Kit's commands skip it.

### Edge Cases

- A step whose command fires no hooks, such as an assessment step, offers no way to add one.
- An older installed extension sends no place or switch for a hook, so the board shows it as before.

## Requirements

- **FR-001**: The bug lanes MUST read Assess, Fix and Test.
- **FR-002**: A hook on a bug step MUST be saved and read under the event Spec Kit fires.
- **FR-003**: Clarify and converge MUST show with their hooks, and take new ones, on both boards.
- **FR-004**: A hook that is off MUST stay visible on the Companion board with a switch.
- **FR-005**: Both boards MUST say the same thing about a hook with a condition.

## Success Criteria

- **SC-001**: Every hook the board can add is one Spec Kit reads.

## Non-goals

- Steps inside branches and loops.

## Change-level rules

- The registry file keeps its format.

## Verification plan

- Draw the bug workflow, add a hook before Fix, and read the registry.

## Assumptions

- Other installed steps show under the run only when they already have a hook.

## Approach

- `stepName` turns `speckit.bug.fix` into `bug_fix`; `extraSteps` lists the installed steps outside the run.
- The lanes and their dialogs move to `StockLanes.tsx`, which both boards draw.
- `stock_hooks` in the extension sends hooks that are off, with their place in the registry.
