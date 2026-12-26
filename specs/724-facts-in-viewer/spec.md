# The viewer package knows what converge found and what is out of date

**Source**: #1167

## User Scenarios & Testing

### User Story 1 - See the same facts outside VS Code (Priority: P1)

A person reading a spec in another app sees what converge found and what changed since.

**Why this priority**: these facts show only in VS Code.

**Independent Test**: set the facts on the page's viewer and open the Overview.

**Acceptance Scenarios**:

1. **Given** a spec whose converge added a task, **When** its facts are given to the viewer, **Then** the Overview names the gap and the task.
2. **Given** code changed after a check ran, **When** the facts are given, **Then** the check reads out of date.
3. **Given** a plan edited after its review, **When** the facts are given, **Then** the plan's step carries a mark.
4. **Given** VS Code, **When** the same spec is opened, **Then** it looks as before.

### Edge Cases

- A host that gives no facts shows none of them.
- Missing files and a folder without git give no facts and no error.

## Requirements

### Functional Requirements

- **FR-001**: The viewer MUST show the converge result it is given
- **FR-002**: The viewer MUST show which checks are out of date
- **FR-003**: The viewer MUST show that a document changed since its review
- **FR-004**: The package MUST list the events it sends

## Success Criteria

- **SC-001**: One call gives a host every fact.

## Non-goals

- The Copilot board and the mod, which are the next two slices

## Change-level rules

- The part that reads files and git stays out of the browser code

## Verification plan

- Open the story that shows what converge found and what is out of date

## Assumptions

- A host can run Node to read the spec's folder

## Approach

- Move the logic out of the VS Code extension into `packages/viewer`: rules in `core/`, files and git in a new `node/`
- Give the element one `facts` property that `factsOf` builds
