# Say more when you press a step's button

**Source**: #1164

## User Scenarios & Testing

### User Story 1 - Add guidance to a step (Priority: P1)

A person opens the arrow beside a step's button, types a line, and the assistant gets it with the step.

**Why this priority**: today that takes typing the command by hand.

**Independent Test**: open the arrow on Plan and type a line.

**Acceptance Scenarios**:

1. **Given** a spec that is ready to plan, **When** a line is typed and Plan is pressed in the form, **Then** the command carries the line after the spec folder.
2. **Given** any step button, **When** it is pressed without the form, **Then** the command is the one sent today.

### User Story 2 - Build one part (Priority: P2)

A person picks one phase or one user story for Implement.

**Why this priority**: a big change is easier to review in parts.

**Independent Test**: pick a user story in the form.

**Acceptance Scenarios**:

1. **Given** tasks.md with open tasks in several phases, **When** one is picked, **Then** only that part is asked for.
2. **Given** a build of one part, **When** it ends with tasks open, **Then** the spec stays in progress and a button counts the open tasks.

### User Story 3 - Change this spec (Priority: P3)

A person changes a finished plan from Other actions.

**Why this priority**: the amend command has no button.

**Independent Test**: open Other actions.

**Acceptance Scenarios**:

1. **Given** a planned spec, **When** Change this spec is run with a line, **Then** the amend command gets the line.

### Edge Cases

- One part left: the form has no list.
- A project without the Companion extension has no Change this spec.

## Requirements

### Functional Requirements

- **FR-001**: Each step's button MUST offer an optional line of guidance that reaches the assistant
- **FR-002**: Implement MUST offer the parts of tasks.md that have open tasks
- **FR-003**: A partial build MUST leave the spec in progress with the open tasks counted
- **FR-004**: Change this spec MUST run the amend command
- **FR-005**: A press without words MUST send what it sends today

## Success Criteria

- **SC-001**: A press without the form changes nothing.

## Non-goals

- The same form on the Copilot board

## Change-level rules

- Built commands come from the node files

## Verification plan

- Open a spec with tasks, press the arrow on Implement and pick a story

## Assumptions

- The `##` headings of tasks.md are its phases and stories

## Approach

- Send the words after the spec folder, which every Companion command already reads
