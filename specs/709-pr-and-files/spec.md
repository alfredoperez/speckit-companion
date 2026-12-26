# Show the pull request and the files a run touched

**Source**: #1157

## User Scenarios & Testing

### User Story 1 - See what a finished run produced (Priority: P1)

A person opens a finished spec and wants to reach its pull request and see which files changed.

**Why this priority**: it is the whole request.

**Independent Test**: open a spec whose tasks recorded files and whose record names a pull request.

**Acceptance Scenarios**:

1. **Given** a run that opened a pull request, **When** the spec is opened, **Then** the header links it with its number.
2. **Given** tasks that recorded files, **When** the run log is opened, **Then** Files touched lists each file once.
3. **Given** a spec with neither, **When** it is opened, **Then** it looks as it did before.

### Edge Cases

- An older record that kept its own list of files still shows it.
- An address that is not a web page is never linked.

## Requirements

### Functional Requirements

- **FR-001**: A run that opens a pull request MUST record its address, and the viewer MUST link it.
- **FR-002**: Files touched MUST list the files the tasks recorded, each once.
- **FR-003**: A spec with neither MUST look as it does today.
- **FR-004**: The Copilot board MUST show the same pull request and files.

## Success Criteria

- **SC-001**: A finished spec with one recorded pull request shows one link to it in every viewer that has a header.

## Non-goals

- Finding a pull request the run did not record.

## Change-level rules

- No second copy of the file list in the record.

## Verification plan

- Unit tests on the derivation and on the board's Overview.

## Assumptions

- The writer's `--set prUrl=` is the way to record the address; it needs no new flag.

## Approach

- Derive the files from `task_summaries` and the number from the address in `packages/viewer/src/core/stateDerivation.ts`.
- Tell the implement step to record the address once the pull request is open.
- Link it in the board's header; drop the `progress` field nothing writes.
