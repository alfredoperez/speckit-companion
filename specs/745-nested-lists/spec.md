# Nested lists keep their levels

**Source**: #1228

## User Scenarios & Testing

### User Story 1 - Read which items belong to which label (Priority: P1)

A person reads an idea's Concept and sees the rabbit holes indented under "Rabbit holes:".

**Why this priority**: a flat list hides what belongs to what.

**Independent Test**: open a Concept whose label holds its own items.

**Acceptance Scenarios**:

1. **Given** items two spaces deeper, **When** the page draws, **Then** they sit inside the item above, to three levels and more.
2. **Given** a numbered list inside a bullet, **When** the page draws, **Then** it keeps its numbers and its level.
3. **Given** a flat list, **When** the page draws, **Then** it looks as it did.

### Edge Cases

- A blank line before a deeper item does not end the list.
- A tab counts as an indent.
- A task's sub-items keep the layout they have in a task list, and a list with levels ends where a task starts.

## Requirements

- **FR-001**: An item indented at least two columns past the open list MUST nest in the item above.
- **FR-002**: Numbering MUST carry on after a nested list, and after a code block as today.
- **FR-003**: The comment button MUST show only on the item under the pointer.

## Success Criteria

- **SC-001**: Every nested item in the sample reports sits under its parent.

## Non-goals

- Code blocks and tables inside a list item.

## Change-level rules

- None.

## Verification plan

- One test per case, and a picture of the Concept page.

## Assumptions

- Two spaces are enough under a number too, as people write them that way.

## Approach

The renderer keeps a stack of open lists in place of one flag, and opens a nested list inside the last item.
