# Small faults in the VS Code app

**Source**: #1273

## User Scenarios & Testing

### User Story 1 - See and trust the small things (Priority: P2)

A message stays its full time, the builder respects reduced motion, and a team's own bundle catalog is read.

**Why this priority**: each one is small, and none loses work.

**Independent Test**: show two messages in a row, jump to a lane with reduced motion on, and name a local bundle catalog.

**Acceptance Scenarios**:

1. **Given** a message is on screen, **When** a second one comes, **Then** the second stays for its own full time.
2. **Given** reduced motion, **When** the builder shows a lane, **Then** it jumps there without gliding.
3. **Given** a bundle catalog in a file, **When** Project Setup lists bundles, **Then** its bundles and those after it can be added.

### Edge Cases

- A catalog at a plain `http` address is still refused.
- A second message comes while the first one fades.

## Requirements

- **FR-001**: Each message MUST stay for its full time.
- **FR-002**: The builder MUST respect reduced motion.
- **FR-003**: A bundle catalog in a file MUST be read, as Spec Kit reads it.
- **FR-004**: The unused `refineLine` message MUST be gone.

## Success Criteria

- **SC-001**: No code path is left for a message nothing sends.

## Non-goals

- Local files for the other catalogs, which Spec Kit refuses

## Change-level rules

- None

## Verification plan

- One failing test first for the messages and for the catalog.

## Assumptions

- A path that is not absolute counts from the project, where Spec Kit runs.

## Approach

- Each fault is fixed where it is; nothing is shared between them.
