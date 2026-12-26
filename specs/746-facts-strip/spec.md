# A strip of facts opens every bug and idea document

**Source**: #1219

## User Scenarios & Testing

### User Story 1 - Learn how a document came out from its first line (Priority: P1)

A person opens any of the eight documents and reads its verdict, size and date on one line.

**Why this priority**: five bullets to learn "valid, high severity" is too many.

**Independent Test**: open each document of one bug and one idea.

**Acceptance Scenarios**:

1. **Given** an assessment, **When** it opens, **Then** the strip shows a dot with the verdict, bars with the severity, and the date, source and slug in small type.
2. **Given** a value that is not on the known list, **When** the strip draws, **Then** the word shows as written with no mark.
3. **Given** a document with no verdict line, **When** it opens, **Then** the strip leaves it out.

### Edge Cases

- A line that says more than its value keeps the rest as a short note.
- A line still waiting on an answer stays under the strip with its Answer button.
- A line the viewer does not know is shown in small type, with its label.

## Requirements

- **FR-001**: Each of the eight documents MUST open with one strip read from the bullets under its title, and those bullets MUST be gone.
- **FR-002**: Severity, confidence and appetite MUST be level bars, and only Critical MUST be red.
- **FR-003**: Outcomes MUST be a dot with a word, and green MUST mean a good outcome.
- **FR-004**: The strip MUST NOT print anything the document does not say.
- **FR-005**: Under 560px the strip MUST wrap with the marks together on the first line.

## Success Criteria

- **SC-001**: All eight sample documents open with the drawn strip.

## Non-goals

- The Bug story's own line of facts.

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- One test per document, one per odd value, and pictures of all eight.

## Assumptions

- The Decision page gets the strip too, above its first sentence.

## Approach

The extension already turns the bullets into one line before the document is drawn. That line becomes the strip, and one table holds the mark of every known value.
