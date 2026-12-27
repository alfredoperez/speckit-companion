# The Overview says when a check failed

**Source**: #1262

## User Scenarios & Testing

### User Story 1 - See a failed check first (Priority: P1)

A person opens a finished run's Overview and sees at once which checks failed, which passed, and which were only claimed.

**Why this priority**: a failed test suite read as an amber "exited 1" beside a count that never said failed.

**Independent Test**: open a run with one failed, one passed, one unread and one reported check.

**Acceptance Scenarios**:

1. **Given** a failed check, **When** the Overview opens, **Then** its row says "Failed" with its reason open, and the count starts with "1 failed".
2. **Given** a passed check, **When** the row draws, **Then** it says "Passed in 17s" and folds its output.
3. **Given** a check with no recorded result, **When** the row draws, **Then** it has no green check.
4. **Given** checks the assistant only claimed, **When** the header counts, **Then** they are never added to the checks that ran.

### Edge Cases

- A command that printed nothing shows no output fold.
- An older record that holds a home folder path shows `~` in its place.
- Tasks closed in one call say "recorded together", because their time is not their own.

## Requirements

- **FR-001**: A check row MUST say Failed, Passed or Ran, with a failure's output open and a pass's folded.
- **FR-002**: The Checks count and the header MUST lead with failures and keep claims apart.
- **FR-003**: The home folder MUST stay out of new records and out of what older ones show.
- **FR-004**: Tasks closed in one call MUST say they were recorded together.
- **FR-005**: When the Overview cannot be drawn, the page MUST say so in plain words and keep the raw error in the log.

## Success Criteria

- **SC-001**: No failed or unread check wears a green mark.

## Non-goals

- The concerns card and closing a concern: the next pull request.

## Change-level rules

- Refusing or splitting a close that spans phases is off the table: the real times cannot be recovered.

## Verification plan

- One test per wrong fact, and pictures from the stories.

## Assumptions

- A decision is numbered `D1` only when the record carries that id. A made-up `D1` could point at another decision in the research.

## Approach

The rules live in `packages/viewer/src/core/checkResults.ts`; the Overview, the header and the record reader use them. The capture script keeps the home folder out and holds eight lines of a failure.
