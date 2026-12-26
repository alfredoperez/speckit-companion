# Feature Specification: Spec folder names keep accents and non-Latin letters

**Source**: #1154

## User Scenarios & Testing

### User Story 1 - Read the folder name in my own language (Priority: P1)

Someone writes a request in Spanish, Chinese or Arabic and finds the spec by its folder name, as they would in a plain Spec Kit project.

**Why this priority**: today the name loses letters or becomes `feature`, so two specs look the same.

**Independent Test**: make a folder from an accented and a Chinese name and read it back.

**Acceptance Scenarios**:

1. **Given** the name "Añadir sesión", **When** the folder is made, **Then** it is `<number>-añadir-sesión`.
2. **Given** a Chinese or Arabic name, **When** the folder is made, **Then** it keeps those letters.
3. **Given** a name in plain letters and digits, **When** the folder is made, **Then** it is the same as before.

### Edge Cases

- An accent typed as a separate character still joins its letter.
- A name with no letter or digit, such as an emoji, stays `feature`.

## Requirements

- **FR-001**: A folder name MUST keep letters and digits of any script and turn the rest into dashes, as Spec Kit's own script does.
- **FR-002**: A name that is safe today MUST NOT change.
- **FR-003**: Minting MUST read branch names and print the folder in UTF-8 on every system.

## Success Criteria

- **SC-001**: "Añadir sesión" gives the same name in Companion and in Spec Kit.

## Non-goals

None.

## Change-level rules

No new dependency.

## Verification plan

Run the mint script with the three names and read the folders.

## Assumptions

- The sidebar, the viewer, the board and the branch step take the folder name as it is. A search of their patterns found none that limits it to ASCII.

## Approach

- `apps/speckit-extension/scripts/mint-spec-dir.py`: Spec Kit's rule for the name, after joining split accents; UTF-8 for git output and for the printed path.
- The four steps that ask for a short name: ask for it in the request's own language.
