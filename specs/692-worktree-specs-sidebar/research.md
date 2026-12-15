# Research: Specs from other worktrees in the sidebar

## Path shape for a worktree spec

**Decision**: keep `SpecDirectoryInfo.path` relative to the open folder, with `..` segments when the worktree sits outside it.
**Rationale**: about 20 call sites do `path.join(projectRoot, spec.path)`. A relative path with `..` resolves to the worktree through every one of them, so none changes.
**Alternatives considered**: an absolute path (`path.join` would glue it under the root); a `root` field on every entry (touches every call site).

## Step buttons on a worktree spec

**Decision**: read-only. The row's context value gets a `+worktree` suffix, which the anchored step and Resume menu patterns do not match, and `specLifecycleOf` strips it so the row still expands into its documents.
**Rationale**: the run lives in the worktree's own window and terminal. Dispatching from the main window would need a per-spec working folder through every provider, which is #1070's work.
**Alternatives considered**: running steps in the worktree's folder (large, touches dispatch).

## Finding worktrees

**Decision**: `git worktree list --porcelain -z` through the existing `GitRunner`, in a pure parser. Skip the open folder (compared with `samePath` after `realpath`), `bare` and `prunable` entries, and folders missing on disk. Tag with the branch minus `refs/heads/`, or the folder name when detached. Any git failure returns no worktrees.
**Rationale**: the runner is already injected and tested this way in the freshness check; failing to an empty list keeps today's sidebar.
**Alternatives considered**: reading `.git/worktrees/*/gitdir` by hand (re-implements git).

## Project root below the repository top

**Decision**: map each worktree to `worktree + relative(repoTop, projectRoot)`, using `rev-parse --show-toplevel` from the open folder.
**Rationale**: a project can sit in a subfolder of the repository; its specs sit at the same subfolder in every worktree.

## Keeping rows current

**Decision**: one `RelativePattern` watcher per worktree on `**/.spec-context.json` and `**/*.md` under its spec root, plus one on `<git common dir>/worktrees/*/HEAD`; any event refreshes the tree, and a worktree-list change rebuilds the per-worktree watchers.
**Rationale**: plain glob watchers only see the open folder.

## Same-name specs

**Decision**: worktree entries are left out of the duplicate-name check, and their row id includes the tag.
**Rationale**: only the worktree row carries a tag; the main row keeps today's look and id.
