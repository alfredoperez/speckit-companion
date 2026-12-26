# Feature Specification: Split a change too big for one spec

**Source**: #1148

## User Scenarios & Testing

### User Story 1 - A big request becomes a roadmap (Priority: P1)

Someone asks for a whole team product. Specify shows six smaller specs and waits. After a yes there is a roadmap and one draft spec per slice.

**Why this priority**: one huge spec, or splitting it by hand.

**Independent Test**: pick the Roadmap template and ask for something far too big.

**Acceptance Scenarios**:

1. **Given** an oversized request, **When** specify sizes it, **Then** it shows the slices and creates nothing.
2. **Given** the person says yes, with changes, **When** they answer, **Then** a parent folder holds the roadmap and each slice names it.
3. **Given** the person keeps one spec, **When** they answer, **Then** specify goes on with the whole change.

### User Story 2 - Nothing splits by itself (Priority: P2)

A hands-off run notes the slices it saw and goes on with the whole change.

**Why this priority**: nobody would have agreed to the split.

**Independent Test**: run Auto on a request far too big.

**Acceptance Scenarios**:

1. **Given** nobody is watching, **When** the change is oversized, **Then** one spec, and a note with the slices.
2. **Given** the change is not oversized, **When** specify runs, **Then** nothing is different.

### Edge Cases

- A slice is never split again.
- Spec Kit's proposed spec-size extension asks before this step; when it is installed the step does not ask a second time.

## Requirements

- **FR-001**: The step MUST be off unless a project picks its template.
- **FR-002**: Nothing MUST be created before a yes.
- **FR-003**: Each slice MUST be its own spec that names its parent.
- **FR-004**: A hands-off run MUST NOT split a change.
- **FR-005**: A change that is not oversized MUST run as it does today.
- **FR-006**: A project with Spec Kit's own sizing extension MUST NOT be asked twice.

## Success Criteria

- **SC-001**: One oversized request in a throwaway project gave a parent with three linked slices.

## Non-goals

None.

## Change-level rules

- The views of a roadmap are ticket #1149.

## Verification plan

Pick the Roadmap template, build, and ask for something with accounts, sharing, sync and billing.

## Assumptions

None.

## Approach

- An optional step after the size check shows the slices and waits
- One script makes the parent and the slices, and refuses without an answer
