# Draw every kind of workflow step, slice 1: step kinds

**Source**: #1173

## User Scenarios & Testing

### User Story 1 - Read what a workflow really does (Priority: P1)

A person opens the board of a stock project and sees which steps are commands, prompts, shell lines, reviews, branches and loops.

**Why this priority**: today every step that is no command is drawn as a review that waits for a person.

**Independent Test**: draw a workflow that has one of each kind.

**Acceptance Scenarios**:

1. **Given** a shell step, **When** the board draws it, **Then** its card shows the line it runs.
2. **Given** a review gate, **When** the board draws it, **Then** it shows its message, its answers and what a rejection does.
3. **Given** a kind with no card of its own, **When** the board draws it, **Then** a plain card names it.

### Edge Cases

- A step with no type is a command, as in Spec Kit; one that names no command says so.

## Requirements

- **FR-001**: Command, prompt, shell, review, branch and loop steps MUST each read as what they are.
- **FR-002**: A gate MUST show its message, answers, rejection and the file it shows.
- **FR-003**: Any other kind MUST use one plain card that names its type.

## Success Criteria

- **SC-001**: No step that runs on its own says it waits for a person.

## Approach

The reader turns every raw step into a row with a kind and one line of what it runs. The lanes stay the same; the gate on the join grows to hold its own words.
