# Compare templates before you pick one

**Source**: #1175

## User Scenarios & Testing

### User Story 1 - Compare templates in the New workflow window (Priority: P1)

A person moves through the list and reads what each template is for, the steps it runs, the documents it writes, and sees a picture of a real run.

**Why this priority**: the list shows names only, so choosing is a guess.

**Independent Test**: open New workflow and press the arrow keys.

**Acceptance Scenarios**:

1. **Given** the window is open, **When** Turbo is picked, **Then** it says Specify and Implement run, and that the plan and tasks are inside spec.md.
2. **Given** a dark theme, **When** a template is picked, **Then** its dark picture shows.
3. **Given** a narrow panel, **When** a template is picked, **Then** the details sit under the list.
4. **Given** an older installed extension, **When** a template is picked, **Then** its summary and picture show, and no facts are claimed.

### Edge Cases

- A copy of this project's workflow has no picture and no fixed facts.

## Requirements

### Functional Requirements

- **FR-001**: The window MUST say which steps the picked template runs and what it writes
- **FR-002**: The facts MUST come from the preset files
- **FR-003**: Creating a workflow MUST work as before, with none of the new keys in the copy
- **FR-004**: A picture of a real run MUST show in light and dark

## Success Criteria

- **SC-001**: Two templates compare in one key press.

## Non-goals

- A price for a run

## Change-level rules

- Say smaller or larger, never a price

## Verification plan

- Open the Workflow Builder, New workflow, and press the arrow keys

## Assumptions

- One picture per template is enough

## Approach

- Put the facts in the preset files, send them with the presets, and show them beside the list
