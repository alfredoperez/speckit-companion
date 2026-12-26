# Feature Specification: Tasks and code follow the project's rules

**Source**: #1159

## User Scenarios & Testing

### User Story 1 - The project's rules reach the code (Priority: P1)

A team writes its rules in the constitution. The task list and the code follow them, on a small change too.

**Why this priority**: only the plan reads the rules, and a small change has no plan.

**Independent Test**: run a small change in a project with a rule and read the code.

**Acceptance Scenarios**:

1. **Given** a constitution with a rule, **When** tasks or implement runs, **Then** the rule is read and followed.
2. **Given** a small change, **When** specify folds the plan, **Then** the approach follows the rules.

### User Story 2 - The design documents match the change (Priority: P2)

A change adds an event or a file format. The plan writes its contract, and the tasks name the fields that have limits.

**Why this priority**: a contract was written only for an API or a command line.

**Independent Test**: write a spec for an event and read which documents the plan asks for.

**Acceptance Scenarios**:

1. **Given** a requirement that publishes an event, **When** plan runs, **Then** a contract is written.
2. **Given** a data model with limited fields, **When** tasks runs, **Then** each such field is named in a task.

### Edge Cases

- A requirement that only mentions an event, a library or a file asks for no contract.
- An ignore file that exists only gets the missing lines.

## Requirements

- **FR-001**: Tasks, implement and a small change MUST read the constitution when there is one.
- **FR-002**: Implement MUST read `research.md` when there is one.
- **FR-003**: A contract MUST be written for events, library exports, file formats and plugins.
- **FR-004**: Tasks MUST name each limited field when there is a data model.
- **FR-005**: Setup MUST add the ignore entries the stack needs.
- **FR-006**: Words typed after a step's command MUST be followed.

## Success Criteria

- **SC-001**: None of the six gaps against Spec Kit's own steps is left.

## Non-goals

- Checklists, which have their own ticket (#1158)

## Change-level rules

None.

## Verification plan

Read the built commands, and run one change of normal size in a throwaway project.

## Assumptions

None.

## Approach

- Each step names the files it reads; the contract check knows the other kinds of interface
- The rule about limited fields moves from an optional step into the task list step
