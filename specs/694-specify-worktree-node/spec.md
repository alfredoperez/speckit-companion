# Feature Specification: Start a new spec in its own git worktree

**Source**: #1084

## User Scenarios & Testing

### User Story 1 - A new spec gets its own worktree (Priority: P1)

A developer wants two specs running at once without them editing the same files. They switch on the worktree node for specify in the Workflow Builder. The next time they start a spec, specify first makes a git worktree on a new branch named after the spec, and the spec folder, its run record and every later step land in that worktree. Specify ends by printing the worktree's path and the command that opens it, so the developer can carry on there.

**Why this priority**: this is the whole request. Without it, people tell the agent each time or rely on its memory.

**Independent Test**: switch the node on, run specify on a git project, and check that a new worktree exists on a new branch, that the spec folder sits inside it and not in the main checkout, and that the path and open command were printed.

**Acceptance Scenarios**:

1. **Given** the node is switched on and the project is a git repository's main checkout, **When** specify runs, **Then** a new worktree exists on a new branch named after the spec folder, and the spec folder and its record are inside that worktree.
2. **Given** that run, **When** it finishes, **Then** the output names the worktree's path and the command to open it.
3. **Given** that run, **When** the main checkout is inspected, **Then** it holds no new spec folder and its branch did not change.

### User Story 2 - It steps aside when a worktree makes no sense (Priority: P1)

A developer runs specify where a new worktree cannot or should not be made: the folder is not a git repository, or the run is already inside a linked worktree. Specify says why in one line and carries on in the current folder, exactly as it does without the node.

**Why this priority**: a node that fails a run outside git, or nests worktrees, would be worse than no node.

**Independent Test**: switch the node on, run specify in a folder with no git, and in an existing linked worktree; each prints the skip note and makes the spec in place.

**Acceptance Scenarios**:

1. **Given** the node is on and the folder is not a git repository, **When** specify runs, **Then** it prints a one-line note that no worktree was made and why, and the spec is made in the current folder.
2. **Given** the node is on and the run is inside a linked worktree, **When** specify runs, **Then** it prints a one-line note and makes the spec in that worktree, with no new worktree.

### User Story 3 - It stays off unless asked (Priority: P2)

A project that never switches the node on sees no change: specify's default body is the same as before.

**Why this priority**: new workflow pieces stay optional until a bench proves them.

**Independent Test**: build the commands with default settings and compare specify's body with the one before this change.

**Acceptance Scenarios**:

1. **Given** default settings, **When** the commands are built, **Then** specify's body is byte-identical to before.
2. **Given** the Workflow Builder, **When** a developer opens specify's nodes, **Then** the worktree node is offered as an optional node with a one-line summary.

## Edge Cases

- The folder the worktree would use already exists: stop with a note naming it, never overwrite it.
- A branch with the spec folder's name already exists: stop with a note, never reuse or reset it.
- The main checkout has uncommitted changes: the worktree is made from the last commit, and the note says the uncommitted work stayed behind.
- `git worktree add` fails for any other reason: print git's message and stop before any spec folder is made, so nothing is half-made.
- A detached HEAD: the worktree branches from the current commit.

## Requirements

### Functional Requirements

- **FR-001**: Specify MUST offer a worktree node that is off by default and that a project switches on in the Workflow Builder.
- **FR-002**: When on, the node MUST run before the spec folder is made, and MUST make a new git worktree on a new branch named after the spec folder.
- **FR-003**: When on, the spec folder, its run record and every later step of that run MUST be in the new worktree, and the main checkout MUST get no spec folder.
- **FR-004**: When it makes a worktree, specify MUST print the worktree's path and the command to open it.
- **FR-005**: When the folder is not a git repository, or the run is already inside a linked worktree, the node MUST print a one-line note and the run MUST continue in the current folder as if the node were off.
- **FR-006**: The node MUST never overwrite an existing folder or reuse an existing branch; on either it MUST stop with a note before any spec folder is made.
- **FR-007**: With default settings, specify's built body MUST stay byte-identical to before this change.

### Key Entities

- **Worktree node**: an optional specify node; its id, a short name and a one-line summary the Workflow Builder shows.

## Success Criteria

### Measurable Outcomes

- **SC-001**: With the node on, one specify run on a git main checkout yields a new worktree holding the spec, with zero new files in the main checkout.
- **SC-002**: With the node on, a run outside git or inside a linked worktree completes with a spec and one skip note, in 100% of runs.
- **SC-003**: With default settings, the built specify body differs from before by zero bytes.

## Non-goals

- Making a worktree for any step other than specify.
- Removing or cleaning up worktrees after a spec is done.
- Opening the new worktree in an editor automatically.
- Turning the node on by default.

## Change-level rules

- No new dependency.
- No version bump; the change goes under the spec-kit extension's own changelog `[Unreleased]`.
- Nothing in the VS Code extension changes.

## Verification plan

1. Build the commands with defaults; `build.py --check` and the shape parity check pass with specify unchanged.
2. A test assembles specify with the node switched on and checks the node's text sits before the folder-resolving node and names the skip cases.
3. By hand: in a throwaway git repo, switch the node on, run specify, and check the worktree, the branch, the spec folder inside it, the printed path and open command, and a clean main checkout. Repeat in a non-git folder and in a linked worktree.

## Assumptions

- The worktree goes in a sibling folder of the project, named `<project folder>-<spec folder>`, so tools that scan the project never see it.
- The open command printed is `code <path>` for VS Code, plus the plain path for any other editor.
- The new branch is named exactly as the spec folder (for example `694-specify-worktree-node`), matching the branch-per-spec variant of resolve-dir.
- The spec number is taken across `specs/` and every local and remote branch, the way the branch variant numbers, so a worktree's number never collides with the main checkout's.

## Verbatim Constraints

- Branch name: the spec folder's name.
- Worktree folder: `<project folder>-<spec folder>`, beside the project folder.
