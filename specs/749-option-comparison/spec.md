# Compare an idea's options before reading each one

**Source**: #1222

## User Scenarios & Testing

### User Story 1 - Weigh the options at a glance (Priority: P1)

A person opens an idea's Concept and sees each option's name and size side by side, with the recommended one marked.

**Why this priority**: comparing meant scrolling up and down between lists.

**Independent Test**: open a Concept with three options at 1180px and at 420px.

**Acceptance Scenarios**:

1. **Given** two or more options, **When** the Concept opens, **Then** a strip lists each option's name and size.
2. **Given** a header that names the recommended option, **When** it draws, **Then** that option is marked in the strip and on its card.
3. **Given** "Wins: … Sacrifices: …" in one bullet, **When** the card draws, **Then** the two stand side by side.
4. **Given** an Assessment with a preferred change and alternatives, **When** it opens, **Then** each is a card.

### Edge Cases

- No recommended option, or one that matches no option: nothing is marked.
- A size that is not on the list shows on the card, not in the strip.
- An option that holds code, a table or a list two levels down leaves the section as written.

## Requirements

- **FR-001**: A Concept with two or more options MUST open them with a compare strip.
- **FR-002**: Only the option the header names MUST be marked.
- **FR-003**: Each option MUST have a card with its wins beside its sacrifices, stacked when narrow.
- **FR-004**: An Assessment's preferred change and alternatives MUST use the same cards.
- **FR-005**: An option MUST NOT lose a word.

## Success Criteria

- **SC-001**: Nothing on the Concept scrolls sideways at 420px.

## Non-goals

- The recommendation under the options.

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- Tests that render the sample documents, and pictures at both widths.

## Assumptions

- The header's "Recommended option" is the only place that names it.

## Approach

The options are read from their headings and bullets. A section that holds more than a card can show stays as written.
