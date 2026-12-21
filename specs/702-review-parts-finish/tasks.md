# Tasks: Finish the review parts and the first viewer fixes

> **Scale note**: about 25 files across the viewer, the webview, the host, three nodes, Storybook and the desktop check. Phase 2's contract change is the only shared file between stories.

## Phase 1: Setup

- [x] **T001** Add the saved-filters fixture (spec, plan, verify steps) · apps/vscode/tests/fixtures/plan-blocks/004-saved-filters/
- [x] **T002** [P] Add the `shot-review-parts` real-window step · tooling/scripts/desktop-check.mjs

## Phase 2: Foundational

- [x] **T003** Widen `runDocRefinement` with optional `ids` and `verifyResult` with `skip` · packages/viewer/src/contract/viewer.ts

## Phase 3: User Story 1 - The review parts read the way a reviewer expects (P1)

Files: packages/viewer/src/core/markdown/ledger/reviewDocs.ts, packages/viewer/src/core/markdown/ledger/specDoc.ts, packages/viewer/styles/_doc-review.css, packages/viewer/styles/_ledger-spec.css, packages/viewer/src/view/highlighting.ts, apps/speckit-extension/nodes/specify/review-first.md, apps/speckit-extension/nodes/specify/code-gaps.md, apps/speckit-extension/nodes/plan/review-first.md, apps/speckit-extension/commands/

### Tests

- [ ] **T004** [P] [US1] FR-001, FR-003, FR-004: "Decisions needed" and "Review this first" both render the card, tagged Spec or Plan, with no buttons on Must not break · packages/viewer/src/core/markdown/__tests__/reviewDocs.test.ts
- [ ] **T005** [P] [US1] FR-002, FR-011: the spec card renders before the story list, and the document title, meta and chip are hidden under the page header · packages/viewer/src/core/markdown/__tests__/ledgerSpec.test.ts
- [ ] **T006** [P] [US1] FR-005, FR-006: a One way group renders a settled card with no radios; a picture's code stays inside one emitted line · packages/viewer/src/core/markdown/__tests__/reviewDocs.test.ts

### Implementation

**Wave 1 — independent (different files):**

- [ ] **T007** [P] [US1] Rename the headings the three review nodes write, then rebuild the commands · apps/speckit-extension/nodes/
- [ ] **T008** [P] [US1] Review card: new heading, Spec/Plan tags, buttons only on the assumption; settled card; one-line pictures · packages/viewer/src/core/markdown/ledger/reviewDocs.ts
- [ ] **T009** [P] [US1] Story index under the User Scenarios heading · packages/viewer/src/core/markdown/ledger/specDoc.ts
- [ ] **T010** [P] [US1] Diagram theme from the viewer tokens with thicker lines · packages/viewer/src/view/highlighting.ts

**⟶ Wait for Wave 1 to finish, then:**

- [ ] **T011** [US1] Thumbnail SVG scaling, settled card styles; hide the repeated header parts · packages/viewer/styles/_doc-review.css, packages/viewer/styles/_ledger-spec.css

**Checkpoint**: the saved-filters spec and plan render their review parts correctly in the real window.

## Phase 4: User Story 2 - A hand check can be skipped (P1)

Files: apps/vscode/src/features/spec-viewer/docReviewWrites.ts, apps/vscode/src/features/spec-viewer/messageHandlers.ts, packages/viewer/src/view/docReview.ts

### Tests

- [ ] **T012** [P] [US2] FR-007, FR-008: skip writes and clears the reason; pass and fail clear it · apps/vscode/src/features/spec-viewer/__tests__/docReviewWrites.test.ts
- [ ] **T013** [P] [US2] FR-008: a skipped row renders "Skipped" with its reason and counts as skipped, never passed · packages/viewer/src/core/markdown/__tests__/reviewDocs.test.ts
- [ ] **T014** [P] [US2] FR-007: Skip asks for a reason; cancel writes nothing · apps/vscode/src/features/spec-viewer/__tests__/docReviewHandlers.test.ts

### Implementation

**Wave 1 — independent (different files):**

- [ ] **T015** [P] [US2] `applyVerifyResult` handles skip and the Skipped section · apps/vscode/src/features/spec-viewer/docReviewWrites.ts
- [ ] **T016** [P] [US2] Skip prompt in `handleVerifyResult` · apps/vscode/src/features/spec-viewer/messageHandlers.ts
- [ ] **T017** [P] [US2] Skip button and skipped counts on the page · packages/viewer/src/view/docReview.ts

**Checkpoint**: skipping a step in the Extension Development Host writes the reason and shows it.

## Phase 5: User Story 3 - Shared actions behave and read the same (P2)

Files: apps/vscode/webview/src/spec-viewer/editor/refinements.ts, apps/vscode/webview/src/spec-viewer/components/footer/CatalogFooter.tsx, apps/vscode/webview/src/spec-viewer/components/InlineEditor.tsx, apps/vscode/src/features/spec-viewer/footerActions.ts, apps/vscode/src/features/workflows/workflowManager.ts, packages/viewer/styles/_base.css, packages/viewer/styles/_footer.css

### Tests

- [ ] **T018** [P] [US3] FR-013: refine with ids sends only those comments · apps/vscode/src/features/spec-viewer/__tests__/messageHandlers.test.ts
- [ ] **T019** [P] [US3] FR-014: the narrow menu lists Archive and Regenerate · apps/vscode/webview/src/spec-viewer/components/footer/__tests__/CatalogFooter.test.tsx

### Implementation

- [ ] **T020** [P] [US3] Refine on a card sends its id; the host filters by ids · apps/vscode/webview/src/spec-viewer/editor/refinements.ts
- [ ] **T021** [P] [US3] Narrow Other actions menu · apps/vscode/webview/src/spec-viewer/components/footer/CatalogFooter.tsx, packages/viewer/styles/_base.css
- [ ] **T022** [P] [US3] Sentence case labels and "Mark complete" · footerActions.ts, workflowManager.ts, InlineEditor.tsx

## Phase 6: User Story 4 - Diagrams and the page read cleanly (P2)

Files: packages/viewer/styles/_ledger-plan.css, packages/viewer/styles/_ledger-research.css, packages/viewer/styles/_ledger-tasks.css, packages/viewer/styles/_ledger.css

- [ ] **T023** [P] [US4] FR-009, FR-010 tests: "unverified" marker, requirements eyebrow is the only heading · packages/viewer/src/core/markdown/__tests__/
- [ ] **T024** [P] [US4] Remove the colored stripes · packages/viewer/styles/_ledger-*.css

## Phase 7: Polish

- [ ] **T025** Load Mermaid in Storybook and add the review states as stories · .storybook/main.ts, apps/vscode/webview/src/spec-viewer/markdown/ReviewComponents.stories.tsx
- [ ] **T026** Changelogs, viewer changeset, site docs for Skip and the renamed sections · CHANGELOG.md, apps/speckit-extension/CHANGELOG.md, .changeset/
- [ ] **T027** Rebuild the canvas and mod, recapture the clips · apps/copilot-canvas/, content/media/
- [ ] **T028** Validate against the Success Criteria: real-window shots, type check, lint, the related tests

## Dependencies & Execution Order

Setup → Foundational (T003) → US1, US2, US3, US4 (independent of each other) → Polish. In US1, Wave 1 blocks T011. US2, US3 and US4 are single waves.
