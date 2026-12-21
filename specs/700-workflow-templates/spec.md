# Feature Specification: Workflow Templates and a Stated Size

**Source**: #1104

**Status**: Draft

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start from a template that fits the change (Priority: P1)

A developer opens **New workflow** in the Workflow Builder. Beside Brownfield and Classic they find Normal, More checks and Turbo. They pick one, and the new workflow carries its steps. They can still change every step.

**Why this priority**: today a careful review or a quick fix means rearranging steps by hand.

**Independent Test**: create a workflow from each template, build it, and read which steps each command runs.

**Acceptance Scenarios**:

1. **Given** the New workflow dialog, **When** it opens, **Then** it offers Normal, More checks and Turbo beside Brownfield and Classic.
2. **Given** a workflow started from More checks, **When** it is built, **Then** the six review additions and the check by hand run in their steps.
3. **Given** a workflow started from Turbo, **When** it is built, **Then** specify treats the change as small and has no self-check.
4. **Given** a workflow started from any template, **When** the developer removes or adds a step, **Then** it builds.
5. **Given** a project that picked no template, **When** it builds, **Then** its steps are the shipped ones.

### User Story 2 - Run a small change the quick way (Priority: P1)

A developer with a Turbo workflow asks for a small change they already understand. One pass writes a short spec with its approach and task list, then the code follows, with no plan step, tasks step or stop in between.

**Why this priority**: workflow overhead was the top complaint in the December research.

**Independent Test**: run a Turbo workflow on a small change in a sample project and look at the files and the progress.

**Acceptance Scenarios**:

1. **Given** a Turbo workflow and a small change, **When** it runs, **Then** it writes the spec, the short plan and the task list in one pass, goes to the code, and shows progress as tasks finish.
2. **Given** a Turbo workflow and a change that touches a high-risk item, **When** it runs, **Then** the full pipeline runs and the run says why.
3. **Given** a Turbo workflow whose owner changed where a size routes, **When** it is built, **Then** the command carries that change.

### User Story 3 - Say the size, and see the one chosen (Priority: P1)

A developer writes "treat this as simple" or "run the full pipeline on this" in the request, and the run does that. Every run prints the size it chose and the reason.

**Why this priority**: asking for a size does nothing today, and the run usually keeps its decision to itself.

**Independent Test**: run the same small request with no size, with simple and with the full pipeline, and a high-risk one that asks for simple; read the printed line each time.

**Acceptance Scenarios**:

1. **Given** a request that states a size, **When** specify runs, **Then** that size is used and the printed reason says it was asked for.
2. **Given** a high-risk change that asks for simple, **When** specify runs, **Then** the full pipeline runs and the line names the high-risk item.
3. **Given** a request with no size, **When** specify runs, **Then** today's rules choose, and the size and its reason are printed.

### Edge Cases

- The request uses a size word about the product, not the run ("a simple login form"): it is not a stated size.
- The request asks Turbo for the full pipeline: the request wins.
- The request leaves something open under Turbo, where no later step settles questions: the chosen default is written under Assumptions and no open marker stays in the spec.
- A stated size clashes with the scope wording ("a small rewrite, treat as simple"): the stated size wins.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The New workflow dialog MUST offer Normal, More checks and Turbo beside Brownfield and Classic. Normal is the shipped workflow.
- **FR-002**: More checks MUST turn on the six review additions and the check by hand.
- **FR-003**: Turbo MUST treat the change as small, and leave out the spec's self-check, the separate plan and tasks steps, the approval stops and the requirements check.
- **FR-004**: A high-risk change MUST run the full pipeline under Turbo, and the run MUST say why.
- **FR-005**: Every template MUST build, and stay editable after it is picked.
- **FR-006**: Every run of specify MUST print the size it chose and the reason.
- **FR-007**: A size stated in the request MUST be used, except that a high-risk change runs the full pipeline when the request asks for simple, and the printed line says why.
- **FR-008**: With no stated size, today's sizing rules MUST decide.
- **FR-009**: A change to where a size routes MUST reach the built command, whichever size step the workflow uses.
- **FR-010**: Turbo MUST leave no open question marker in the spec.
- **FR-011**: A project that picks no template MUST see no change except the printed size and the stated size.

### Key Entities

- **Template** *(existing)*: a shipped starting point for a workflow, with a label and one line that says who it is for.
- **Size** *(existing)*: simple, normal or oversized, recorded on the spec.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 5 of 5 starting points build with no edits.
- **SC-002**: A More checks run on a sample project leaves all 6 additions in its documents and a list to check by hand.
- **SC-003**: A Turbo run on a small change writes 3 files in one pass and goes to the code with no plan step, tasks step or stop.
- **SC-004**: 4 of 4 sizing runs (none, simple, full, and simple on a high-risk change) print one line with the size and a true reason, and take the right path.

## Non-goals

- The Architecture and Forward specs templates. They come later under the same ticket.
- A template picker in New Spec.
- Turbo as a single file.
- A model or effort setting per step.
- A Bugfix template. Spec Kit's own bug flow covers it.

## Change-level rules

- Never use the id `companion-turbo`, and bring back none of the retired turbo settings.
- No version bump and no tag.

## Verification plan

1. Open the New workflow dialog and read the five starting points.
2. Build a workflow from each and compare the steps.
3. Run Turbo and More checks on a small change in a sample project and read what each left behind.
4. Run the four sizing requests and read the printed line.

## Assumptions

- Turbo does not stop a large but low-risk change. The person chose the quick way, and the printed size says what ran.
- The workflow menu in the header keeps the word Shipped for the project's own default; only the starting point in the dialog is renamed.
- Converge still runs after a Turbo change, because it is what completes the spec.

## Verbatim Constraints

- Labels: `Normal`, `More checks`, `Turbo`
- Files: `more-checks.yml`, `turbo.yml` in `apps/speckit-extension/workflows/presets/`
- Node id: `classify-size-simple`
