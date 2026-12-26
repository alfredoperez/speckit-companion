# Companion's templates say it plainly

**Source**: #1237

## What changes

Someone who opens a new spec reads two plain sentences on what the feature changes before anything else, and every heading says what is under it. A finished plan no longer shows a failed check only because the build created the files the plan promised.

## User Scenarios & Testing

### User Story 1 - Know what the feature is at once (Priority: P1)

A reader opens a new spec and learns what changes from its first section.

**Why this priority**: It is what a reader needs first, and the viewer's opening is built on it.

**Independent Test**: Read the built specify command: it asks for `## What changes` first, in two sentences.

**Acceptance Scenarios**:

1. **Given** a new spec, **When** it is drafted, **Then** `## What changes` comes before every other section, after the title and its label lines.
2. **Given** a term a user may not know, **When** the spec first uses it, **Then** the same sentence explains it.

### User Story 2 - Trust the plan check (Priority: P1)

A reader of the Overview sees a failed plan check only when the plan was wrong.

**Why this priority**: A false failure teaches people to ignore checks.

**Independent Test**: Check a plan that names a new file, start implement, create the file, check again.

**Acceptance Scenarios**:

1. **Given** implement has begun, **When** a file the plan called new exists, **Then** the check passes.
2. **Given** implement has not begun, **When** a file the plan calls new exists, **Then** the check fails.

## Requirements

### Functional Requirements

- **FR-001**: The spec template MUST ask for `## What changes` as the first section, with exactly two sentences on what changes for the user.
- **FR-002**: The spec template MUST ask for each term to be explained where it is first used.
- **FR-003**: "Verbatim Constraints" MUST become "Exact values to keep" and "Change-level rules" MUST become "Rules for this change"; a spec with the old heading MUST still work.
- **FR-004**: The plan check MUST accept an existing new file once implement has begun, and refuse it before.
- **FR-005**: The check's title MUST read right for a pass and for a fail, and replace a result kept under the old title.
- **FR-006**: The manual checklist MUST use the words of the page's buttons: Pass, Fail and Skip.

## Success Criteria

- **SC-001**: The three cases of the plan check and the old title pass their tests.

## Non-goals

- A "Known limits" section, a concern that can be closed, and a shorter tasks document.

## Rules for this change

- A project's own copies of the template parts are not touched.

## Verification plan

- Run the plan check, plan close, brief and node replacement tests, and the build's own check.

## Approach

Change the source parts and build the command files from them. The plan check reads the spec's history to know whether implement has begun. The folded plan's one line comes from the wrap-up part, so that part asks for a title and a sentence.
