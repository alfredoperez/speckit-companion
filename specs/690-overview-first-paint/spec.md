# Feature Specification: Overview on the first paint

**Source**: #1056

## User Scenarios & Testing

### User Story 1 - A finished spec opens on its Overview (Priority: P1)

A reader opens a finished spec straight on its Overview, from the tree or the command. The first thing drawn is the Overview page, with Overview selected in the left rail, the same as when the tab title says Overview.

**Why this priority**: the tab title promises the Overview and the page shows the Specification, so the viewer contradicts itself.

**Independent Test**: open a spec that recorded a run, with the host's follow-up update slow or lost, and check the first paint.

**Acceptance Scenarios**:

1. **Given** a spec with a recorded run, **When** it is opened as a whole, **Then** the first paint is the Overview page and the rail marks Overview.
2. **Given** a spec with no recorded run, **When** it is opened as a whole, **Then** the first paint is its document and the rail has no Overview entry.
3. **Given** the host's follow-up update never arrives, **When** the page has drawn, **Then** it still shows the Overview.

## Edge Cases

- A spec opened on a named document (Tasks) still opens that document.
- The Activity panel setting off means no Overview, as before.
- A report page (bug, idea) carries no viewer state and is unchanged.

## Requirements

### Functional Requirements

- **FR-001**: The page the host builds MUST carry the viewer state, so the first paint can tell whether the spec has an Overview.
- **FR-002**: The viewer MUST apply that state before its first render.
- **FR-003**: A spec without a recorded run MUST still open on its document.

### Key Entities

- Viewer state *(existing)*

## Success Criteria

### Measurable Outcomes

- **SC-001**: A finished spec opened on its Overview shows the Overview with Overview selected on the first paint, with no message from the host after load.

## Non-goals

None.

## Change-level rules

- No new message type and no change to the viewer package's contract.

## Verification plan

1. A unit test builds the page for a spec with a run and finds the viewer state in it.
2. A webview test loads that state and checks that the Overview shows and is selected.

## Assumptions

- The follow-up update after load stays, so later changes still reach the page.

## Approach

- `apps/vscode/src/features/spec-viewer/html/generator.ts`: take the viewer state as a last argument and embed it as `window.__INITIAL_VIEWER_STATE__`.
- `apps/vscode/src/features/spec-viewer/specViewerProvider.ts`: read the viewer state in `updateContent` on every open and pass it to `generateHtml`.
- `apps/vscode/webview/src/spec-viewer/index.tsx`: apply it with `applyViewerState` before the first render.
