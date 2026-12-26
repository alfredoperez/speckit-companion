# Draw every kind of workflow step, slice 3: overlays and layers

**Source**: #1173

## User Scenarios & Testing

### User Story 1 - See the workflow a run would take (Priority: P1)

A person whose project changes a workflow with overlays sees the changed workflow on the board, and which overlay changed what.

**Why this priority**: the board draws the file without its overlays, which is not what runs.

**Independent Test**: add an overlay that removes one step and adds another.

**Acceptance Scenarios**:

1. **Given** an overlay that adds a step, **When** the board draws, **Then** the step is there and names the overlay.
2. **Given** an overlay that removes a step, **When** the board draws, **Then** the step is crossed out and names the overlay.
3. **Given** a turned-off workflow, **When** the board draws it, **Then** a line says Spec Kit refuses to run it.
4. **Given** several workflows, **When** the board opens, **Then** it draws Spec Kit's own.

### Edge Cases

- An overlay Spec Kit refuses: the board says why, and draws the file without overlays.

## Requirements

- **FR-001**: Overlays MUST merge in Spec Kit's order, the lowest priority number winning.
- **FR-002**: A removed step MUST take no hook.
- **FR-003**: A template an extension's manifest names MUST be the layer drawn for it.

## Success Criteria

- **SC-001**: The board shows the same steps as `specify workflow resolve`.

## Approach

A reader merges the overlay files into the raw steps before they become rows, and remembers which overlay touched which step.
