# Feature Specification: Checklists count in a Companion run

**Source**: #1158

## User Scenarios & Testing

### User Story 1 - Tick an item in the viewer (Priority: P1)

Someone reads a checklist beside the spec and ticks what holds. The file keeps the tick.

**Why this priority**: the boxes were drawn as text.

**Independent Test**: tick an item and read the file.

**Acceptance Scenarios**:

1. **Given** an open item, **When** it is ticked in the viewer, **Then** the file has `[x]` on that line.

### User Story 2 - Implement asks before it builds (Priority: P2)

Someone starts implement with open items and is asked first.

**Why this priority**: implement never read the checklists.

**Independent Test**: start implement with an open item.

**Acceptance Scenarios**:

1. **Given** open items, **When** implement starts, **Then** it shows the counts and asks before any code.
2. **Given** open items in Auto, **When** implement starts, **Then** it goes on and records them as a concern.
3. **Given** no checklist, **When** implement starts, **Then** nothing is different.

### Edge Cases

- The same item text in two groups ticks its own line.
- A spec in another worktree is read only, so a tick goes back.

## Requirements

- **FR-001**: A checklist item MUST be a box a person can tick, and the file MUST change.
- **FR-002**: Implement MUST show the open items and ask before it builds.
- **FR-003**: In Auto and in a workflow run, implement MUST go on and record the open items as a concern.
- **FR-004**: The Checklist button MUST say it checks the requirements.

## Success Criteria

- **SC-001**: Every item of a checklist can be ticked by mouse and by keyboard.

## Non-goals

- Ticking on the Copilot board, which edits no boxes

## Change-level rules

None.

## Verification plan

Open a checklist in the viewer, tick an item, read the file. Then start implement with one item open.

## Assumptions

None.

## Approach

- The checklist cards use a real box that carries its line, saved by the message tasks already use
- Implement reads the checklists right after it loads the documents
