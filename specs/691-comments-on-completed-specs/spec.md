# Review comments on completed specs

**Source**: #1077

## User Scenarios & Testing

### User Story 1 - Comment on a completed spec (Priority: P1)

A reader opens a spec that an auto run finished. They hover a line, see the comment button, write a note, and send it to Refine. The spec's documents change; the spec stays completed.

**Why this priority**: auto runs end at completed, so today most specs cannot be reviewed at all.

**Independent Test**: open a completed spec, hover a line, add a comment, edit it, delete it, and press Refine on one.

**Acceptance Scenarios**:

1. **Given** a completed spec, **When** the reader hovers a line, **Then** the comment button shows.
2. **Given** a completed spec with a comment, **When** the reader edits, deletes or refines it, **Then** the action works as it does on an active spec.
3. **Given** a completed spec, **When** a comment is refined, **Then** the spec's status is still completed.

### User Story 2 - Archived specs and reports stay read-only (Priority: P2)

An archived spec and a bug or idea report keep showing their comments, with no way to add or change them.

**Why this priority**: archive means "put away"; reports are read-only by design.

**Independent Test**: open an archived spec and a bug report; no comment button shows and existing cards have no Edit, Delete or Refine.

**Acceptance Scenarios**:

1. **Given** an archived spec, **When** the reader hovers a line, **Then** no comment button shows.
2. **Given** a bug report panel, **When** the reader hovers a line, **Then** no comment button shows.

## Edge Cases

- A completed spec with comments from before the change: they show with Edit, Delete and Refine.
- Striking a line on a completed spec works the same as on an active one.

## Requirements

### Functional Requirements

- **FR-001**: The viewer MUST offer add, edit, delete and Refine for review comments on a completed spec.
- **FR-002**: Refining a comment on a completed spec MUST NOT change the spec's status.
- **FR-003**: The viewer MUST keep archived specs and read-only report panels free of comment-writing controls.
- **FR-004**: The site page on review comments MUST say completed specs take comments and archived specs do not.

## Success Criteria

### Measurable Outcomes

- **SC-001**: On a completed spec, a reader adds, edits, deletes and refines a comment with no extra step.
- **SC-002**: On an archived spec and a report panel, zero comment-writing controls show.

## Non-goals

- Moving a completed spec back to an earlier status.
- Comments on archived specs.

## Change-level rules

- Status never moves backward in `.spec-context.json`.

## Verification plan

1. Unit test: the read-only check is false for completed, true for archived and for a report page.
2. Open the completed-spec story and hover a line: the button shows.

## Assumptions

- The reporter's spec was completed; the issue does not say so, but nothing else hides the button on 0.42.0.
- "Works for bugs as well" in the issue means bug specs, not the read-only report panel, which stays read-only.

## Approach

- `apps/vscode/webview/src/spec-viewer/editor/readOnly.ts`: `isReadOnly()` is true only for a read-only page or an archived spec.
- `packages/viewer/styles/_line-actions.css`: drop the `completed` selectors that hide the buttons and the hover.
- `apps/vscode/webview/src/spec-viewer/editor/__tests__/readOnly.test.ts`: cover completed, archived and a report page.
- `apps/website/src/content/docs/docs/steps/review-with-comments.mdx`: the read-only line names archived specs only.
- `CHANGELOG.md`: one `[Unreleased]` line.
