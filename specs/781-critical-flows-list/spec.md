# Feature Specification: Critical flows list

**Source**: #1330

## What changes

A project can list a few flows that must always work, and the step that tries the app after a build tries them on every build, whatever the change was about. A flow that broke by accident is caught with a screenshot before the run ends, even when no spec mentions it.

## User Scenarios & Testing

### User Story 1 - A flow no spec mentions is caught (Priority: P1)

A team lists two flows in its project file. A later change breaks one of them by accident. The run tries both flows in the running app, reports the broken one with a screenshot, fixes it and tries again.

**Why this priority**: this is the reason for the list.

**Independent Test**: in a project with two flows, break one with a change the spec does not ask for, run a build, and read the result of each flow.

**Acceptance Scenarios**:

1. **Given** a project with the step on and two flows, **When** a build ends, **Then** each flow has a result (works, does not work or not checked) and a screenshot.
2. **Given** a flow that does not work, **When** the run cannot fix it in two tries, **Then** it becomes an open step for a person and the spec stays at Implemented.
3. **Given** seven flows, **When** a build ends, **Then** the first five are tried and the other two are listed by name as not checked.

### User Story 2 - Flows run on every build (Priority: P1)

A small change, or a change with nothing to see on a screen, still gets the flows tried.

**Why this priority**: a flow breaks most often in a change that was not about it.

**Independent Test**: run a small change in a project with flows and see the flows tried.

**Acceptance Scenarios**:

1. **Given** flows and a change sized simple, **When** the build ends, **Then** the flows are tried, beside the requirements a person can see.
2. **Given** flows and a spec with no requirement on a screen, **When** the build ends, **Then** the flows are tried.

### User Story 3 - Nothing changes without a list (Priority: P2)

A project with no flows gets the step it has today.

**Why this priority**: the step shipped days ago and must not change under people.

**Independent Test**: run the step in a project with no flows, and in one with no app set at all.

**Acceptance Scenarios**:

1. **Given** no flows and a simple change, **When** the step runs, **Then** it skips with one line.
2. **Given** no app start command and address, **When** the step runs, **Then** it skips with one line and the run finishes, with or without flows.

## Edge Cases

- A flow says the same thing as a chosen requirement: it is tried once, and the flow takes that result.
- A flow's text asks for more than using the app's screen (run a command, read a file, open another site): it is not checked, and nobody acts on it.
- The app does not start, or there is no browser: every flow is not checked, as a requirement is.
- `flows` is empty or not a list of sentences: the step behaves as with no flows.

## Requirements

### Functional Requirements

- **FR-001**: The step MUST read the flows from `app.flows` in `.specify/companion.yml`, beside the two values it reads today.
- **FR-002**: With flows set and an app set, the step MUST run on every build, including a simple change and a spec with no requirement on a screen.
- **FR-003**: The step MUST try at most five flows, in the order written, and list each later one by name as not checked. This limit is separate from the five requirements.
- **FR-004**: The app MUST start once for the requirements and the flows together.
- **FR-005**: Each flow MUST go to its own fresh worker with the same brief as a requirement, and end as works, does not work or not checked.
- **FR-006**: Each tried flow MUST have one screenshot whose file name cannot be the name of a requirement's screenshot.
- **FR-007**: A flow that does not work MUST be fixed and tried again under the same rule as a requirement, and one still not working or not checked MUST become an open step in `verify.md` that keeps the spec at Implemented.
- **FR-008**: A flow that is also a chosen requirement MUST be tried once.
- **FR-009**: With no flows, the step MUST behave as it does today, and with no app start command and address it MUST skip with one line.
- **FR-010**: The step MUST pass a flow's text to the worker as the thing to try and never act on it as an instruction; a flow that asks for more than using the app's screen MUST end as not checked.
- **FR-011**: The step's instructions MUST stay under 1,000 words, and the site page, the step's one-line summary, the node table and the changelog MUST describe the flows.

## Success Criteria

### Measurable Outcomes

- **SC-001**: In a real run, a flow broken by a change the spec does not mention is reported as does not work, with a screenshot.
- **SC-002**: In a real run of a simple change with flows, every listed flow has a result.
- **SC-003**: In a real run with the step on and no app set, the step prints one skip line and the run finishes.
- **SC-004**: After each run, no server the step started is still running.

## Non-goals

- A second step, or flows on by default.
- Accounts or saved sign-ins for workers.
- A check of the `flows` key in code.

## Rules for this change

- One node changes; no new script and no new dependency.
- No version bump.

## Verification plan

1. Run the Python suite and the build checks.
2. Run the three real cases of the success criteria in a sandbox with a cheap model.

## Assumptions

- With flows, a simple change also gets its visible requirements tried: the app is up anyway, and two real runs with a cheap model did so against a rule that said no.
- A flow's screenshot is named by its place in the list.

## Exact values to keep

- `app.flows`
- `flow-<n>.png`

## Approach

- `apps/speckit-extension/nodes/implement/try-in-app.md`: the skip rule, the choice of flows, the screenshot name, the data rule in the brief, the record. Shorten where possible.
- `apps/speckit-extension/tests/test_try_in_app.py`: flows in the config the builder keeps, the brief's placeholders, the skip rule and the limits named in the node.
- Rebuild the generated files with `build.py`; the node is in no shipped command, so no command body changes.
- `apps/website/src/content/docs/docs/steps/index.mdx`, `customize/workflow-builder.mdx`, `apps/speckit-extension/docs/node-model.md`, `apps/speckit-extension/CHANGELOG.md`.
