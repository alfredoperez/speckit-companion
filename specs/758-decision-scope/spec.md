# The Idea decision splits scope and lets blocking questions be answered

**Source**: #1227

## User Scenarios & Testing

### User Story 1 - Settle what blocks a decision (Priority: P1)

A person opens an idea that needs clarification and answers each blocking question from the page.

**Why this priority**: the questions were plain bullets, and scope was one paragraph.

**Independent Test**: open an idea whose verdict is needs-clarification, then one whose verdict is go.

**Acceptance Scenarios**:

1. **Given** a handoff line with "In scope:" and "Out of scope:", **When** the page opens, **Then** each has its own row with its own sentence.
2. **Given** carried-forward questions in one run, **When** they draw, **Then** each is on its own line with no Answer.
3. **Given** blocking questions, **When** they draw, **Then** each is a row with Answer and the heading counts them.

### Edge Cases

- A scope line without both labels stays as written.
- A blocking question the file does not mark as open has no Answer, because the answer would have no place to go.
- A sentence after a carried question stays with it.

## Requirements

- **FR-001**: Scope written with both labels MUST be two rows.
- **FR-002**: Each carried-forward question MUST be on its own line, with no Answer.
- **FR-003**: Each blocking question MUST be a row, with Answer when the file marks it open.
- **FR-004**: The heading MUST say how many questions block.

## Success Criteria

- **SC-001**: Both sample decisions read without sideways scroll at 420px.

## Non-goals

- The scorecard
- The handoff text sent when a spec is created from the idea

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- Tests that render the sample documents, and pictures at both widths.

## Assumptions

- Answering a blocking question updates the decision and every other report that asks it.

## Approach

The page splits the handoff when it draws it. Blocking questions use the question rows of the other reports.
