# Make every optional step findable

**Source**: #1169

## User Scenarios & Testing

### User Story 1 - Choose steps knowing what they do (Priority: P1)

A person adding a step in the Workflow Builder reads what each one does.

**Why this priority**: two steps read as "6a" and "6b" today.

**Independent Test**: open the picker and read each line.

**Acceptance Scenarios**:

1. **Given** the Workflow Builder, **When** a person opens the step picker, **Then** every step has a one-line summary.
2. **Given** the site, **When** a person opens the steps page, **Then** one table lists every optional step, what it does and which templates turn it on.

### Edge Cases

- A step a project wrote without a summary still shows its first sentence.

## Requirements

### Functional Requirements

- **FR-001**: Every shipped step MUST have a one-line summary, and the picker MUST show it
- **FR-002**: The site MUST have one table of optional steps with what each does and its templates
- **FR-003**: More checks MUST ask about open choices and mark unchecked claims
- **FR-004**: The page on what each file becomes MUST cover Decisions needed, the option cards and verify.md

## Success Criteria

- **SC-001**: No step in the picker shows a number or a half sentence.

## Non-goals

- Renaming steps

## Change-level rules

- The site table repeats the summaries word for word, held by a test

## Verification plan

- Run the pipeline graph and preset tests

## Assumptions

- A summary is for the person choosing, so it says the result and not the instruction

## Approach

- Add `summary:` to the 30 nodes without one, and test that the site table matches
- Add the two steps to `more-checks.yml`
