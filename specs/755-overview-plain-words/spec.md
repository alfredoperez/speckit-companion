# The Overview says it in plain words, once

**Source**: #1235

## What changes

Someone who opens a finished spec's Overview reads plain words, one heading a section and one name for each thing. Long lists show a few rows and a count, and a warning colour marks a warning.

## User Scenarios & Testing

### User Story 1 - Understand the Overview without knowing the tool (Priority: P1)

A reader who did not build the tool opens the Overview and follows every word on it.

**Why this priority**: It is the first page a reader opens.

**Independent Test**: Open a finished run's Overview and read it top to bottom.

**Acceptance Scenarios**:

1. **Given** a finished run, **When** the Overview opens, **Then** each section has one heading, and the time is said once.
2. **Given** a run that worked in three areas, **When** the Overview opens, **Then** it names the first and says two more are there to open.
3. **Given** nine requirements, **When** the table draws, **Then** all nine show, with no control that hides three.
4. **Given** a requirement with nine tasks, **When** its row draws, **Then** it shows three and "+6".

## Requirements

### Functional Requirements

- **FR-001**: Each Overview section MUST have one heading, and one thing MUST have one name on the page.
- **FR-002**: The page MUST show one active time.
- **FR-003**: A list MUST be cut only when more than three rows would hide, and a long list of tasks cut to three and a count.
- **FR-004**: Colour MUST mean what it says: green for passed, amber for a warning.
- **FR-005**: The Overview MUST start on the documents' left edge, and a path MUST NOT break inside a file name while it fits on a line.

## Success Criteria

- **SC-001**: None of the words the ticket lists is left on the page.

## Non-goals

- The concerns and the check results, which wait for their drawings.
- The request box, which another change redraws.

## Rules for this change

- The Copilot board draws the same sections and has no header strip, so the time stays beside the steps.

## Verification plan

- Compare the pages of the same finished run before and after, light, dark and narrow.

## Approach

Change the words and the small list rules in the shared Overview sections, drop the coloured edges, and hide the header's time while the Overview is open.
