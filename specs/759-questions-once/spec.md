# Each open question is asked once, with Answer on its line

**Source**: #1224

## User Scenarios & Testing

### User Story 1 - Answer a question once (Priority: P1)

A person sees every open question as a row, answers one, and it shows as sent in every document that asks it.

**Why this priority**: the same question carried three Answer buttons, each on a line below its question.

**Independent Test**: open an idea's Problem with six open questions and answer the second.

**Acceptance Scenarios**:

1. **Given** a list of open questions, **When** the document opens, **Then** each is a row with Answer at the end of its first line.
2. **Given** a question other documents ask too, **When** its row draws, **Then** it names them.
3. **Given** an answer was sent, **When** any document that asks the question opens, **Then** it shows the answer and that it waits for the document.
4. **Given** a field whose value is a question, **When** it draws, **Then** Answer is on the field's line.

### Edge Cases

- A numbered list keeps its numbers, with Answer after each question.
- A sentence that restates a question without its marker gets no Answer.
- The assistant never writes the answer in: closing and opening the page brings Answer back.
- A second answer sent while the assistant is busy does not replace the first.

## Requirements

- **FR-001**: Each open question in a list MUST be a row with Answer on the question's line, under it when narrow.
- **FR-002**: Two documents MUST count as asking the same question when its first sentence has the same words.
- **FR-003**: One answer MUST be sent for every document that asks the question, and MUST show as sent in all of them.
- **FR-004**: The heading MUST say how many questions are open.
- **FR-005**: The question sent MUST be the file's exact words.

## Success Criteria

- **SC-001**: The six questions of the sample Problem fit in six rows at 420px with no sideways scroll.

## Non-goals

- The questions on the Decision page

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- Tests that render the sample documents, and pictures at both widths.

## Assumptions

- An answer sent is remembered while the page is open, not on disk.

## Approach

The extension reads the item's other documents when it draws one. A section's questions are drawn after its own part.
