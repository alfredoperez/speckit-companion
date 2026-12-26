# Feature Specification: Skip converge when the requirements check is clean

**Source**: #1162

## User Scenarios & Testing

### User Story 1 - A clean check finishes the spec (Priority: P1)

Implement's requirements check finds nothing, and the spec is completed there.

**Why this priority**: converge asked the same question again after every build.

**Independent Test**: close implement with a clean check and read the status.

**Acceptance Scenarios**:

1. **Given** the check ran and found nothing, **When** implement closes, **Then** the spec is completed and converge is skipped.
2. **Given** the check found something, or did not run, **When** implement closes, **Then** the spec stays at implemented and converge runs.

### User Story 2 - Wording does not hold a spec open (Priority: P2)

Converge finds that the plan lacks a sentence. It becomes a note and the spec completes.

**Why this priority**: one missing sentence kept a spec open.

**Independent Test**: converge a spec whose code is right and whose plan lacks a line.

**Acceptance Scenarios**:

1. **Given** a finding that is only something to write down, **When** converge ends, **Then** it is a note and the spec completes.
2. **Given** code nobody asked for, **When** converge finds it, **Then** it asks to remove or keep it, and in Auto it is removed.

### Edge Cases

- An open task or an open check by hand still keeps the spec at implemented.
- A check that ran but did not say what it found counts as not clean.

## Requirements

- **FR-001**: The spec MUST complete at implement's close when the requirements check ran and its first answer found nothing.
- **FR-002**: Converge MUST run when the check did not run or found something.
- **FR-003**: A finding that is only something to write down MUST become a note.
- **FR-004**: Code nobody asked for MUST get a question, and in Auto MUST be removed.
- **FR-005**: The docs, the Auto prompt and the step MUST name the same number of rounds.
- **FR-006**: A constitution row MUST NOT start with the period after its verdict.

## Success Criteria

- **SC-001**: A build with a clean check runs one check, not two.

## Non-goals

None.

## Change-level rules

- The Converge button stays, for running it anyway.

## Verification plan

Run Auto on a change of normal size and read when the spec completes.

## Assumptions

None.

## Approach

- The script completes the spec when implement closes and the recorded check found nothing
- One reference file says what converge does with wording and with unasked code
