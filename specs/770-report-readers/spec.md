# The bug and idea readers live in the viewer package

**Source**: #1278

## User Scenarios & Testing

### User Story 1 - Bugs and ideas can be read outside VS Code (Priority: P1)

A surface that is not VS Code can list a project's bugs and ideas, and draw their pages, with the code VS Code uses.

**Why this priority**: the Copilot board needs them, and a second copy would drift.

**Independent Test**: type check the viewer package on its own, and run the bug and idea tests against it.

**Acceptance Scenarios**:

1. **Given** the viewer package, **When** a host imports the bug and idea readers, **Then** nothing from VS Code comes with them.
2. **Given** VS Code after the move, **When** a person opens a bug or an idea, **Then** it reads as before.

### Edge Cases

- VS Code's own idea setting stays in VS Code, and passes its folders to the reader.

## Requirements

- **FR-001**: The readers, their rules and their pages MUST live in `packages/viewer`, with no VS Code import.
- **FR-002**: VS Code MUST show bugs and ideas as before.

## Success Criteria

- **SC-001**: Every test of the moved code passes with only its import paths and message calls changed.

## Non-goals

- The board's own bug and idea pages, which come next

## Change-level rules

- A page sends its action through the host, as the other pages of the package do.

## Verification plan

- The type checks of the package and the app, and the moved tests.

## Assumptions

- The package's file layout stays: rules in `core`, disk readers in `node`, pages in `view`.

## Approach

- Move the files with their history, change the imports, and keep one thin reader in VS Code for the setting.
