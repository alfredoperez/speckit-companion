# Open Project setup from every project

**Source**: #1142

## User Scenarios & Testing

### User Story 1 - See what a project has installed (Priority: P1)

A person opens Project setup from the Workflow Builder, the palette or the sidebar, and sees every extension, bundle, workflow and preset the project has.

**Why this priority**: no other place lists them, and a Companion project has no such window at all.

**Independent Test**: open the window in a stock project and in a Companion project.

**Acceptance Scenarios**:

1. **Given** any project, **When** the window opens, **Then** each tab counts what is installed.
2. **Given** a stock project, **When** the Workflows tab shows, **Then** a workflow can be drawn on the board.
3. **Given** no Spec Kit on the machine, **When** the window opens, **Then** it is one message with one Install button.

### Edge Cases

- Restricted Mode: the sidebar row and the command say the folder has to be trusted first.
- Several projects: the window names the one it shows.
- A manifest that can't be read keeps its row, with the reason.

## Requirements

- **FR-001**: The window MUST open from the builder's menu, the palette and the sidebar, in every kind of project.
- **FR-002**: The tabs MUST count what is installed, and show no count while the project is read.
- **FR-003**: Versions MUST come from the manifest before the registry.
- **FR-004**: Draw MUST show only on a stock project's board.
- **FR-005**: The Companion board's presets item MUST open the Presets tab.
- **FR-006**: An untrusted folder MUST say it has to be trusted.
- **FR-007**: In a narrow panel the tabs MUST scroll and the search MUST stay.

## Success Criteria

- **SC-001**: One window answers what is installed, in every project.

## Non-goals

- Adding, updating or removing anything but presets.

## Change-level rules

- Opening the window writes nothing.

## Verification plan

- Open the window from the palette in both kinds of project and compare its rows with `.specify/`.

## Assumptions

- The Extensions tab opens first.

## Approach

- `projectSetup.ts` reads the four kinds from disk; `ProjectSetup.tsx` draws them over either board.
- `SetupList.tsx` holds the row and the search the later tabs share.
- `workspaceTrust.ts` stands in for the row and the command until the folder is trusted.
