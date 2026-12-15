# Tasks: Follow Extends and Replaces between specs

## Phase 1: Setup

None: no new tooling or config.

## Phase 2: Foundational

Files: `packages/viewer/src/contract/viewer.ts`, `packages/viewer/src/contract/schemas.ts`, `packages/viewer/src/contract/viewerState.ts`, `apps/vscode/src/core/types/specContext.ts`, `apps/vscode/src/features/specs/specLineage.ts`, `apps/vscode/src/features/specs/__tests__/specLineage.test.ts`

**Wave 1 — independent (different files):**

- [x] **T001** [P] Add the `openSpecFolder` action to `ViewerAction` and to `VIEWER_MESSAGE_TYPES` · packages/viewer/src/contract/viewer.ts, packages/viewer/src/contract/schemas.ts
- [x] **T002** [P] Add `extendsIsSpec`, `supersedesIsSpec`, `replacedBy`, `extendedBy` to the package viewer state and the host copy · packages/viewer/src/contract/viewerState.ts, apps/vscode/src/core/types/specContext.ts
- [x] **T003** [P] Lineage module: `resolveSpecLink` (real path or unique bare name, never `:` or outside the specs), `buildLineage` (reverse links, no self-links, unparseable records skipped), cached `lineageIndex` and `invalidateLineage` · apps/vscode/src/features/specs/specLineage.ts

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T004** Tests for the lineage module: `specs/x`, `./specs/x/` and bare `x` resolve; a missing folder, `../outside`, a symlink out and a non-spec folder do not; reverse links list every newer spec; a self-link adds nothing · apps/vscode/src/features/specs/__tests__/specLineage.test.ts

## Phase 3: User Stories 1 and 2 - Overview links both ways (P1)

Files: `packages/viewer/src/view/components/OverviewDossier.tsx`, `apps/vscode/src/features/spec-viewer/specViewerProvider.ts`, `apps/vscode/src/features/spec-viewer/messageHandlers.ts`, `apps/vscode/src/features/fileWatchers.ts`, `apps/vscode/webview/src/spec-viewer/components/__tests__/OverviewDossier.test.tsx`, `apps/vscode/src/features/spec-viewer/__tests__/messageHandlers.test.ts`, `apps/vscode/webview/src/spec-viewer/components/ActivityPanel.stories.tsx`

**Independent Test**: open a spec that extends another; click Extends; the other spec opens. Open the older one; it shows Replaced by or Extended by.

### Tests

- [x] **T005** [P] [US1] FR-001/FR-002: the Overview shows Extends and Replaces as buttons that send `openSpecFolder` when the host flags them, and as plain text when it does not · apps/vscode/webview/src/spec-viewer/components/__tests__/OverviewDossier.test.tsx
- [x] **T006** [P] [US2] FR-003/FR-004: the Overview shows `Replaced by` and `Extended by` rows listing each newer spec by name, each sending `openSpecFolder`; neither row shows when empty; names stay text · apps/vscode/webview/src/spec-viewer/components/__tests__/OverviewDossier.test.tsx
- [x] **T007** [P] [US1] FR-001/FR-002: the `openSpecFolder` handler opens a spec folder through `speckit.openSpec`, and refuses a missing folder, `../`, a symlink out and a non-spec folder · apps/vscode/src/features/spec-viewer/__tests__/messageHandlers.test.ts

### Implementation

**Wave 1 — independent (different files):**

- [x] **T008** [P] [US1] [US2] Overview: link buttons for Extends and Replaces, `Replaced by` and `Extended by` rows, the context block shows when only reverse links exist · packages/viewer/src/view/components/OverviewDossier.tsx
- [x] **T009** [P] [US1] `openSpecFolder` handler re-resolves with `resolveSpecLink` and runs `speckit.openSpec` · apps/vscode/src/features/spec-viewer/messageHandlers.ts
- [x] **T010** [P] [US1] [US2] `readViewerState` fills the four fields from the lineage index in its own try, skipped for worktree specs · apps/vscode/src/features/spec-viewer/specViewerProvider.ts
- [x] **T011** [P] [US2] A spec record change drops the cached lineage index · apps/vscode/src/features/fileWatchers.ts
- [x] **T012** [P] [US1] [US2] Story with links both ways · apps/vscode/webview/src/spec-viewer/components/ActivityPanel.stories.tsx

**Checkpoint**: the Overview links both ways and opens specs.

## Phase 4: User Story 3 - Spot a replaced spec in the sidebar (P2)

Files: `apps/vscode/src/features/specs/specExplorerProvider.ts`, `apps/vscode/src/features/specs/__tests__/specExplorerProvider.test.ts`

### Tests

- [x] **T013** [US3] FR-005: a replaced spec's row description includes `replaced by <name>`, kept with the duplicate-name folder text; an unreplaced row is unchanged · apps/vscode/src/features/specs/__tests__/specExplorerProvider.test.ts

### Implementation

- [x] **T014** [US3] Build the replaced-by map from the records the root already reads (own specs only) and append it to the row description · apps/vscode/src/features/specs/specExplorerProvider.ts

**Checkpoint**: the sidebar marks replaced specs.

## Phase 5: Polish

Files: `apps/website/src/content/docs/docs/steps/index.mdx`, `CHANGELOG.md`, `.changeset/flow-forward-links.md`, `apps/copilot-canvas/` vendor

**Wave 1 — independent (different files):**

- [x] **T015** [P] FR-006: a flow-forward section on Extends, Replaces and their reverse rows · apps/website/src/content/docs/docs/steps/index.mdx
- [x] **T016** [P] Changelog line and viewer changeset · CHANGELOG.md, .changeset/flow-forward-links.md

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T017** Rebuild the canvas vendor copy (`npm run canvas:build`), then validate against the Success Criteria: typecheck, jest, viewer package tests · apps/copilot-canvas/

## Dependencies & Execution Order

Foundational (T001–T003, then T004) blocks every story. Phase 3: tests T005–T007, then Wave 1 T008–T012. Phase 4: T013 then T014; it touches different files from Phase 3 and can run beside it. Polish: T015–T016 together, then T017.
