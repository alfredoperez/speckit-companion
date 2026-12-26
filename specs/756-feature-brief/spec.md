# Feature Specification: Feature brief

**Source**: #1230

## What changes

A reader who opens a spec learns what the feature is before the stories. The page opens with what changes, then the request in two lines, and a press shows all of it.

## User Scenarios & Testing

### User Story 1 - Know what the feature is at once (Priority: P1)

A reader opens a spec and reads what changes and what was asked, then the stories by title.

**Why this priority**: The page opened with counts, so a reader worked the feature out from its stories.

**Independent Test**: Open a Companion spec and a plain Spec Kit spec side by side.

**Acceptance Scenarios**:

1. **Given** a spec with opening sentences, **When** it opens, **Then** they come first under the title.
2. **Given** a request of several lines without quotes, **When** the spec opens, **Then** no line of it is loose on the page.
3. **Given** a long request, **When** "Show the full request" is pressed, **Then** all of it shows with its formatting.

### Edge Cases

- No request in the document or the record: the page shows none and says nothing about it.
- A short request shows whole, with nothing to press.
- A request whose quote never closes is read like one without quotes.

## Requirements

### Functional Requirements

- **FR-001**: Opening sentences MUST come first, the request second, the stories third.
- **FR-002**: The document's own request MUST win over the one in the record.
- **FR-003**: A header label, such as a source, MUST still show.
- **FR-004**: The counts line and the repeated first sentence of each story MUST be gone.
- **FR-005**: The Overview MUST draw the request the same way.

## Success Criteria

- **SC-001**: The page holds at 372px and in dark.

## Non-goals

- Writing opening sentences for a spec that has none.

## Verification plan

- Draw a Companion spec, a plain Spec Kit spec and the Overview, wide, narrow and dark, closed and open.

## Assumptions

- The request is drawn by one function, so the two pages cannot differ.

## Approach

- One function draws the request for both pages, from the block parser the report pages already use, now in the package.
