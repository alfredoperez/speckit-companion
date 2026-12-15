# Specs from other worktrees in the sidebar

**Source**: #1082

## User Scenarios & Testing

### User Story 1 - See a worktree's spec in the main window (Priority: P1)

A developer starts a spec run in a second git worktree and keeps working on `main` in their usual window. The Specs sidebar lists the worktree's spec beside the others, tagged with the worktree's branch. Its step and progress move as the run goes on.

**Why this priority**: following a parallel run without switching windows is the whole request.

**Independent Test**: add a worktree holding a spec folder; the sidebar shows that spec with the worktree's branch as its tag.

**Acceptance Scenarios**:

1. **Given** a project with a second worktree that holds `specs/700-x`, **When** the sidebar loads, **Then** `700-x` shows in the Specs list tagged with that worktree's branch.
2. **Given** a worktree spec in the list, **When** its record changes in the worktree, **Then** the sidebar shows the new step within a refresh.
3. **Given** a spec with the same folder name in the main checkout and in a worktree, **When** the sidebar loads, **Then** both show, and only the worktree one carries a tag.

### User Story 2 - Open a worktree's spec (Priority: P1)

The developer clicks the worktree spec. The viewer opens its documents and status from the worktree's files.

**Why this priority**: a row that opens nothing is not following the run.

**Independent Test**: click the worktree spec; the viewer shows that worktree's `spec.md` and status.

**Acceptance Scenarios**:

1. **Given** a worktree spec, **When** the developer opens it, **Then** the viewer shows the worktree's documents and status.

### User Story 3 - Worktrees come and go (Priority: P2)

The developer adds or removes a worktree. The sidebar follows without a reload.

**Why this priority**: worktrees are short-lived; a stale row misleads.

**Independent Test**: remove the worktree; its spec leaves the list on the next refresh.

**Acceptance Scenarios**:

1. **Given** a listed worktree spec, **When** the worktree is removed, **Then** its spec leaves the list.
2. **Given** a new worktree with a spec, **When** it is added, **Then** its spec joins the list.

## Edge Cases

- The open folder is not a git repository, or git is missing: the list shows only the open folder's specs, with no error.
- A worktree folder no longer exists on disk (pruned or moved): it is skipped.
- The open folder is itself a linked worktree: the main checkout and the other worktrees show, tagged; the open folder is not listed twice.
- A worktree with a detached head: the tag is its folder name.
- A worktree with no spec folders: nothing is added.

## Requirements

### Functional Requirements

- **FR-001**: The sidebar MUST list spec folders found in every other worktree of the project, using the project's spec directory settings.
- **FR-002**: Each worktree spec MUST carry a tag naming its worktree's branch, or its folder name when the head is detached.
- **FR-003**: The open folder MUST NOT appear as a worktree, and its own specs MUST keep their current look, untagged.
- **FR-004**: Opening a worktree spec MUST show that worktree's documents and status.
- **FR-005**: The sidebar MUST refresh when a worktree is added or removed, and when a worktree spec's record changes.
- **FR-006**: When git is missing or the folder is not a repository, the sidebar MUST show the open folder's specs alone and raise no error.
- **FR-007**: The site page on the viewer and sidebar MUST say that specs from other worktrees show, tagged.

### Key Entities

- **Worktree**: a checkout of the same repository in another folder; has a folder and a branch, or a detached head.
- **Spec folder** *(existing)*: now may come from a worktree, which it names.

## Success Criteria

### Measurable Outcomes

- **SC-001**: A spec started in a second worktree appears in the main window's sidebar with no window switch and no setting.
- **SC-002**: With no worktrees, the sidebar lists exactly what it lists today.
- **SC-003**: Removing a worktree removes its specs from the list on the next refresh.

## Non-goals

- Grouping specs by worktree.
- Multi-root workspaces (#1070).
- Creating worktrees (#1084).

## Change-level rules

- No new dependency.
- The open folder still comes from the one project-root helper.

## Verification plan

1. Unit tests: worktree list parsing (branch, detached, missing folder), and the resolver adding tagged worktree specs.
2. In a sandbox, add a worktree with a spec; the sidebar lists it tagged; open it; remove the worktree; it leaves.

## Assumptions

- The tag shows in the row's description, the grey text beside the name, the same place the parent folder shows today.
- Step buttons on a worktree spec decide at plan time between running in that worktree and read-only; the smaller safe choice wins.
- A worktree's record changes are picked up through the same kind of watch the open folder uses.
