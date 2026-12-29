# Feature Specification: Try the requirements in the running app

**Source**: #1330

## What changes

You can turn on a step that opens your app after the build and tries each requirement a person can see on a screen. A button that does nothing is caught and fixed before the run ends, and you get a screenshot of each requirement it tried.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A dead button is caught (Priority: P1)

A developer turns the step on and names how the app starts. After the build, the run opens the app and tries the visible requirements. A button that does nothing is reported, fixed in the code and tried again.

**Why this priority**: green tests do not prove that a feature works, and this is the gap the step closes.

**Independent Test**: build a small web app with one button that does nothing, turn the step on, and see the run report it with a screenshot.

**Acceptance Scenarios**:

1. **Given** the step is on and the app starts, **When** a requirement works on the screen, **Then** it is recorded as works, with a screenshot in the spec's folder.
2. **Given** a button does nothing, **When** its requirement is tried, **Then** the result is does not work, the code is fixed and the requirement is tried again.
3. **Given** seven requirements of which six show on a screen, **When** the step runs, **Then** five are tried and the other two are listed by name as not checked.

---

### User Story 2 - No app, no false proof (Priority: P1)

The start command is broken, or the machine has no browser. The run says what it could not check, goes on, and leaves the spec open for a person.

**Why this priority**: a check that hangs or claims proof it does not have is worse than no check.

**Independent Test**: break the start command, run implement, and see the run finish with the spec at `implemented`.

**Acceptance Scenarios**:

1. **Given** a start command that fails, **When** the step runs, **Then** each chosen requirement is not checked, with the reason, and the spec stays at `implemented`.
2. **Given** no browser tool, **When** the step runs, **Then** the result is the same and the app is not left running.
3. **Given** the app never answers, **When** the time limit passes, **Then** the step gives up and stops what it started.

---

### User Story 3 - Projects without an app are left alone (Priority: P2)

A library or a command line tool turns the step on by accident, or shares a workflow that has it. The step says in one line that it was skipped.

**Why this priority**: a shared workflow must not break a project that has no screen.

**Independent Test**: turn the step on with no start command and see one line and a normal finish.

**Acceptance Scenarios**:

1. **Given** no start command in the project's file, **When** the step runs, **Then** it prints one line and the spec can still complete.
2. **Given** a change sized simple, **When** implement runs, **Then** the step is skipped.

### Edge Cases

- A server already answers at the address: it is used and never stopped. When it cannot be shown to run this project's code, the requirements are not checked.
- The start command ends early or never answers: the step gives up, shows the end of the app's output and leaves nothing running.
- The session dies halfway: the app is stopped by its own time limit.
- The address points to another machine: refused, so nobody clicks around in a live site.
- A requirement still fails after the fixes: it stays open for a person.
- The spec already has a hand check list: the unchecked requirements are added to it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The step MUST be off in every shipped workflow, and the existing requirements check MUST stay as it is.
- **FR-002**: A project MUST be able to name its start command and address once, in its own Companion file, in a place other steps can read.
- **FR-003**: With no start command the step MUST be skipped with one line that says so, and at simple size it MUST be skipped.
- **FR-004**: The step MUST try only requirements a person can see on a screen, one worker each and five at most, and MUST list every other requirement by name as not checked.
- **FR-005**: A worker MUST get only the requirement as written, the app's address and where to save its screenshot.
- **FR-006**: Each tried requirement MUST end as works, does not work or not checked, with one screenshot in the spec's folder when the screen was reached.
- **FR-007**: A requirement that does not work MUST be fixed in the code and tried again, and one that still fails MUST stay open for a person.
- **FR-008**: When the app does not start or no browser is available, each chosen requirement MUST be marked not checked with the reason, and the spec MUST stay at `implemented`.
- **FR-009**: Starting the app MUST end within a time limit, and the app the step started MUST be stopped when the step ends, when it fails and when the session dies.
- **FR-010**: A server that was already running MUST never be stopped.
- **FR-011**: The start command MUST be as visible to the person as any other command the project adds to the pipeline, and the address MUST be on this machine.
- **FR-012**: The Workflow Builder MUST offer the step under implement with a name and a one-sentence summary.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a real run on a small web app with one dead button, the step reports it and saves a screenshot of it.
- **SC-002**: In a real run with a broken start command, the run finishes, claims no result and leaves the spec at `implemented`.
- **SC-003**: After either run, nothing the step started is still running.

## Non-goals

- A before and after check for a bug fix (idea 3 of the issue).
- Changing what the existing requirements check receives (idea 2).
- Installing a browser or a browser tool.
- Apps that are not opened by an address: desktop, mobile, editor extensions.

## Rules for this change

- No new dependency.
- No version bump.

## Verification plan

1. Build a sandbox web app, turn the step on and run a small feature with a planted dead button.
2. Break the start command and run again.
3. Check that no process is left at the app's address.

## Assumptions

- The address is required with the start command; without it the step is skipped like a missing command.
- A requirement that fails gets at most two rounds of fixes.
- Requirements left out because nobody can see them do not hold the spec open; the ones the step chose and could not check do.
- An app gets seventy-five seconds to answer and thirty minutes to live.

## Exact values to keep

- `.specify/companion.yml`
- `implemented`, `completed`
- `works`, `does not work`, `not checked`
