# Tasks: Group the Specs list by project

## Phase 1: Foundational

**Wave 1 — independent (different files):**

- [x] **T001** [P] FR-007: the project list changes when a folder or its Spec Kit files come or go, with its test · apps/vscode/src/core/projectRoot.ts, apps/vscode/src/core/__tests__/projectRoot.test.ts
- [x] **T002** [P] FR-008: leave out worktrees that are open as projects, with its test · apps/vscode/src/core/worktrees.ts, apps/vscode/src/core/__tests__/worktrees.test.ts

## Phase 2: User Story 1 - See which project each spec belongs to (P1)

Files: specExplorerProvider.ts, specKitExtensionInstallCommands.ts, specViewerProvider.ts

### Tests

- [x] **T003** [US1] FR-001, FR-002, FR-003, FR-006, FR-009: two projects with the same spec path, an empty one, two with one name, one without Companion, a filter by name, and one project · apps/vscode/src/features/specs/__tests__/specsByProject.test.ts

### Implementation

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T004** [US1] Project rows, the project on every row, ids, filter and running mark · apps/vscode/src/features/specs/specExplorerProvider.ts
- [x] **T005** [P] [US1] Install into the project asked for, from the row and from the viewer's banner · apps/vscode/src/speckit/specKitExtensionInstallCommands.ts, apps/vscode/src/features/spec-viewer/specViewerProvider.ts

**Checkpoint**: two open projects show two rows with their own groups.

## Phase 3: User Story 2 - An action touches only the spec it was asked for (P1)

Files: specCommands.ts, selectionContextKeys.ts

### Tests

- [x] **T006** [US2] FR-004, FR-005, SC-001: real folders on disk that share a spec path, every row action on the second, a selection across both and a group · apps/vscode/src/features/specs/__tests__/rowOwningProject.test.ts

### Implementation

- [x] **T007** [US2] One function from a row to its folder, used by every action, and the project's name in the questions · apps/vscode/src/features/specs/specCommands.ts, apps/vscode/src/features/specs/selectionContextKeys.ts

**Checkpoint**: deleting the second project's `001-login` leaves the first one's in place.

## Phase 4: User Story 3 - The list stays current and searchable (P2)

Files: fileWatchers.ts, extension.ts

- [x] **T008** [US3] FR-007: watch the worktrees of every open project, and rebuild when projects change, with its test · apps/vscode/src/features/fileWatchers.ts, apps/vscode/tests/unit/features/fileWatchers.spec.ts
- [x] **T009** [US3] FR-003, FR-007: refresh the list when Companion or a project comes or goes · apps/vscode/src/extension.ts

## Phase 5: Polish

- [x] **T010** Site page, configuration page and changelog · apps/website/src/content/docs/docs/navigate/viewer-and-sidebar.mdx, CHANGELOG.md
- [x] **T011** Type check, lint and suites against the Success Criteria

## Dependencies & Execution Order

Phase 1 blocks the rest. Phase 3 needs the project on each row from Phase 2. Phase 4 needs Phase 1. Polish comes last. Wave 1's two tasks are independent, and T005 can run beside T004.
