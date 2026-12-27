# The Workflow Builder and Project setup can be read and named

**Source**: #1290, second table

## User Scenarios & Testing

### User Story 1 - Read and press everything (Priority: P2)

A person reads the small grey text, hears the words that are on a button, and hits an add button.

**Why this priority**: a pale word or a wrong name keeps someone out, and no work is lost.

**Independent Test**: scan the builder stories with axe in the stories' palette and in VS Code's own dark and light colours.

**Acceptance Scenarios**:

1. **Given** a light or dark theme, **When** a page of the builder opens, **Then** its text has a contrast of 4.5 to 1.
2. **Given** a screen reader, **When** a button has the focus, **Then** its name holds the words on it.
3. **Given** two add buttons that stand close, **When** one is pressed, **Then** each is 24 pixels high and none covers a hook.

### Edge Cases

- A card being dragged stays dimmed until it is dropped.
- The mark of a node's kind keeps its three strengths.

## Requirements

- **FR-001**: Text MUST NOT be dimmed under 4.5 to 1 by our own styles.
- **FR-002**: A button's spoken name MUST hold its visible words.
- **FR-003**: Add buttons MUST be at least 24 pixels high.

## Success Criteria

- **SC-001**: The scan reports nothing critical or serious except a dragged card and the stories' stand-ins for VS Code's own parts.

## Non-goals

- The spec pages, which are the first table of the same issue

## Change-level rules

- None

## Verification plan

- The scan before and after, the builder's tests, and pictures.

## Assumptions

- None
