# Implementation Plan: Start a new spec in its own git worktree

**Spec**: [spec.md](./spec.md) · **Source**: #1084

## Summary

Specify gains a variant of its folder-resolving node, `resolve-dir-worktree`, that a project picks in the Workflow Builder in place of `resolve-dir`. Being the folder resolver itself, it runs before the spec folder exists, so nothing lands in the main checkout. The work happens in `mint-spec-dir.py` behind a new `--worktree` flag: under the same lock that numbers the folder, it adds a git worktree beside the project on a branch named after the folder, makes the folder inside it, and prints the folder's absolute path. Outside git, or inside a linked worktree, it prints a one-line note and mints in place exactly as today.

## Project Structure

```
apps/speckit-extension/
├── nodes/specify/
│   ├── resolve-dir-worktree.md     # new: the variant node, cd into the worktree, print path and open command
│   └── _order.yml                  # changed: list it as optional and as a variant of resolve-dir
├── scripts/mint-spec-dir.py        # changed: --worktree makes the worktree and the folder inside it, or notes why not
├── tests/test_mint_spec_dir.py     # changed or new: worktree made, branch named, skips, refusals
├── docs/node-model.md              # changed: one row for the new node
└── CHANGELOG.md                    # changed: one [Unreleased] line
```

**Structure Decision**: a variant of `resolve-dir` rather than a separate add-on node, because an add-on cannot be placed before the node that makes the folder, and the variant slot is how `resolve-dir-git` already offers a branch per spec.

## Calls

```diagram
{"title": "Specify with the worktree variant", "nodes": [
 {"id": "node", "label": "resolve-dir-worktree", "note": "specify node"},
 {"id": "mint", "label": "mint-spec-dir.py --worktree", "note": "under the mint lock"},
 {"id": "git", "label": "git worktree add -b <folder>", "note": "beside the project"},
 {"id": "folder", "label": "specs/<folder> in the worktree", "shape": "store"},
 {"id": "skip", "label": "mint in place + note", "note": "no git, or a linked worktree", "tone": "warn"}],
 "edges": [{"from": "node", "to": "mint"}, {"from": "mint", "to": "git"}, {"from": "git", "to": "folder"}, {"from": "mint", "to": "skip", "style": "dashed", "label": "skip"}]}
```

## Constitution Check

| Principle | Assessment |
|---|---|
| Extension isolation (never write `.claude/**` or `.specify/**` for extension features) | PASS: the node runs in the user's project as a spec-kit command; the VS Code extension is untouched. Copying the gitignored companion scripts into the new worktree is the run's own setup, the same files the main checkout already runs. |
| One fact, one owner | PASS: the node is described once in `node-model.md`; the changelog line links nothing new. |
| New pieces are optional nodes | PASS: off by default, offered as a variant. |
| Default body unchanged | PASS: the default order does not name the node, so `build.py --check` and shape parity hold. |

Re-checked after design: unchanged.
