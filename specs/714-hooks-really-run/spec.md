# Feature Specification: Extension hooks really run

**Source**: #1160

## User Scenarios & Testing

### User Story 1 - A required hook runs (Priority: P1)

A team registers a required hook on a step. It runs and finishes before the step goes on, on a small change too.

**Why this priority**: a small change skipped the hooks on plan and tasks without a word.

**Independent Test**: register required hooks that write a log, run Auto on a small request, read the log.

**Acceptance Scenarios**:

1. **Given** required hooks on plan and tasks, **When** a small change folds both steps, **Then** the hooks run around the fold.
2. **Given** optional hooks there, **When** a small change folds both steps, **Then** one line says they were skipped.

### User Story 2 - The commit offer comes at the end (Priority: P2)

Someone has an optional commit hook after implement. The offer appears once the build is finished.

**Why this priority**: when converge ran in another session the offer was lost.

**Independent Test**: finish implement, run converge in a new session, read the end of the answer.

**Acceptance Scenarios**:

1. **Given** implement ended in one session, **When** converge completes the spec in another, **Then** the offer appears there.

### Edge Cases

- A hook that fails or can't run is named in one line, and the step goes on.
- A plain Spec Kit run already makes its own offer, so it gets no second one.

## Requirements

- **FR-001**: A required hook MUST be run and waited for, and one that fails MUST be named.
- **FR-002**: On a small change, the required hooks of plan and tasks MUST run, and the optional ones MUST be named as skipped.
- **FR-003**: The optional hooks after implement MUST be offered when converge completes the spec, in any session, once.

## Success Criteria

- **SC-001**: In a run on a small change, every required hook leaves its line in the log.

## Non-goals

None.

## Change-level rules

None.

## Verification plan

Run Auto with a small test extension that logs each hook, then run converge alone in a new session.

## Assumptions

None.

## Approach

- The hook reference says to run and wait, what a folded step does, and who makes the held offers
- Specify runs the folded steps' hooks; the command after converge makes the offers
