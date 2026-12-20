# Feature Specification: Show SpecKit Companion and Its Limits in Restricted Mode

**Source**: #1097

## User Scenarios & Testing

### User Story 1 - See what Restricted Mode turns off (Priority: P1)

A person opens a folder they have not trusted yet. The SpecKit icon is in the activity bar. They select it, and the Specs view says the folder is in Restricted Mode, lists what is off until they trust it, and gives them a way to trust it.

**Why this priority**: today the extension vanishes with no reason given, so it looks broken or not installed.

**Independent Test**: open an untrusted folder, select the SpecKit icon and read the Specs view.

**Acceptance Scenarios**:

1. **Given** a folder VS Code does not trust, **When** the window opens, **Then** the SpecKit icon is visible in the activity bar.
2. **Given** that same window, **When** the person selects the icon, **Then** the Specs view names the actions that are unavailable until the folder is trusted and offers a button that opens VS Code's trust settings.
3. **Given** that same window, **When** the person opens the Command Palette, **Then** no SpecKit command that cannot run is offered.

### User Story 2 - Carry on after trusting the folder (Priority: P1)

The person trusts the folder. The notice goes away and the Specs view lists the folder's specs, without a manual reload.

**Why this priority**: the notice is only useful if following it leads to a working extension.

**Independent Test**: trust the folder from the notice and see the specs listed.

**Acceptance Scenarios**:

1. **Given** the notice is showing, **When** the person trusts the folder, **Then** the notice is replaced by the folder's specs and every command is available again.
2. **Given** a folder that was already trusted, **When** it opens, **Then** everything behaves as it did before this change.

### Edge Cases

- No folder is open and the window is untrusted: the view shows the "Open a folder" message, not the Restricted Mode one.
- The person never trusts the folder: SpecKit starts no process, reads no file in the folder and sends no telemetry.
- The panes that need project files (Bugs, Ideas, Steering, Settings & Feedback) stay hidden, so none of them shows an empty error.
- A shortcut for a SpecKit command is pressed in Restricted Mode: nothing runs and no error shows.

## Requirements

### Functional Requirements

- **FR-001**: The SpecKit icon and the Specs view MUST be visible in an untrusted folder.
- **FR-002**: The Specs view MUST explain, in an untrusted folder, which actions are unavailable until the folder is trusted, and MUST offer a button that opens VS Code's trust settings.
- **FR-003**: While the folder is untrusted, SpecKit MUST NOT start a process, launch an assistant or a terminal, read or write project files, or send telemetry.
- **FR-004**: While the folder is untrusted, every SpecKit command, button and shortcut MUST be unavailable.
- **FR-005**: When the folder becomes trusted, SpecKit MUST start fully in the same window and list the folder's specs.
- **FR-006**: VS Code's own list of extensions limited by Restricted Mode MUST say what SpecKit cannot do there.

## Success Criteria

### Measurable Outcomes

- **SC-001**: In an untrusted folder, a person can tell in one click that SpecKit is installed and why it is limited.
- **SC-002**: Zero processes start and zero project files are read before the folder is trusted.
- **SC-003**: The specs are listed after trusting, with zero manual reloads.

## Non-goals

- Listing or reading specs in an untrusted folder.
- Any change for a folder that is already trusted.
- Handling for browser-only editors.

## Change-level rules

- No new dependency.
- A new command added later must not slip past the limit: a test holds every command to it.

## Verification plan

1. Automated: a test starts the extension in an untrusted window, checks that nothing but the empty Specs view is set up, then grants trust and checks that the full start runs once.
2. Automated: a test reads the manifest and checks that every command is off until trust, and that the notice shows only in an untrusted window with a folder.
3. By hand: open an untrusted folder, read the notice, trust it and see the specs.

## Assumptions

- The whole extension stays off until trust, except the notice. Project files drive what SpecKit runs, so a partial mode would need each read checked for little gain.
- A folder's trust can be granted in an open window but not withdrawn there: VS Code restarts extensions when trust is removed.
