# Tasks: finish the post-0.44 UI review

**Scale note**: about 40 files in four areas. No story waits on another. Watch the undo (T011) and the send guard (T021).

## Phase 1: Setup

- [x] **T001** Install this worktree's own packages and the local spec-kit extension · package-lock.json

## Phase 2: User Story 1 - Read a code change in colour (P1)

Files: `packages/viewer/src/core/markdown/diff.ts`, `packages/viewer/src/view/highlighting.ts`, `packages/viewer/styles/_report-pages.css`, `packages/viewer/styles/_code.css`

### Tests

**Wave 1 — independent (different files):**

- [x] **T002** [P] [US1] FR-002 and FR-004: HTML in a changed line stays text, and each of two files gets a tab without its `---` and `+++` lines · packages/viewer/src/core/markdown/__tests__/renderer.test.ts
- [x] **T003** [P] [US1] FR-001 and FR-002: a `.ts` diff wears the code colours on added, removed and kept lines, and HTML in it stays text after colouring · packages/viewer/src/view/__tests__/highlighting.test.ts
- [x] **T004** [P] [US1] FR-003: every code colour on a tinted line measures 4.5:1 in the light and dark themes · packages/viewer/src/view/__tests__/diffContrast.test.ts

### Implementation

**⟶ Wait for Wave 1 to finish, then:**

**Wave 2:**

- [x] **T005** [US1] Give each file its tab and its language · packages/viewer/src/core/markdown/diff.ts

**⟶ Wait for Wave 2 to finish, then:**

**Wave 3 — independent (different files):**

- [x] **T006** [P] [US1] Colour a diff's two sides hunk by hunk · packages/viewer/src/view/highlighting.ts
- [x] **T007** [P] [US1] Lift the comment colour on tinted lines · packages/viewer/styles/_report-pages.css

**Checkpoint**: a diff reads in colour on its own.

## Phase 3: User Story 2 - Lose nothing in the Workflow Builder (P1)

Files: `apps/vscode/src/features/pipeline-builder/builderPanel.ts`, `apps/vscode/src/features/pipeline-builder/stockGuard.ts`, `apps/vscode/webview/styles/pipeline-builder.css`, and in `apps/vscode/webview/src/pipeline-builder/`: `index.tsx`, `Header.tsx`, `StatusLine.tsx`, `BuildBar.tsx`, `StockBoard.tsx`, `StockHookModal.tsx`, `StockDocuments.tsx`, `NewWorkflowModal.tsx`, `DocumentModal.tsx`, `SetupDialog.tsx`, `RunDialog.tsx`, `DecisionForm.tsx`, `HookModal.tsx`, `Canvas.tsx`, `NodePopover.tsx`, `Inspector.tsx`, `ProjectMenu.tsx`

### Tests

**Wave 1 — independent (different files):**

- [x] **T008** [P] [US2] FR-011 and FR-013: removing your own hook offers Undo, Undo puts the file back, refuses after a later edit, and a switch says it runs after Build · apps/vscode/tests/unit/pipeline-builder/builderPanel.spec.ts
- [x] **T009** [P] [US2] FR-012: typed text in New workflow, Document sections, Add from a URL and Run is reported as a draft · apps/vscode/webview/src/pipeline-builder/__tests__/Drafts.test.tsx
- [x] **T010** [P] [US2] FR-013, FR-014, FR-016 and FR-018: the header, the decision form, disabled buttons and node facts say what they must · apps/vscode/webview/src/pipeline-builder/__tests__/BuilderWords.test.tsx

### Implementation

**⟶ Wait for Wave 1 to finish, then:**

**Wave 2 — independent (different files):**

- [x] **T011** [P] [US2] Offer Undo for your own hooks and fix the messages · apps/vscode/src/features/pipeline-builder/builderPanel.ts
- [x] **T012** [P] [US2] Replace the leftover words · apps/vscode/src/features/pipeline-builder/stockGuard.ts
- [x] **T013** [P] [US2] Report drafts from the four dialogs · apps/vscode/webview/src/pipeline-builder/NewWorkflowModal.tsx
- [x] **T014** [P] [US2] Header, status line and disabled reasons · apps/vscode/webview/src/pipeline-builder/Header.tsx
- [x] **T015** [P] [US2] One layout for a node's facts · apps/vscode/webview/src/pipeline-builder/NodePopover.tsx

**⟶ Wait for Wave 2 to finish, then:**

**Wave 3:**

- [x] **T016** [US2] Narrow rules, purple, add button, status line and label case (FR-015, FR-017, FR-019, FR-020) · apps/vscode/webview/styles/pipeline-builder.css

**Checkpoint**: the builder loses nothing and says what is true.

## Phase 4: User Story 3 - Send a command once from the Copilot board (P1)

Files: `server.mjs`, `prompts.mjs`, `public/app.js` and `public/styles.css` in `apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/`

### Tests

- [x] **T017** [US3] FR-021, FR-023 and FR-024: two presses of converge send one command, the drawn layout survives, and one spec reads "1 spec" · apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/__tests__

### Implementation

**⟶ Wait for Wave 1 to finish, then:**

**Wave 2 — independent (different files):**

- [x] **T018** [P] [US3] Say "1 spec" · apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/prompts.mjs
- [x] **T019** [P] [US3] Dates, drawn layout and Escape (FR-008) · apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/public/app.js
- [x] **T020** [P] [US3] Segments, wrapping and one green (FR-022) · apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/public/styles.css
- [x] **T021** [P] [US3] Hold a sent converge · apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/server.mjs

**Checkpoint**: one press sends one command.

## Phase 5: User Story 4 - One word, date and count everywhere (P2)

Files: `packages/viewer/src/core/markdown/ledger/tasks.ts`, `packages/viewer/src/core/markdown/ledger/specDoc.ts`, `packages/viewer/src/core/markdown/preprocessors.ts`, `packages/viewer/src/view/components/TimelineEvent.tsx`, `packages/viewer/styles/_ledger-tasks.css`, `packages/viewer/styles/_overview-dossier.css`, `apps/vscode/src/features/specs/specStatusLabel.ts`, `apps/vscode/src/features/workflows/workflowManager.ts`, `apps/vscode/webview/styles/_install-banner.css`, `apps/vscode/webview/src/spec-viewer/components/ChangedSinceReviewBanner.tsx`

### Tests

- [x] **T022** [US4] FR-007, FR-008, FR-009 and FR-010: counts, dates, status words and form words · packages/viewer/src/core/markdown/ledger/__tests__

### Implementation

**⟶ Wait for Wave 1 to finish, then:**

**Wave 2 — independent (different files):**

- [x] **T023** [P] [US4] Counts read "n of m" · packages/viewer/src/core/markdown/ledger/tasks.ts
- [x] **T024** [P] [US4] Dates read one way · packages/viewer/src/view/components/TimelineEvent.tsx
- [x] **T025** [P] [US4] Id columns fit (FR-006) · packages/viewer/styles/_ledger-tasks.css
- [x] **T026** [P] [US4] The sidebar uses the viewer's words · apps/vscode/src/features/specs/specStatusLabel.ts
- [x] **T027** [P] [US4] Same workflow names, placeholder and a green banner button (FR-005) · apps/vscode/webview/styles/_install-banner.css

**Checkpoint**: one spec reads the same in every place.

## Phase 6: User Story 5 - Understand each Project setup row (P3)

Files: `apps/vscode/src/features/pipeline-builder/projectSetup.ts`, `apps/vscode/src/features/pipeline-builder/keepingSpecs.ts`, `apps/vscode/src/protocol/setup.ts`, `apps/vscode/webview/src/pipeline-builder/KeepingSpecs.tsx`, `apps/vscode/webview/src/pipeline-builder/SetupList.tsx`, `apps/vscode/webview/src/pipeline-builder/ProjectSetup.tsx`

### Tests

- [x] **T028** [US5] FR-025, FR-026 and FR-027: the undo line for any ignored folder, a bundle's description, one preset's priority, no arrow on an empty row, the tabs' name · apps/vscode/webview/src/pipeline-builder/__tests__/ProjectSetup.test.tsx

### Implementation

**⟶ Wait for Wave 1 to finish, then:**

**Wave 2 — independent (different files):**

- [x] **T029** [P] [US5] Bundle description and priority words · apps/vscode/src/features/pipeline-builder/projectSetup.ts
- [x] **T030** [P] [US5] Name the ignored folders and how to undo it · apps/vscode/webview/src/pipeline-builder/KeepingSpecs.tsx
- [x] **T031** [P] [US5] No arrow on an empty row, and the tabs' name · apps/vscode/webview/src/pipeline-builder/SetupList.tsx

**Checkpoint**: every row explains itself.

## Phase 7: Polish

- [x] **T032** Update the stories, the site pages, the changelogs and the changeset · CHANGELOG.md
- [x] **T033** Regenerate the captures and the canvas and mod bundles · content/media/web
- [x] **T034** Run the type check, lint and the full suite once against the Success Criteria · package.json

## Dependencies & Execution Order

Setup comes first. The five stories do not wait on each other. Polish waits for all of them. In each story the tests come first, then the waves in order.
