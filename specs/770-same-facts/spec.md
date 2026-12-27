# The same facts on the Copilot board and in the viewer package

**Source**: #1266

## User Scenarios & Testing

### User Story 1 - Read one spec anywhere and learn the same (Priority: P1)

A person opens a spec on the Copilot board, or in an app that uses the viewer package, and it says what VS Code says.

**Why this priority**: a requirement that is Covered in VS Code and silent on the board reads as a different state.

**Independent Test**: open one spec in all three places and compare requirements, states cards, concerns and ids.

**Acceptance Scenarios**:

1. **Given** tasks that name FR-001, **When** the spec page opens on the board or in the package, **Then** FR-001 says Covered, Planned or Untested as in VS Code.
2. **Given** a states card in the package, **When** a person presses a state, **Then** its meaning shows.
3. **Given** a solved concern, **When** the board or the Claude Code pane shows the run, **Then** it is not listed as open.
4. **Given** "D3" on any page of the board, **When** a person presses it, **Then** the research opens at it; an id nothing defines is plain text.

### Edge Cases

- A host of the package that gives no tasks sees no coverage words, as before.
- A record too malformed to derive still lists its concerns as written.

## Requirements

- **FR-001**: The board and the package MUST show the same requirement states as VS Code.
- **FR-002**: Pressing a state MUST work in every viewer.
- **FR-003**: A solved concern MUST NOT read as open on the board or in the Claude Code pane.
- **FR-004**: Ids on the board MUST follow the viewer's own rule for where an id goes.

## Success Criteria

- **SC-001**: One spec shows the same requirement states in the three places.

## Approach

The click code for states moves into the package beside the rest of the page's click code, and the element wires it. The board hands the tasks text to the renderer before it draws, draws the viewer's own concerns section, and uses the viewer's id code in the page instead of its own copy.
