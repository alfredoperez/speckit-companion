# Updating a preset can delete it

**Source**: #1152

## User Scenarios & Testing

### User Story 1 - Update a preset without losing it (Priority: P1)

A person presses Update on a Spec Kit preset. Spec Kit removes the preset, then adds it by name. The button is there only when that second half can work, and the confirm says what the update resets.

**Why this priority**: today the button can delete the preset it was asked to update.

**Independent Test**: open the presets list on a project with a bundled preset and one added from a folder.

**Acceptance Scenarios**:

1. **Given** a preset Spec Kit can add by name, **When** the person updates it, **Then** the command carries its priority.
2. **Given** a preset added from a folder, an address or a listed-only catalog, **When** the list is drawn, **Then** it has no Update and says how it was installed.
3. **Given** a preset that is off, **When** the person presses Update, **Then** the confirm says the update turns it on.

### Edge Cases

- A project's own catalog file can allow or refuse installs, so the answer follows that file.
- A preset whose folder is gone has no Update.

## Requirements

- **FR-001**: Update MUST show only for a preset Spec Kit can add by name.
- **FR-002**: An update MUST keep the preset's priority.
- **FR-003**: The confirm MUST say that local edits are lost, and that a preset that was off comes back on.
- **FR-004**: Any other preset MUST say how it was installed.
- **FR-005**: The host MUST refuse an update for a preset that can't be added by name, whatever the page asks.

## Success Criteria

- **SC-001**: No press of Update leaves a project without its preset because Spec Kit refuses the name.

## Non-goals

- Reading the catalogs themselves, which comes with Project setup.

## Change-level rules

- None.

## Verification plan

- Open the list with `lean` and a preset from a folder: only `lean` has Update.

## Assumptions

- The confirm names the reset of an off preset instead of running a second command after the update.

## Approach

- `specCatalogs.ts` reads which catalogs the project uses and which allow installs.
- `readSpecPresets` marks each preset with `byName`; the panel and the host both read it.
- `presetCommandLine` passes `--priority` on an update.
