# Show a roadmap's slices together

**Source**: #1149

## User Scenarios & Testing

### User Story 1 - See a split change as one piece of work (Priority: P1)

A person opens the parent or any slice and sees every slice with its status, and finds them together in the Specs list.

**Why this priority**: each slice looks like an unrelated spec.

**Independent Test**: open a parent with three slices.

**Acceptance Scenarios**:

1. **Given** a parent with slices, **When** its Overview opens, **Then** a Roadmap card lists each slice with its status.
2. **Given** the card, **When** a slice is pressed, **Then** that spec opens.
3. **Given** the Specs list, **When** it shows a parent, **Then** its slices sit under it.
4. **Given** the Copilot board or the Claude Code mod, **When** the spec is open, **Then** the same slices show.
5. **Given** a spec with no parent and no slices, **When** it opens, **Then** it looks as it did.

### Edge Cases

- Two specs that name each other as parent both stay in the list.
- A parent waits in Active until its last slice is done.
- A slice whose parent is filtered out shows on its own.

## Requirements

### Functional Requirements

- **FR-001**: The Overview MUST list a change's slices in build order with their status
- **FR-002**: The Specs list MUST nest slices under their parent
- **FR-003**: The mod MUST show the same slices
- **FR-004**: The board MUST show the same card

## Success Criteria

- **SC-001**: No slice is hidden in a closed group while it still has work.

## Non-goals

- Changing the order of slices

## Change-level rules

- A slice is never split again

## Verification plan

- Open a parent with slices and press one

## Assumptions

- The folder number is the build order

## Approach

- Read parent in the lineage core every surface shares, and draw one card
