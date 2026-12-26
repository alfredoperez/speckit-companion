# Feature Specification: Section headings with a count

**Source**: #1231

## User Scenarios & Testing

### User Story 1 - Find a section by its heading (Priority: P1)

A reader scrolling a spec for Requirements sees a heading as large as "Non-goals", with the number of rows beside it.

**Why this priority**: The main sections had the smallest headings on the page.

**Independent Test**: Open a spec and compare "Requirements" with "Non-goals".

**Acceptance Scenarios**:

1. **Given** a spec with nine requirements, **When** it is drawn, **Then** a level 2 heading reads "Requirements" and is followed by 9.
2. **Given** a plan with a constitution check, **When** it is drawn, **Then** "Constitution check" is a level 2 heading above its card.

### User Story 2 - Read only what the file says (Priority: P1)

A reader sees no id the document does not have and no count that says nothing.

**Why this priority**: "EC-1" and "0 withdrawn" look like content and are not.

**Independent Test**: Draw a spec whose edge cases have no ids and whose criteria all stand.

**Acceptance Scenarios**:

1. **Given** an edge case with no id, **When** it is drawn, **Then** its row shows a mark, not an id.
2. **Given** an edge case that opens with its own id, **When** it is drawn, **Then** the row shows that id.
3. **Given** four criteria and none withdrawn, **When** the section is drawn, **Then** the heading says "4" and no more.

### Edge Cases

- A tail that covers every row is no news either, so it is left out.
- A plan whose file tree sits under a subheading keeps that subheading and shows the counts on the card.

## Requirements

### Functional Requirements

- **FR-001**: Requirements, Edge cases, Success criteria, Key entities, Assumptions, User stories, Clarifications and the plan's component sections MUST open with a level 2 heading.
- **FR-002**: The count MUST follow the heading at its size, in regular weight and body ink.
- **FR-003**: A tail MUST show only when it covers some rows and not all. A failed gate, an open fact and a missing reason always show.
- **FR-004**: A row whose document gives no id MUST show no id.
- **FR-005**: The outline MUST list the same headings, once each.
- **FR-006**: The Tasks page MUST NOT print the task total twice above the list.

## Success Criteria

- **SC-001**: No main section label is smaller than the plain headings beside it.

## Non-goals

- The gate line, the open-work strip and the other parts that wait for a drawing.

## Change-level rules

- None.

## Verification plan

- Draw one real spec, plan, task list and research page in light, dark and narrow.

## Assumptions

- "User stories" replaces the template's "User Scenarios & Testing" title when the story list follows it, as drawn.

## Approach

- One `sectionHeading` builder in the ledger primitives, used by the spec, plan and research renderers.
- Edge cases and assumptions read any id the bullet opens with and get none otherwise.
