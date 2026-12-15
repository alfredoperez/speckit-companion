# Tasks: Specs from other worktrees in the sidebar

## Phase 1: Setup

None: no new dependency or config.

## Phase 2: Foundational

Files: `apps/vscode/src/core/worktrees.ts`, `apps/vscode/src/core/projectRoot.ts`, `apps/vscode/src/core/specDirectoryResolver.ts`, `apps/vscode/src/core/__tests__/worktrees.test.ts`

**Wave 1 — independent (different files):**

- [x] **T001** [P] Export `samePath` · apps/vscode/src/core/projectRoot.ts
- [x] **T002** [P] Parse `git worktree list --porcelain -z` into `{path, tag}`; skip bare, prunable; tag from branch or folder · apps/vscode/src/core/worktrees.ts

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T003** `listOtherWorktrees(projectRoot, git)`: map each to the project subfolder, drop the open folder (realpath + `samePath`) and missing folders; any git failure returns `[]` · apps/vscode/src/core/worktrees.ts
- [x] **T004** `resolveWorktreeSpecs(projectRoot, worktrees)`: run the resolver per worktree; path relative to the project root; set `worktree` · apps/vscode/src/core/specDirectoryResolver.ts

**⟶ Wait, then:**

- [x] **T005** Tests for FR-001, FR-002, FR-003, FR-006: parse branch/detached/bare/prunable, skip self and missing, git failure is empty, a real repo with `git worktree add` lists the worktree's spec with a `..` path · apps/vscode/src/core/__tests__/worktrees.test.ts

## Phase 3: User Story 1 + 2 - See and open a worktree spec (P1)

Files: `apps/vscode/src/features/specs/specExplorerProvider.ts`, `apps/vscode/src/features/specs/__tests__/specExplorerProvider.test.ts`

### Tests

- [x] **T006** [US1] FR-001/FR-002/FR-003: the Specs tree shows a worktree spec with the branch tag in its description, a `+worktree` context value and an id with the tag; a same-named main spec keeps its look · apps/vscode/src/features/specs/__tests__/specExplorerProvider.test.ts
- [x] **T007** [US2] FR-004: the worktree row's open command gets the worktree's absolute folder · apps/vscode/src/features/specs/__tests__/specExplorerProvider.test.ts

### Implementation

- [x] **T008** [US1] Merge worktree specs into `getSpecs()`; tag in description, `+worktree` context suffix stripped by `specLifecycleOf`, tag in the row id, worktree specs left out of the duplicate-name check, spinner keyed on the path · apps/vscode/src/features/specs/specExplorerProvider.ts

**Checkpoint**: worktree specs list, tagged and read-only, and open.

## Phase 4: User Story 3 - Worktrees come and go (P2)

Files: `apps/vscode/src/features/fileWatchers.ts`

### Implementation

- [x] **T009** [US3] FR-005: per-worktree `RelativePattern` watchers on spec records and markdown, and one on the git common dir's `worktrees/*/HEAD`; a list change rebuilds them; every event refreshes the Specs tree · apps/vscode/src/features/fileWatchers.ts

**Checkpoint**: adding or removing a worktree updates the list.

## Phase 5: Polish

Files: `apps/website/src/content/docs/docs/navigate/viewer-and-sidebar.mdx`, `CHANGELOG.md`

**Wave 1 — independent (different files):**

- [x] **T010** [P] FR-007: one paragraph on worktree specs · apps/website/src/content/docs/docs/navigate/viewer-and-sidebar.mdx
- [x] **T011** [P] Changelog line under [Unreleased] · CHANGELOG.md

**⟶ Wait, then:**

- [x] **T012** Validate against Success Criteria: typecheck and jest

## Dependencies & Execution Order

Foundational (T001–T002, then T003–T004, then T005) blocks every story. Phase 3 (T006–T008) and Phase 4 (T009) touch different files and can run in either order. Polish (T010–T011 together, then T012) runs last.
