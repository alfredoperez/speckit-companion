# Install and manage Spec Kit bundles from Project setup

**Source**: #1144

## User Scenarios & Testing

### User Story 1 - Add a bundle knowing what it brings (Priority: P1)

A person opens the Bundles tab, or comes from the Bugs pane, and adds the bug-fix bundle after reading every part it adds.

**Why this priority**: bundles have no screen, only a command in the docs.

**Independent Test**: add the bug-fix bundle; the Bugs pane then lists bugs.

**Acceptance Scenarios**:

1. **Given** no bundle, **When** the tab opens, **Then** it says what a bundle is and shows the ones that can be added.
2. **Given** a bundle Spec Kit adds by name, **When** Add is pressed, **Then** the dialog names each extension, workflow and preset.
3. **Given** a missing bug extension, **When** the Bugs pane shows, **Then** it offers the bundle beside the extension.

### Edge Cases

- A project's bundle catalog adds to the built-in ones; one without a policy is listed only.
- A manifest that can't be read: the dialog falls back to the counts in the catalog.

## Requirements

- **FR-001**: The dialog MUST list what a bundle adds or removes before it runs.
- **FR-002**: A listed-only bundle MUST offer its repository and no Add.
- **FR-003**: The Bugs and Ideas panes MUST lead to their bundle while the extension is missing.
- **FR-004**: A Spec Kit with no bundles MUST show one banner on this tab only.

## Success Criteria

- **SC-001**: A bundle can be added, updated and removed without the terminal.

## Approach

The shared row, dialog and runner again. The catalog reader learns how bundles stack their catalogs, and reads each addable bundle's manifest for its parts.
