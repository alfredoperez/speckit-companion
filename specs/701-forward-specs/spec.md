# Feature Specification: Start from an earlier spec

**Source**: #1104

## User Scenarios & Testing

### User Story 1 - Follow the spec that came before (Priority: P1)

A person asks for a change that follows one they finished last month. Companion finds that spec by itself, shows which of its decisions still hold, and asks before it links the two.

**Why this priority**: without the link, the new spec can break an old decision and nobody notices.

**Independent Test**: start a workflow from Forward specs in a project with one finished spec, then ask for a follow-up.

**Acceptance Scenarios**:

1. **Given** a finished spec this request follows, **When** Specify starts, **Then** it names that spec, lists the decisions that matter, and waits for an answer.
2. **Given** the person says to link it, **When** the spec is written, **Then** the link is recorded and a Builds on section says which decisions it keeps and which it changes.
3. **Given** no finished spec fits, **When** Specify starts, **Then** it says so in one line and goes on.
4. **Given** nobody is there to answer, **When** a match is found, **Then** nothing is linked and the match is noted, unless the request itself names the spec.

### Edge Cases

- A spec that a later one replaced is not offered.
- One record that cannot be read does not hide the others.
- The project picks no template: nothing changes.

## Requirements

### Functional Requirements

- **FR-001**: The New workflow dialog MUST offer Forward specs, and the workflow MUST stay editable after it is picked.
- **FR-002**: The step MUST be optional and off by default.
- **FR-003**: The step MUST list finished specs with their intent and non-goals, without the replaced ones, and MUST skip a record it cannot read.
- **FR-004**: The step MUST ask before linking, and MUST record the answer as the person's.
- **FR-005**: With nobody to ask, it MUST link only a spec the request names.
- **FR-006**: The link MUST use the existing Extends and Replaces fields, and the step MUST NOT edit the earlier spec.

## Success Criteria

- **SC-001**: In a sample project, one run finds the earlier spec without being told its name.
- **SC-002**: A project with no template builds the same commands as before.

## Non-goals

- Drawing the whole chain of specs (#1090).
- Checking the code against the earlier decisions (#1105).

## Change-level rules

- No new dependency and no new record field.

## Verification plan

Run the shipped step on copies of the forward-specs sandbox: once with a person answering, once hands-off, once with a request that follows nothing.

## Assumptions

- Finished means implemented, completed or archived.

## Approach

- A new optional node, `nodes/specify/follow-spec.md`, right after the folder is made and before the size is chosen. It starts from the version tried on 2026-12-19.
- A template, `workflows/presets/forward-specs.yml`, that turns it on.
- The list is a short inline script in the node, so nothing new has to be packed.
