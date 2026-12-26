# Feature Specification: Install a released Spec Kit

**Source**: #1155

## User Scenarios & Testing

### User Story 1 - Get the released Spec Kit (Priority: P1)

A new user presses Install, or copies the line from the docs, and gets the latest version Spec Kit has released.

**Why this priority**: today they get whatever was last pushed, which nobody has released.

**Independent Test**: run the line over an older version and read `specify --version`.

**Acceptance Scenarios**:

1. **Given** no CLI or an old one, **When** the install line runs, **Then** the latest release is installed.
2. **Given** `specify self upgrade` fails, **When** the fallback runs, **Then** it installs the latest release.

### User Story 2 - Initialize with an editor panel (Priority: P1)

Someone who uses an assistant inside the editor presses Initialize and the project is set up, though no assistant CLI is installed.

**Why this priority**: Initialize stops with an error about a CLI they don't need.

**Independent Test**: choose an editor panel, press Initialize, read the command.

**Acceptance Scenarios**:

1. **Given** the Claude Code panel or the editor's chat, **When** Initialize runs, **Then** it skips the CLI check.
2. **Given** a terminal assistant, **When** Initialize runs, **Then** the check stays.

### Edge Cases

- An upgrade that falls back to running init again skips the check the same way.

## Requirements

- **FR-001**: Install, the upgrade fallback and the prerequisite line MUST use one command that installs the latest release.
- **FR-002**: No doc MUST say the PyPI package lacks the `extension` command.
- **FR-003**: The Copilot CLI hint MUST install the CLI that Companion runs.
- **FR-004**: Initialize MUST skip the CLI check for an editor panel, and only then.

## Success Criteria

- **SC-001**: No user-facing install line points at the source repository.

## Non-goals

- Installing Companion by name. Spec Kit's community catalog does not allow it.

## Change-level rules

None.

## Verification plan

Run the line over version 1.4.9 in a separate tools folder, then read the version.

## Verbatim Constraints

- `uv tool install --force specify-cli`
- `npm install -g @github/copilot`
- `--ignore-agent-tools`

## Assumptions

- `uv` stays the installer, as in Spec Kit's own guide.

## Approach

- `specKitUpgrade.ts` holds the one install line; the detector and both installers read it.
- `specKitAgent.ts` says whether the assistant is an editor panel; the init command adds the flag.
- The docs, the site, the walkthrough and the Copilot board show the same line.
