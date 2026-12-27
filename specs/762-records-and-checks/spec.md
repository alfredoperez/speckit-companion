# Records and checks that said something untrue

**Source**: #1282

## User Scenarios & Testing

### User Story 1 - Trust what the record and the doctor say (Priority: P1)

A person reads a status, a risk, a count or a doctor line and it matches what happened.

**Why this priority**: each fault sends the person to a wrong next step.

**Independent Test**: repeat each case below on a throwaway project.

**Acceptance Scenarios**:

1. **Given** a run, **When** it records a status that does not exist, **Then** the write is refused and the real ones are listed.
2. **Given** a project in one folder of a larger repo, **When** the risk is computed, **Then** only that folder's changes count.
3. **Given** a template override that was deleted, **When** the doctor runs, **Then** it names the built copy that runs still follow.
4. **Given** a converge that ran and left the spec open, **When** the doctor runs, **Then** it says converge ran and what holds the spec open.
5. **Given** a completed spec with one old open task, **When** converge adds two, **Then** the note says two.
6. **Given** specs that live in a subfolder, **When** only a spec file changes, **Then** the checks stay up to date.
7. **Given** a project whose git ignores the assistant's command folder, **When** a spec starts in its own worktree, **Then** the Spec Kit commands are there too.

### Edge Cases

- A built copy that `companion.yml` or another extension still asks for is not named.
- A file the new worktree already has is never overwritten.
- A converge with no recorded start cannot say which tasks are new, so the note does not claim it.

## Requirements

- **FR-001**: The writer MUST refuse a status that is not in the list, and print the list.
- **FR-002**: Risk MUST count the project's own files and read the project's own `companion.yml`.
- **FR-003**: The doctor MUST name a built template whose override is gone.
- **FR-004**: The doctor MUST tell a converge that ran from one that did not.
- **FR-005**: The note after completion MUST count only the tasks converge added.
- **FR-006**: A change to a spec's own files MUST NOT make its checks out of date.
- **FR-007**: A spec started in its own worktree MUST have the Spec Kit commands git ignores.

## Success Criteria

- **SC-001**: One test per fault fails before the change and passes after it.

## Non-goals

- Removing the built copy without a rebuild
- Repairing a made-up status that is already in a record

## Change-level rules

- None

## Verification plan

- Run the related Python and viewer tests.

## Assumptions

- The project is the nearest folder above the spec that holds `.specify`.

## Approach

- Fix each fact where it is computed: the writer, the risk, two doctor checks, the freshness count and the worktree setup.
