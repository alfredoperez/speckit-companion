# Data Model: Start a new spec in its own git worktree

## Worktree node

A specify node file, `apps/speckit-extension/nodes/specify/resolve-dir-worktree.md`.

| Field | Value |
|---|---|
| `id` | `resolve-dir-worktree` |
| `name` | Resolve the spec folder, in its own worktree |
| `summary` | One line the Workflow Builder shows |
| `kind` | `control` |
| `command` | `specify` |
| `reads` | `[]` |

Listed in `nodes/specify/_order.yml` under `optional:` and under `variants:` as a stand-in for `resolve-dir`. Not in `order:`, so the default body is unchanged.

## Worktree made for a spec

| Attribute | Rule |
|---|---|
| Branch | the spec folder's name, new; refused if it exists |
| Path | `<project parent>/<project folder>-<spec folder>`; refused if it exists |
| Spec folder | `specs/<spec folder>` inside the worktree |
| `.specify/feature.json` | in the worktree, pointing at that folder |

No state is stored beyond what git and the spec folder already hold.
