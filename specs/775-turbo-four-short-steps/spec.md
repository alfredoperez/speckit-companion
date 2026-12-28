# Turbo runs all four steps, each one short

**Source**: #1331

## What changes

Turbo now runs specify, plan, tasks and implement on every change, and each step writes one short document. People see the same three documents every time, and Turbo no longer spends money on a size check.

## User Scenarios & Testing

### User Story 1 - The same short run every time (Priority: P1)

A person on Turbo asks for a change of any size and gets a short spec, a short plan and a short task list, then the code.

**Why this priority**: it is the whole request.

**Independent Test**: build the Turbo workflow in a project and read the commands it writes.

**Acceptance Scenarios**:

1. **Given** a project on Turbo, **When** its commands are built, **Then** no command asks for a size and no step is skipped.
2. **Given** a Turbo plan, **When** the plan step ends, **Then** it prints its key decisions and goes on without a question.
3. **Given** a project on any other workflow, **When** its commands are built, **Then** they are the same as before.

### User Story 2 - A Turbo spec reads as finished (Priority: P2)

A person opens a Turbo spec in the viewer and sees no warning about a section Turbo leaves out on purpose.

**Why this priority**: the documents are right without it, but look broken.

**Independent Test**: render a spec whose stories have no independent test.

**Acceptance Scenarios**:

1. **Given** a spec where no story has an independent test, **When** it is drawn, **Then** no story shows a warning.
2. **Given** a spec where one story has a test and another does not, **When** it is drawn, **Then** the other one still shows the warning.

### User Story 3 - Projects already on Turbo keep working (Priority: P1)

A project that saved a Turbo workflow before this change updates the extension and carries on.

**Why this priority**: a broken build stops the project.

**Independent Test**: build a saved copy of the earlier Turbo.

**Acceptance Scenarios**:

1. **Given** a saved copy of the earlier Turbo, **When** it is built, **Then** the build succeeds with the same commands as before.

### Edge Cases

- A project that wrote its own opening for a step keeps it, whichever workflow it runs.
- Editing the order of a Turbo workflow keeps its opening lines.

## Requirements

### Functional Requirements

- **FR-001**: Turbo MUST run specify, plan, tasks and implement on every change, with no size check and no size in the run record.
- **FR-002**: Turbo's specify step MUST write only `spec.md`, with the sections the issue names.
- **FR-003**: Turbo's plan step MUST write only `plan.md` with a summary, the files to change and key decisions, each naming the requirement it serves.
- **FR-004**: Turbo's plan step MUST check its decisions against the requirements once, then print them without stopping.
- **FR-005**: Turbo's tasks step MUST write one flat `tasks.md` in build order with a test for every requirement.
- **FR-006**: A workflow MUST be able to set its own opening line for a step.
- **FR-007**: The viewer MUST NOT warn about missing independent tests in a spec that has none at all.
- **FR-008**: A project with a saved copy of the earlier Turbo MUST still build, and its specs MUST still open.
- **FR-009**: Every other workflow MUST build the same commands as before.
- **FR-010**: The site and the changelogs MUST describe the new Turbo.

## Success Criteria

- **SC-001**: Six of six other workflows, plus the shipped one, build with no difference.
- **SC-002**: The built Turbo commands name three documents and no others.

## Non-goals

- Warning that a change is too big
- Moving saved copies of the earlier Turbo to the new one
- Fewer templates in the menu (#1332)

## Rules for this change

- The trial's wording is ported as it ran.
- The shared step files stay as they are, so other workflows cannot move.

## Verification plan

Build every workflow before and after the change and compare. Run both test suites.

## Assumptions

- The earlier size step stays available, because saved copies of Turbo name it.
- Turbo's picture in the New workflow window is removed: it shows the old approach section.

## Exact values to keep

`spec.md`, `plan.md`, `tasks.md`, `No independent test written.`

## Approach

- Four new optional nodes, each standing in for a shipped one: `no-size`, `draft-spec-lean`, `lean-plan`, `tasks-doc-lean`. `turbo.yml` names them.
- A new `opening:` key under a command in a workflow file replaces the paragraph under `## Outline`. A project's own `_frame.md` wins over it. The builder shows the line in force.
- The build and the builder leave out a routing decision when neither its node nor a stand-in runs.
- `specDoc.ts` warns only when another story has a test.
- `classify-size-simple` stays optional, for saved copies.
