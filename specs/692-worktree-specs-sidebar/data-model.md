# Data model: Specs from other worktrees in the sidebar

## Worktree (new, in memory only)

One other checkout of the project's repository, read from `git worktree list --porcelain -z`.

| Field | Meaning | Rule |
|---|---|---|
| `path` | absolute folder of the worktree | must exist on disk; never the open folder (same path after `realpath`) |
| `tag` | label shown on its specs | branch without `refs/heads/`; folder name when detached |

Skipped: `bare` and `prunable` entries.

## Spec directory entry (existing, one field added)

`SpecDirectoryInfo { name, path, worktree? }`

| Field | Meaning | Rule |
|---|---|---|
| `path` | spec folder relative to the open folder | may start with `..` for a worktree outside it |
| `worktree` | the worktree's `tag` | absent for the open folder's own specs |

A worktree entry is read-only in the sidebar: no step or Resume action, no duplicate-name label, and an id that includes `worktree`.
