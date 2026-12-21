# Tasks: Spec chain card

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md)

## Phase 2: Foundational

The chain's shape and layout serve every story, so they come first.

**Wave 1 — independent (different files):**

- [x] **T001** [P] Add `SpecChain` and `SpecChainNode`, and remove the four host-only link fields · packages/viewer/src/contract/viewerState.ts
- [x] **T002** [P] Mirror the same change on the extension's own viewer state · apps/vscode/src/core/types/specContext.ts
- [x] **T003** [P] Move the header's status wording into the core · packages/viewer/src/core/statuses.ts, packages/viewer/src/view/components/SpecHeader.tsx

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T004** Write the layout tests: order, path choice, folds, long path, loops, outside folders, no numbers, both links to one spec · packages/viewer/src/core/__tests__/specChain.test.ts

**⟶ Wait for T004 to finish, then:**

- [x] **T005** Write the layout and the one-record chain · packages/viewer/src/core/specChain.ts, packages/viewer/src/core/index.ts

## Phase 3: User Story 1 - See a feature's history in one place (P1)

Files: packages/viewer/src/core/stateDerivation.ts, packages/viewer/src/core/overviewAvailability.ts, apps/vscode/src/features/specs/specLineage.ts, apps/vscode/src/features/spec-viewer/specViewerProvider.ts, packages/viewer/src/view/components/SpecChainSection.tsx, packages/viewer/src/view/components/ActivityPanel.tsx, packages/viewer/src/view/index.ts, packages/viewer/styles/_spec-chain.css, apps/copilot-canvas/overview-entry.tsx

**Goal**: A linked spec shows its chain below Intent, and pressing a name opens that spec.

**Independent Test**: Open the second of two linked specs and follow the link to the first.

### Tests

**Wave 1 — independent (different files):**

- [x] **T006** [P] [US1] FR-002, FR-009: the host's chain holds every joined spec, keeps outside folders as text and skips an unreadable record · apps/vscode/src/features/specs/__tests__/specLineage.test.ts
- [x] **T007** [P] [US1] FR-001, FR-004, FR-005, FR-006, FR-010: the card's rows, marks, links, folds and empty case, through the rendered card · apps/vscode/webview/src/spec-viewer/components/__tests__/SpecChainSection.test.tsx
- [x] **T008** [P] [US1] FR-009: the canvas shows the links it knows as text, after Intent, with no inline style · apps/copilot-canvas/tests/render.test.mjs

### Implementation

**⟶ Wait for the tests to be written, then Wave 2 — independent (different files):**

- [x] **T009** [P] [US1] Return the whole chain for a spec · apps/vscode/src/features/specs/specLineage.ts
- [x] **T010** [P] [US1] Derive the one-record chain, and count a chain as something to show · packages/viewer/src/core/stateDerivation.ts, packages/viewer/src/core/overviewAvailability.ts
- [x] **T011** [P] [US1] Draw the card: rows, lines, dots, folds, narrow panes, high contrast · packages/viewer/src/view/components/SpecChainSection.tsx, packages/viewer/styles/_spec-chain.css, packages/viewer/styles/viewer.css

**⟶ Wait for Wave 2 to finish, then Wave 3 — independent (different files):**

- [x] **T012** [P] [US1] Send the chain to the viewer · apps/vscode/src/features/spec-viewer/specViewerProvider.ts
- [x] **T013** [P] [US1] Place the card after Intent in the viewer and the canvas · packages/viewer/src/view/components/ActivityPanel.tsx, packages/viewer/src/view/index.ts, apps/copilot-canvas/overview-entry.tsx

**Checkpoint**: The card shows in VS Code and the canvas, and links open in VS Code.

## Phase 4: User Story 2 - Keep a branching or long history short (P2)

Files: apps/vscode/webview/src/spec-viewer/components/SpecChain.stories.tsx, apps/vscode/webview/src/spec-viewer/components/ActivityPanel.stories.tsx

**Goal**: Side branches and long gaps fold into one line each.

**Independent Test**: The nine-spec and twelve-spec stories match the approved board.

### Tests

- [x] **T014** [US2] FR-003, FR-007, FR-008, FR-011, FR-012: a story for each approved state, looked at in light, dark and high contrast, wide and narrow, against the board · apps/vscode/webview/src/spec-viewer/components/SpecChain.stories.tsx, apps/vscode/webview/src/spec-viewer/components/ActivityPanel.stories.tsx

**Checkpoint**: Every approved state has a matching story.

## Phase 5: User Story 3 - Read the link facts in one place (P3)

Files: packages/viewer/src/view/components/OverviewDossier.tsx, apps/vscode/webview/src/spec-viewer/components/__tests__/OverviewDossier.test.tsx

**Goal**: The four link rows leave Intent.

**Independent Test**: A spec with a source and links shows Source in Intent and the links only in the card.

### Tests

- [x] **T015** [US3] FR-013: Intent shows none of the four rows, keeps the other four, and draws no empty box for a spec with only links · apps/vscode/webview/src/spec-viewer/components/__tests__/OverviewDossier.test.tsx

### Implementation

**⟶ Wait for T015 to finish, then:**

- [x] **T016** [US3] Remove the rows and the two helpers only they used · packages/viewer/src/view/components/OverviewDossier.tsx

**Checkpoint**: No link fact shows twice.

## Phase 6: Polish

**Wave 1 — independent (different files):**

- [x] **T017** [P] Update the two site pages that describe the links · apps/website/src/content/docs/docs/steps/index.mdx, apps/website/src/content/docs/docs/results/the-overview.mdx
- [x] **T018** [P] Add the changelog lines and the package changeset · CHANGELOG.md, apps/copilot-canvas/CHANGELOG.md, .changeset/spec-chain.md

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T019** Rebuild the canvas and mod bundles and the clips · apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/vendor, apps/claude-mod/hooks/vendor, content/media

**⟶ Wait for T019 to finish, then:**

- [x] **T020** Run the full test and lint suites and check the Success Criteria · specs/699-spec-chain-card/spec.md

## Dependencies & Execution Order

Foundational blocks every story. Story 1 draws the card, so Story 2's stories and Story 3's removal come after it. Polish is last.

- **Foundational**: types and wording, then layout tests, then layout.
- **Story 1**: tests, then data and card, then wiring.
- **Story 2**: one task.
- **Story 3**: test, then removal.
- **Polish**: docs and changelogs, then generated files, then the full suite.
