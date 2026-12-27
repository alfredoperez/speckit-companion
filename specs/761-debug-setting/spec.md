# The docs stop offering a `debug: true` that does nothing

**Source**: #1277

## User Scenarios & Testing

### User Story 1 - Find out where a step's time goes (Priority: P1)

A person reads how to time the parts of a step, does it, and gets the times.

**Why this priority**: the documented setting had no effect outside this repository.

**Independent Test**: attach the `debug-timing` node to plan on an installed project, build the pipeline, and read the plan command.

**Acceptance Scenarios**:

1. **Given** the docs, **When** a person looks for step timing, **Then** they find the hook that works, with its exact lines.
2. **Given** an installed project with that hook, **When** the pipeline is built, **Then** the step's command asks for a time per named part.

### Edge Cases

- A `companion.yml` that still says `debug: true` loads as before and the line does nothing.

## Requirements

- **FR-001**: The docs MUST NOT offer `debug: true`.
- **FR-002**: The docs MUST show the hook that works on an installed project.
- **FR-003**: No script MAY keep code that only read the setting.

## Success Criteria

- **SC-001**: No documentation page names a setting that has no effect.

## Non-goals

- A switch that times every command at once on an installed project

## Change-level rules

- None

## Verification plan

- Build an installed copy with the hook and read the plan command.

## Assumptions

- Removing it is the smaller change: nothing called the code that read it, and the hook already ships.

## Approach

- Rewrite the section in `docs/commands.md` and in the doctor command, and remove the reader and its tests.
