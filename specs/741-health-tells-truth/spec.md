# Project health tells the truth

**Source**: #1172

## User Scenarios & Testing

### User Story 1 - Trust a tick (Priority: P1)

A person opens Project health and a tick means that part works. What does not work says why, and a click fixes it.

**Why this priority**: a tick showed with command files missing, with no assistant, and with a Spec Kit too old for Companion.

**Independent Test**: delete one command file and read the row.

**Acceptance Scenarios**:

1. **Given** missing or edited command files, **When** Project health opens, **Then** the row names the assistant and what is wrong, and opens the Assistants tab.
2. **Given** command files from an older Spec Kit, **When** Project health opens, **Then** the row names that version.
3. **Given** a Spec Kit older than Companion needs, **When** Project health opens, **Then** the row warns and a click upgrades it.
4. **Given** no assistant, **When** Project health opens, **Then** the row warns.
5. **Given** a default assistant Companion can't send to, **When** the project opens, **Then** one message names it.
6. **Given** a missing Python or dispatcher for Companion's events, **When** the doctor runs, **Then** it says which.

### Edge Cases

- A formatter or a person edited a command file: it still works, so the row keeps its tick and says so.
- A project set up for "none" has no assistant.
- A settings file Spec Kit shares with a person is not a command file, so a change to it is no problem.

## Requirements

- **FR-001**: The assistant row MUST warn on missing or older command files, and name edited ones without a warning.
- **FR-002**: The Spec Kit row MUST warn below the version Companion's own manifest asks for.
- **FR-003**: The message about an assistant Companion can't send to MUST show once per project.
- **FR-004**: The doctor MUST warn when an event hook of Companion names a program that is not there.

## Success Criteria

- **SC-001**: Each case above shows a warning where a tick was.

## Approach

Project health reads the assistants the way the Assistants tab does, so both say the same. The floor comes from the installed Companion's manifest. The doctor reads the hook commands Spec Kit wrote for each assistant and looks for the program they name.
