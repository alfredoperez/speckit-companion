# Feature Specification: Say why a spec from another worktree is read-only

**Source**: #1098

## User Scenarios & Testing

### User Story 1 - The page says why it is read-only (Priority: P1)

A developer opens a spec tagged with another worktree's branch. The page says it is read-only because it belongs to that worktree, names the branch, and says where to change it.

**Why this priority**: Today the only hint is that some buttons are missing.

**Independent Test**: Open a spec from a second worktree and read the line above the document.

**Acceptance Scenarios**:

1. **Given** a spec in another worktree on branch `feat/700-x`, **When** it opens on a document, **Then** a banner says it is read-only, names `feat/700-x`, and tells the reader to open that worktree to change it.
2. **Given** the same spec, **When** it opens on the Overview or refreshes, **Then** the banner is still there.
3. **Given** a spec in the opened worktree, or a bug or idea page, **When** it opens, **Then** no such banner shows.

### User Story 2 - Only actions that work are offered (Priority: P1)

The same developer sees no Refine, Regenerate, Resume or review buttons, because none of them can act on the other worktree. The links and buttons that remain do what they say.

**Why this priority**: A button that does nothing is the reported bug.

**Independent Test**: Open a spec with pending comments, a quiet run and review parts from another worktree, and press every button left on the page.

**Acceptance Scenarios**:

1. **Given** a spec in another worktree with two pending comments, **When** it opens, **Then** the comments show and no Refine button does, in the page, the footer or the Overview.
2. **Given** a review card, an option card or a verify list in that spec, **When** it renders, **Then** the saved choice still reads, and nothing can be pressed to change it.
3. **Given** that spec, **When** the reader picks the Overview or opens the idea it came from, **Then** the viewer does it.
4. **Given** a spec in the opened worktree with two pending comments, **When** it opens, **Then** the footer shows Refine (2) and it sends them.

### Edge Cases

- The worktree is on a detached commit: the banner names its folder, as the Specs list does.
- Git does not answer: the banner names the folder and the page still opens.

## Requirements

### Functional Requirements

- **FR-001**: The viewer MUST show, on every page of a spec from another worktree, that it is read-only, which worktree it belongs to, and what to do to change it.
- **FR-002**: The viewer MUST hide every control that writes to the spec or sends work to an assistant when the spec belongs to another worktree.
- **FR-003**: The viewer MUST still show the saved comments and choices of that spec.
- **FR-004**: Navigation and links left on that page MUST work.
- **FR-005**: A spec in the opened worktree MUST keep Refine and every other action, and bug and idea pages MUST keep every action that works on them.

## Success Criteria

- **SC-001**: No visible button on a spec from another worktree is dropped by the message gate.
- **SC-002**: The reader learns the owning branch without leaving the page.

## Non-goals

- Acting on the other worktree from this window.
- A button that opens the other worktree.

## Change-level rules

- The extension writes nothing to another worktree's spec.

## Verification plan

- Unit tests for the banner, the hidden controls, the message gate and the provider's payloads.
- Storybook in dark and light. The banner in a real VS Code window.

## Assumptions

- The branch comes from git, like the tag in the Specs list, not from the spec's record, which can be out of date.

## Approach

The provider already knows a spec is in another checkout. It adds that worktree's name to the navigation state, and the page draws the banner from it. The footer is not drawn at all for such a spec, which also removes Refine, because Refine is added into the footer. Controls inside the document are hidden by the read-only styles that already hide the comment buttons. The message gate lets the read-only navigation messages through for these specs only.
