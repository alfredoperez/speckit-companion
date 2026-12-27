# Small faults on the Spec, Bug, Idea and Verify pages

**Source**: #1267

## User Scenarios & Testing

### User Story 1 - Read a finished page (Priority: P1)

A person opens a spec, bug, idea or verify page and nothing on it repeats, runs off the side or loses its shape.

**Why this priority**: each fault is small, and together they make finished work look unfinished.

**Independent Test**: open a one-story spec, a bug fix with a long diff, a nested list, a checklist with no sections and a verify page with two lists.

**Acceptance Scenarios**:

1. **Given** a spec with one story, **When** it opens, **Then** the heading stays and the one-row list is gone.
2. **Given** a long diff line, **When** it draws, **Then** it wraps under its text with its sign in a column of its own.
3. **Given** a list inside a list, **When** it draws, **Then** it keeps its level.
4. **Given** a checklist with no second-level heading, **When** it opens, **Then** it reads as a checklist.
5. **Given** a verify page, **When** it opens, **Then** a result has one word and "Show all" shows once and opens every list.
6. **Given** a Note that wraps, **When** it draws, **Then** every line reads as markdown.

### Edge Cases

- A checklist item that wraps stays one item, and a line under a section heading stays with its section.
- A list or table right after a Note stands outside its box.

## Requirements

- **FR-001**: A list of one story MUST not show.
- **FR-002**: Diff lines MUST wrap with readable signs on every page.
- **FR-003**: Nested lists MUST keep their levels.
- **FR-004**: A checklist MUST read as one whatever its headings.
- **FR-005**: Verify MUST use one word for one result and offer every step once.
- **FR-006**: Every line of a wrapped callout MUST read as markdown, never as HTML.

## Success Criteria

- **SC-001**: Each fault has one test that failed before the fix.

## Approach

Each fix sits in the shared package: one diff drawing for the renderer and the report pages, one list model, one regular expression for the callouts.
