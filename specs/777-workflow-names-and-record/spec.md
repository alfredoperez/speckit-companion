# Feature Specification: Workflows say what they did

**Source**: https://github.com/alfredoperez/speckit-companion/issues/1334

## What changes

A run says which test decided its size, names the steps it skipped, and keeps the name of the workflow that ran. You read the first two where the run prints them, and the workflow's name on the Overview.

## User Scenarios & Testing

### User Story 1 - Know why a change took the short path (Priority: P1)

A person starts a small change. The run prints the size with the test that decided it. When it goes straight to the code, it says so and says how to ask for every step.

**Why this priority**: the same request was sized two ways, and nothing said why.

**Independent Test**: Start a small change and read the two lines.

**Acceptance Scenarios**:

1. **Given** a request with a choice still open, **When** the size is printed, **Then** the reason names the understood test and what is open.
2. **Given** a change that skips plan and tasks, **When** specify ends, **Then** one line names both steps and how to get the full path.
3. **Given** a workflow with no size check, **When** it skips steps, **Then** the line does not mention a size.

### User Story 2 - See which workflow ran (Priority: P2)

A person opens the Overview of a finished spec and reads the workflow's name. If the run looked for an earlier spec and found none, the Overview says that too.

**Why this priority**: the record says Companion ran, not which workflow.

**Independent Test**: Finish specify under a named workflow and open the Overview.

**Acceptance Scenarios**:

1. **Given** a project on the workflow `turbo`, **When** specify ends, **Then** the record and the Overview name `turbo`.
2. **Given** a record written before this change, **When** it is opened, **Then** the Overview draws as before.

### User Story 3 - Read a true step name in the builder (Priority: P3)

The builder's step that picks a path is called "Take the short or the full path".

**Why this priority**: it is a label, and the old one promised a git branch.

**Independent Test**: Open the builder and read the step.

**Acceptance Scenarios**:

1. **Given** a saved workflow that lists `branch`, **When** it is built, **Then** it still builds.

### Edge Cases

- A project that names no workflow is recorded the way the builder's menu names it: `This project`, or `Shipped` when nothing is configured.
- An unreadable configuration never stops the write; the name is left out.
- Switching the workflow after specify does not rename a run already recorded.

## Requirements

### Functional Requirements

- **FR-001**: The step `branch` MUST be named "Take the short or the full path" and keep its id.
- **FR-002**: The size line MUST name which of the three tests decided.
- **FR-003**: When specify skips steps, it MUST print one line naming them and how to get the full path, without assuming a size.
- **FR-004**: The run record MUST keep the workflow's name from specify, for every Companion workflow, and the Overview MUST show it.
- **FR-005**: When the search for an earlier spec finds nothing, the record MUST keep that and the Overview MUST show it.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Every run that skips a step prints exactly one line that says so.
- **SC-002**: Every new Companion spec has a workflow name on its Overview, and every older spec still opens.

## Non-goals

- The Turbo and Classic rewrites, and the shorter workflow menu.
- New numbers for the oversized bar: the five runs behind the request are too few to pick them from.

## Rules for this change

- One commit per fix, in one pull request.

## Verification plan

- Unit tests for each fix, then the whole suite once.
- The Overview story in Storybook.

## Assumptions

- A stock Spec Kit run has no Companion workflow, so it gets no name.

## Exact values to keep

- `Take the short or the full path`, step id `branch`

## Approach

- Rename in `apps/speckit-extension/nodes/specify/branch.md` and the builder's stories and tests.
- Reasons in `classify-size.md`, `classify-size-simple.md` and the classify command.
- `--fold` in `scripts/capture.py` or `write-context.py` prints the skipped line, because it knows what was folded and whether a size exists.
- `set_fields` in `scripts/capture.py` writes `workflow_name` when specify records the workflow; `follow-spec.md` records `no_earlier_spec`.
- `packages/viewer` carries both to the Overview; the canvas and mod bundles are rebuilt.
