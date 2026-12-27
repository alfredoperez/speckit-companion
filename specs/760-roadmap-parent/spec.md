# A spec split into slices is a list, not a spec to plan

**Source**: #1269

## User Scenarios & Testing

### User Story 1 - Go from the parent to a slice (Priority: P1)

A person opens a big change that was split. The page offers its next slice, and no step of its own.

**Why this priority**: Plan on the parent builds the change that was split on purpose.

**Independent Test**: open a parent with three slices, in VS Code and on the board.

**Acceptance Scenarios**:

1. **Given** a parent, **When** it opens, **Then** no Plan, Approve or Regenerate shows, and one button opens the first slice that is not done.
2. **Given** a person kept one spec, **When** it opens, **Then** Plan still shows.
3. **Given** a parent, **When** resume runs on it, **Then** it names the next slice and starts nothing.
4. **Given** a parent in another worktree, **When** it opens, **Then** its Roadmap shows and its links open that worktree's specs.

### Edge Cases

- Every slice is done: the button says so and opens nothing.
- The project is a subfolder of the repository: the same subfolder of the worktree is read.

## Requirements

- **FR-001**: A parent MUST offer no step of its own in VS Code, on the board and in the Claude Code panel.
- **FR-002**: A parent MUST name its first slice that is not done.
- **FR-003**: Resume MUST start nothing on a parent.
- **FR-004**: A spec in another worktree MUST show the specs it links to from that worktree, and open them there.

## Success Criteria

- **SC-001**: One check decides what a parent is, for every app.

## Non-goals

- A button on the board that opens the slice

## Change-level rules

- "Keep one spec" is recorded under the same decision id, so the id alone never makes a parent.

## Verification plan

- A test for each requirement, and pictures of the footer and the Roadmap card.

## Assumptions

- The next slice is the first one, in build order, that is not completed or archived.

## Approach

- `isRoadmapParent` and `nextSlice` in `packages/viewer/src/core`, read by the footer, the board and the mod.
- `projectRootIn` in `apps/vscode/src/core/worktrees.ts` finds the project's folder in a spec's own worktree.
- `status-context.py` answers for a parent before it looks at steps.
