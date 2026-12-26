# Start a workflow run and pass its reviews with buttons

**Source**: #1147

## User Scenarios & Testing

### User Story 1 - Run a workflow without typing commands (Priority: P1)

A person presses Run on a workflow, fills in what it asks, and answers each review from the spec it is about.

**Why this priority**: a run starts in the terminal today and stops at every review until a resume command is typed.

**Independent Test**: run a workflow with two reviews, approve both from the spec's footer.

**Acceptance Scenarios**:

1. **Given** a workflow with inputs, **When** Run is pressed, **Then** a form asks for them and shows the command.
2. **Given** a run paused at a review, **When** its spec is open, **Then** the footer shows the review's message and its own answers.
3. **Given** a rejected review that can be tried again, **When** the answer lands, **Then** the same review waits, and says it was rejected.
4. **Given** a failed run, **When** its spec is open, **Then** the footer says which step failed and offers Resume.
5. **Given** the spec's review, **When** it is approved, **Then** the plan's review still waits.
6. **Given** a run waiting in a terminal of this window, **When** an answer is pressed, **Then** it is given in that terminal.

### Edge Cases

- A run that waits in a terminal outside this window: the footer says to answer it there.
- Two reviews that read the same input: the answer is given at the terminal's prompt, so it can't pass both.
- A person who goes on by hand: Leave this run puts the normal buttons back.

## Requirements

- **FR-001**: The form MUST be built from the workflow file's own inputs, and MUST leave out the ones a review reads its answer from.
- **FR-002**: Text a person typed MUST reach the command through a file or a checked pattern, never spliced into the shell line.
- **FR-003**: An answer MUST be checked against the run's files again before it is given.
- **FR-004**: An answer MUST NOT pass more than the review it was pressed for.

## Success Criteria

- **SC-001**: A Companion run goes from request to done with both reviews passed by button.

## Approach

The run's own folder says what it waits for, so a run started anywhere reads the same. Companion starts and resumes runs with no keyboard attached, which makes a review pause instead of asking in the terminal, and gives the answer as that review's own input.
