# Feature Specification: Mark a spec or plan that changed since its review

**Source**: #1106

## User Scenarios & Testing

### User Story 1 - An approval goes out of date with the text it covered (Priority: P1)

A reviewer approves a spec by moving on to the plan. Later someone edits the spec. When the reviewer comes back, the spec says "Changed since review" in the viewer and in the sidebar.

**Why this priority**: Today an approval looks valid for text nobody reviewed.

**Independent Test**: Approve a spec, edit it, and look at its page and its row in the Specs list.

**Acceptance Scenarios**:

1. **Given** a spec the reviewer approved, **When** nothing changed, **Then** no mark shows.
2. **Given** that spec, **When** its text changes, **Then** its page says "Changed since review" with the date of the review, and its rail item and its row in the sidebar carry a mark.
3. **Given** an approved spec and an approved plan, **When** only the plan changes, **Then** only the plan is marked.
4. **Given** a marked document, **When** its text goes back to what was reviewed, **Then** the mark is gone.

### User Story 2 - A new review clears the mark (Priority: P1)

The reviewer reads the changed document and presses Mark reviewed, or approves it. The mark goes away in both places, and the comments still show as pending or applied.

**Why this priority**: A mark that cannot be cleared becomes noise.

**Independent Test**: Press Mark reviewed on a marked document that has one pending and one applied comment.

**Acceptance Scenarios**:

1. **Given** a marked plan, **When** the reviewer presses Mark reviewed, **Then** the mark is gone in the viewer and the sidebar.
2. **Given** a marked plan at the plan step, **When** the reviewer approves it, **Then** the mark is gone too.
3. **Given** a pending and an applied comment, **When** the document changes or is reviewed again, **Then** both comments keep their state.

### User Story 3 - Answers and comments start a review (Priority: P2)

A reviewer keeps an assumption, picks an option, or sends comments with Refine, without approving. The assistant then edits the document. The page says it changed since the reviewer read it.

**Why this priority**: Refine is the usual way a reviewed document changes.

**Independent Test**: Send one comment with Refine on a spec never approved, let the file change, and read the page.

**Acceptance Scenarios**:

1. **Given** a spec with no review, **When** the reviewer sends a comment with Refine and the file changes, **Then** the spec is marked.
2. **Given** a marked spec, **When** the reviewer answers one row or refines one comment, **Then** the mark stays, because one row is not the whole document.

### Edge Cases

- A completed or archived spec never shows a mark. Later work is expected to touch it.
- A document nobody reviewed has no mark, and an unattended run records no review.
- A spec from another worktree shows its marks and offers no Mark reviewed.
- Different line endings on another machine are not a change.
- A document that is missing or cannot be read has no mark.
- A record with a review the extension cannot read is treated as no review.

## Requirements

### Functional Requirements

- **FR-001**: The system MUST record which text of the spec or the plan the person approved, when they approve it or press Mark reviewed.
- **FR-002**: The system MUST record a first review when a person answers a review row, picks an option or sends comments with Refine, and MUST NOT let these replace an existing review.
- **FR-003**: The viewer MUST show "Changed since review" on the page and on the rail item of a spec or plan whose text differs from the reviewed one.
- **FR-004**: The sidebar MUST show the same mark on that document's row.
- **FR-005**: A review of one document MUST NOT depend on another document's text.
- **FR-006**: Mark reviewed and approval MUST replace the earlier record, and clear the mark in both places.
- **FR-007**: Comments MUST keep their pending or applied state through all of this.
- **FR-008**: A completed or archived spec MUST NOT show the mark.

## Success Criteria

- **SC-001**: A reviewer sees whether an approval covers the current text without opening the file history.
- **SC-002**: No finished spec in this repository shows a mark.

## Non-goals

- Showing what changed.
- Flagging finished specs whose code later changed. The issue holds that idea and says why.
- Reviews of tasks or other documents.

## Change-level rules

- The record is an optional addition to `.spec-context.json`. Older versions ignore it, and every other field stays as it is.

## Verification plan

- Unit tests for the record, the comparison, each recording moment, the sidebar row and the banner.
- Storybook in dark and light, and the whole loop in a real VS Code window.

## Assumptions

- Moving on to the next step from the viewer's footer is the approval. A step typed into a terminal is not a review.
- A row's answer is not a review of the whole document, so it does not clear a mark.
