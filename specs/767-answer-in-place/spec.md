# Answer a question where you read it

**Source**: #1271

## User Scenarios & Testing

### User Story 1 - Write the answer in the row (Priority: P1)

A person presses Answer, Overrule, Fail or Skip and writes in a box under that row.

**Why this priority**: a box at the top of the window hides which question it is about.

**Independent Test**: press each of the four and look where the box opens.

**Acceptance Scenarios**:

1. **Given** a row, **When** its button is pressed, **Then** the box opens in the row and has the keyboard.
2. **Given** an open box, **When** Escape is pressed, **Then** the box closes, nothing is sent and the row is as before.
3. **Given** typed words, **When** the page is drawn again, **Then** the box is open with the same words.

### User Story 2 - Find and answer every open question (Priority: P2)

Each question that waits for a person has an Answer, and an answered one says so.

**Why this priority**: a decision that can't be answered stays blocked.

**Independent Test**: open an idea whose blocking questions carry no marker.

**Acceptance Scenarios**:

1. **Given** a blocking question without a marker, **When** the decision opens, **Then** it has an Answer.
2. **Given** a spec named after its folder, **When** it opens, **Then** its open questions are counted.
3. **Given** a sent answer, **When** the page is closed and opened, **Then** the answer still shows as sent.

### Edge Cases

- A list marks some questions as open: its other lines get an Answer only when they end in a question mark.
- A sent answer never reached the document: the page offers Answer again, and after a day it asks as if new.
- A page is read-only: the buttons open nothing.

## Requirements

- **FR-001**: The text box MUST open in the row it belongs to.
- **FR-002**: Typed words MUST survive a page that is drawn again.
- **FR-003**: Every question that blocks a decision MUST have an Answer.
- **FR-004**: Open questions MUST be found under either name of the spec file.
- **FR-005**: A sent answer MUST read as sent after the page is opened again.

## Success Criteria

- **SC-001**: No answer on a page asks for its text anywhere but in its row.

## Non-goals

- The Copilot board's own pages

## Change-level rules

- None

## Verification plan

- One failing test first for each requirement, and pictures of the open box.

## Assumptions

- A document that still asks a day after the answer was sent never got it.

## Approach

- The box of the bug and idea pages opens for these four buttons too, and the choice is sent together with its words.
- What is typed is kept in the panel's own state, which outlives a reload of the page.
