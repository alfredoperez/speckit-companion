# The footer offers only what works, once, in one place

**Source**: #1272

## User Scenarios & Testing

### User Story 1 - Press only what works (Priority: P1)

A person reads the footer and every button in it does its job at that moment.

**Why this priority**: a second Regenerate on a running step makes two runs write the same files.

**Independent Test**: open a spec while a step runs, then after it, wide and narrow.

**Acceptance Scenarios**:

1. **Given** a step runs, **When** the footer draws, **Then** Regenerate waits and the footer says why.
2. **Given** the running step went quiet, **When** the footer draws, **Then** Regenerate works again.
3. **Given** a narrow pane, **When** Regenerate is picked from the menu, **Then** the same form opens as in a wide one.
4. **Given** an archived spec, **When** it opens, **Then** nothing on it changes the spec or sends work, except Reactivate.
5. **Given** a comment is added, **When** Refine appears, **Then** the main button stays where it was.

### Edge Cases

- The form is open when a step starts: it closes.

## Requirements

- **FR-001**: Regenerate MUST wait while its step runs, unless the step went quiet.
- **FR-002**: A narrow pane MUST offer what a wide one does.
- **FR-003**: An archived spec MUST be read-only.
- **FR-004**: The footer MUST name the next step once, on its button.
- **FR-005**: The main button MUST stay last when Refine appears.

## Success Criteria

- **SC-001**: No label shows twice in the footer.

## Non-goals

- The board's buttons

## Change-level rules

- None

## Verification plan

- A test for each requirement, and pictures of the footer.

## Assumptions

- The bug and idea pages follow the same rule about naming the next step once.

## Approach

- Refine is a part of the footer that reads the pending comments, in place of a button added to the page by hand.
- The host marks an archived spec read-only, so every rule for read-only pages holds.
