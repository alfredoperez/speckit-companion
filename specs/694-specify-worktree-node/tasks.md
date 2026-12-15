# Tasks: Start a new spec in its own git worktree

**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md)

## Phase 2: Foundational

Files: `apps/speckit-extension/scripts/mint-spec-dir.py`

- [x] **T001** `--worktree`: under the mint lock, name the folder counting branches, refuse an existing worktree path or branch, run `git worktree add -b <folder> <parent>/<project>-<folder>`, copy `.specify/` files the worktree lacks, mint the folder inside it and point its `feature.json` at it, print the absolute folder path, and on stderr the worktree path and `code <path>`; outside git or inside a linked worktree, note why on stderr and mint in place · apps/speckit-extension/scripts/mint-spec-dir.py

**⟶ Wait for Phase 2 to finish, then the story phases (disjoint files):**

## Phase 3: User Story 1 - A new spec gets its own worktree (P1)

Files: `apps/speckit-extension/tests/test_mint_spec_dir.py`, `apps/speckit-extension/nodes/specify/resolve-dir-worktree.md`

**Independent Test**: in a throwaway git repo, `--worktree` makes a sibling worktree on a branch named after the folder, with the folder inside it.

### Tests

- [x] **T002** [P] [US1] FR-002/FR-003/FR-004: in a real git repo's main checkout, `--worktree` makes `<project>-<folder>` beside it on branch `<folder>`, the folder and `feature.json` are inside it, the main checkout has no new folder and the same branch, and stderr names the path and `code <path>` · apps/speckit-extension/tests/test_mint_spec_dir.py
- [x] **T003** [P] [US1] FR-006: an existing worktree path, or an existing branch with the folder's name, stops the run with a note and no folder anywhere · apps/speckit-extension/tests/test_mint_spec_dir.py

### Implementation

- [x] **T004** [US1] The variant node: call `mint-spec-dir.py --worktree --branches`, move the run into the worktree for every later command, relay the path and open command, stamp the start and store the request as `resolve-dir` does · apps/speckit-extension/nodes/specify/resolve-dir-worktree.md

**Checkpoint**: a specify run with the variant makes the spec in its own worktree.

## Phase 4: User Story 2 - It steps aside when a worktree makes no sense (P1)

Files: `apps/speckit-extension/tests/test_mint_worktree_skips.py`

### Tests

- [x] **T005** [US2] FR-005: with `--worktree`, a folder with no git and a linked worktree each mint in place, print one note naming why, and make no new worktree · apps/speckit-extension/tests/test_mint_worktree_skips.py

**Checkpoint**: skips proven against real folders.

## Phase 5: User Story 3 - It stays off unless asked (P2)

Files: `apps/speckit-extension/nodes/specify/_order.yml`, `apps/speckit-extension/tests/test_node_replacement.py`

### Tests

- [x] **T006** [P] [US3] FR-001/FR-007: `resolve-dir-worktree` is offered as a variant of `resolve-dir` with a summary, and the default specify body does not contain it · apps/speckit-extension/tests/test_node_replacement.py

### Implementation

- [x] **T007** [P] [US3] List the node under `optional:` and under `variants:` for `resolve-dir` · apps/speckit-extension/nodes/specify/_order.yml

**Checkpoint**: the Workflow Builder offers it; defaults unchanged.

## Phase 6: Polish

Files: `apps/speckit-extension/docs/node-model.md`, `apps/speckit-extension/CHANGELOG.md`

- [x] **T008** [P] One `node-model.md` row and one `[Unreleased]` changelog line · apps/speckit-extension/docs/node-model.md, apps/speckit-extension/CHANGELOG.md

**⟶ Wait, then:**

- [x] **T009** Validate against the Success Criteria: `build.py --check`, `check_shape_parity.py`, the extension's pytest suite · apps/speckit-extension/

## Dependencies & Execution Order

Foundational T001 blocks every story. Phase 3: tests T002–T003, then T004. Phase 4: T005. Phase 5: T006 and T007 together. Phases 3–5 own disjoint files and can run side by side. Polish: T008, then T009.
