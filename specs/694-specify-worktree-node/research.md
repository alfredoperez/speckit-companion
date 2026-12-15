# Research: Start a new spec in its own git worktree

## Variant of resolve-dir, not an add-on node

- **Decision**: ship `resolve-dir-worktree` as a variant of `resolve-dir`.
- **Rationale**: the worktree must exist before the folder is made. An add-on is placed by its `reads:` and cannot precede the node that makes the folder; a variant replaces it in place. `resolve-dir-git` already uses this slot for "a branch per spec".
- **Alternatives considered**: an add-on node before `resolve-dir` (cannot be ordered first, and would leave `resolve-dir` minting in the main checkout).

## Number and worktree in one locked script call

- **Decision**: `mint-spec-dir.py --worktree` computes the folder name under the existing mint lock, counting branches, then runs `git worktree add -b <folder name> <worktree path>` and mints the folder inside the worktree with that same name.
- **Rationale**: one call keeps numbering race-safe (the lock covers the branch claim) and works for both sequential and timestamp numbering. The worktree's `.specify/feature.json` points at the new folder so later steps resolve it there.
- **Alternatives considered**: a "peek" flag plus `--number` in the worktree (two calls, a race between them, and `--number` has no timestamp form); creating the worktree on a temporary name and renaming it (two renames, more failure points).

## Where the worktree goes

- **Decision**: beside the project, `<parent>/<project folder>-<spec folder>`.
- **Rationale**: tools that scan the project (test runners, type-checkers, file watchers) never see it. The Specs sidebar already lists specs from other worktrees.
- **Alternatives considered**: a folder inside the project such as `.worktrees/` (needs a gitignore entry, and every scanning tool must learn to skip it).

## Skips and refusals

- **Decision**: not a git repository, or `git rev-parse --git-dir` differs from `--git-common-dir` (a linked worktree): print `[companion] No worktree: <why>; making the spec here.` to stderr and mint in place. An existing worktree path or branch: refuse with a note and mint nothing.
- **Rationale**: the run must never fail just because git is absent, and must never overwrite a folder or reuse a branch.

## Companion scripts in the new worktree

- **Decision**: copy files under `.specify/` that the worktree lacks from the main checkout, never overwriting a file the worktree already has.
- **Rationale**: `.specify/extensions/companion/` is often untracked, so a fresh worktree would have no capture scripts and every later step's record write would fail. Copying only missing files keeps the worktree's committed `.specify/` exactly as committed.
- **Alternatives considered**: reinstalling the extension in the worktree (needs the `specify` CLI and network), or requiring `.specify/` to be committed (breaks many existing projects).

## Under auto

- **Decision**: no change to auto. Auto mints the folder before it hands specify a named target, so the variant sees a target and takes the "use it" path.
- **Rationale**: the request is a specify node. A worktree for auto runs is a separate change.
