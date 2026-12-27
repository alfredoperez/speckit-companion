# The Claude Code mod says and counts what the Overview does

**Source**: #1276

## User Scenarios & Testing

### User Story 1 - Read the same facts in the terminal (Priority: P1)

A person reads the mod's Overview tab and finds the names and counts they know from the Overview.

**Why this priority**: a weak or missing test counted as covered, with nothing to say so.

**Independent Test**: open a record with a weak, a missing, an assumed and an unlinked requirement in both places.

**Acceptance Scenarios**:

1. **Given** a record with scope and checks, **When** a person opens the tab, **Then** the sections read "Scope" and "Checks".
2. **Given** requirements in doubt, **When** a person reads the count, **Then** it is the Overview's count, followed by how many are weak, assumed or name a test that is not there.
3. **Given** checks, **When** a person reads the section, **Then** one line says how many failed, passed and were only reported.

### Edge Cases

- A record that maps no requirement has no count.
- A test named without a folder is not looked for, as in the Overview.

## Requirements

- **FR-001**: The mod MUST use the Overview's names for the two sections.
- **FR-002**: The mod MUST take its requirement and check counts from the shared core.
- **FR-003**: The mod MUST name how many requirements are in doubt and why.

## Success Criteria

- **SC-001**: The same record gives the same counts in the mod and in the Overview.

## Non-goals

- A list of the requirements in the mod

## Change-level rules

- None

## Verification plan

- Run the mod's tests with one record that has every state.

## Assumptions

- Listing the folders that hold the named tests is cheap enough for each refresh.

## Approach

- The shared rules file exports the core's counts, and the mod prints them.
