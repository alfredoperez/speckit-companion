# A plan that waits for your answer says so

**Source**: #1165

## User Scenarios & Testing

### User Story 1 - See that a plan waits for me, and answer it (Priority: P1)

The plan stops at a broken project rule or an open choice. A person sees that nothing runs, and answers where the question is.

**Why this priority**: today the footer says the step is running and the question has no button.

**Independent Test**: open a spec whose plan asks a question, and press an answer.

**Acceptance Scenarios**:

1. **Given** a plan that asks, **When** the spec is opened, **Then** the header says Waiting for you, and the plan step doesn't spin.
2. **Given** a question about a project rule, **When** the plan is opened, **Then** its row offers Follow the rule, Make an exception and my own words.
3. **Given** an answer is pressed, **When** , **Then** the plan step gets it and goes on.
4. **Given** the sidebar, **When** a plan asks, **Then** the spec's row says it waits for my answer.
5. **Given** the Copilot board, **When** a plan asks, **Then** it shows the same question and answers.

### Edge Cases

- A choice whose answers the plan does not list takes only the person's own words.
- A finished plan with an old marker elsewhere waits for nobody.

## Requirements

### Functional Requirements

- **FR-001**: The viewer MUST say the plan waits for an answer, and the step MUST NOT look busy
- **FR-002**: The question MUST have a button per known answer, and the answer MUST reach the plan step
- **FR-003**: The sidebar MUST show that the spec waits
- **FR-004**: The Copilot board MUST show the same notice and send the answer
- **FR-005**: The run MUST go on after the answer as it does today

## Success Criteria

- **SC-001**: A person answers a waiting plan without typing a command.

## Non-goals

- Questions the spec asks, which Clarify already covers

## Change-level rules

- One rule reads the open question everywhere

## Verification plan

- Press an answer in the viewer story and on the board

## Assumptions

- The answer goes to the plan command as text, which it already accepts

## Approach

- Read the question once in `packages/viewer/src/core/planQuestion.ts`, and use it in the viewer, the sidebar, the prompts and the board
- Send the answer with the plan command
