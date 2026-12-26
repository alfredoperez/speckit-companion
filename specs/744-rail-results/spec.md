# The rail says how each page came out

**Source**: #1225

## User Scenarios & Testing

### User Story 1 - See a failed test without opening it (Priority: P1)

A person opens a bug and reads in the left rail, the header chip and the timeline that its test failed.

**Why this priority**: a green check on a failed test is untrue.

**Independent Test**: open a bug whose test failed and read the three marks.

**Acceptance Scenarios**:

1. **Given** a failed test, **When** the bug opens, **Then** Test has a red cross in the rail and in the timeline, and the chip is red.
2. **Given** a partial test or fix, or a decision that needs clarification, **When** the page opens, **Then** that page has an amber minus.
3. **Given** a verified bug or a "go" idea, **When** it opens, **Then** it looks as it did.

### Edge Cases

- A page that is not written has an empty ring and a greyed name.
- A written test whose result can't be read counts as written: a check.
- An old fix or test keeps the timeline's empty ring, because the step is open again.

## Requirements

- **FR-001**: The rail MUST show a cross for a failed result, a minus for a partial one or a decision waiting on answers, and a check for any other written page.
- **FR-002**: The header chip MUST be red for a failed result and MUST NOT be green for one.
- **FR-003**: The Bug story's timeline MUST use the rail's marks.
- **FR-004**: The marks MUST differ by shape and MUST be named for a screen reader.

## Success Criteria

- **SC-001**: No page whose result is failed or partial shows a check.

## Non-goals

- The words on the chip and in the timeline.

## Change-level rules

- A spec's rail does not change.

## Verification plan

- One test per result, and pictures of the Bug and Idea stories.

## Assumptions

- A fix that was not applied shows the minus: a check would say it was fixed.
- Invalid and Kill take a neutral chip: they are finished calls, not good news.

## Approach

The host reads each report's result and sends `results` with the page. The rail, the chip and the timeline read it.
