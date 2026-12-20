# Tasks: Honest Close-out

**Input**: `spec.md`, `plan.md`, `research.md`, `data-model.md`

## Phase 1: Setup

No setup. The branch and the installed commands are in place.

## Phase 2: Foundational

Files two stories share, so they are built before any story.

**Wave 1 — independent (different files):**

- [x] **T001** [P] Add `requirements_check` and `least_sure` to the record's contract and JSON schema, and the earlier decisions to the view state · packages/viewer/src/contract/specContext.ts, packages/viewer/src/contract/schemas.ts, packages/viewer/src/contract/viewerState.ts, apps/vscode/src/core/types/spec-context.schema.json, apps/vscode/src/core/types/specContext.ts
- [x] **T002** [P] Give the check the linked specs' decisions, the `conflict` verdict and how it closes, and ask for who ran it · apps/speckit-extension/nodes/implement/check-requirements.md
- [x] **T003** [P] Record who ran the check, what a failed worker left and the answer to the doubt question, and hand each reviewer the rubric · apps/speckit-extension/nodes/implement/record-verified.md

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T004** Pick both facts from the record, ignoring malformed ones, and export the decision reader · packages/viewer/src/core/stateDerivation.ts

**⟶ Wait for T004, then:**

- [x] **T005** Draw the check and doubt lines in Verified and the earlier decisions after Decisions · packages/viewer/src/view/components/OverviewDossier.tsx, packages/viewer/src/view/components/ActivityPanel.tsx, packages/viewer/styles/_overview-dossier.css

## Phase 3: User Story 1 - See how the requirements were checked (P1)

Files: apps/speckit-extension/scripts/capture.py, apps/speckit-extension/scripts/write-context.py, apps/speckit-extension/scripts/receipts.py

### Tests

- [x] **T006** [P] [US1] FR-001, FR-002, FR-003, FR-004, FR-006, FR-012: run the writer and the receipts from the command line for a worker, a session after an empty worker, a skip, a bad value and an old record · apps/speckit-extension/tests/test_close_out.py
- [x] **T007** [P] [US1] FR-005: render the Overview with each fact, with a malformed one and with none · apps/vscode/webview/src/spec-viewer/components/__tests__/OverviewDossier.test.tsx

### Implementation

**⟶ Wait for the tests, then:**

- [x] **T008** [US1] Write both facts from `--batch` and refuse an unknown way to run · apps/speckit-extension/scripts/capture.py, apps/speckit-extension/scripts/write-context.py
- [x] **T009** [US1] Print both facts after the review depth · apps/speckit-extension/scripts/receipts.py

**Checkpoint**: a maintainer reads who checked the requirements in the receipts and the Overview.

## Phase 4: User Story 2 - Catch a broken earlier decision (P1)

Files: none of its own; T002 carries the rule.

### Tests

- [x] **T010** [US2] FR-007, FR-008, FR-010: the built command names both links, reads the earlier record in place and lists the conflict verdict · apps/speckit-extension/tests/test_requirements_check.py
- [x] **T011** [US2] FR-008, SC-003, SC-004: in a copy of the linked sample project, break one earlier decision and hand the check to a fresh worker; the earlier record stays the same · copy of ~/dev/sandboxes/forward-specs

**Checkpoint**: a change that breaks an earlier decision is named before the step closes.

## Phase 5: User Story 3 - Read the earlier decisions from the new spec (P2)

Files: apps/vscode/src/features/specs/specLineage.ts, apps/vscode/src/features/spec-viewer/specViewerProvider.ts, apps/vscode/webview/src/spec-viewer/components/ActivityPanel.stories.tsx

### Tests

- [x] **T012** [P] [US3] FR-009, FR-010: both links, a link to itself, an unknown folder, an unreadable record and an empty list · apps/vscode/src/features/specs/__tests__/specLineage.test.ts
- [x] **T013** [P] [US3] FR-009: the section lists every decision under the earlier spec's name, and the name opens it · apps/vscode/webview/src/spec-viewer/components/__tests__/EarlierDecisions.test.tsx

### Implementation

**⟶ Wait for the tests, then:**

- [x] **T014** [US3] Read the linked specs' decisions and put them on the view state · apps/vscode/src/features/specs/specLineage.ts, apps/vscode/src/features/spec-viewer/specViewerProvider.ts
- [x] **T015** [US3] Add a story for the check lines and one for the earlier decisions · apps/vscode/webview/src/spec-viewer/components/ActivityPanel.stories.tsx

**Checkpoint**: the linked sample's Overview lists its 10 earlier decisions.

## Phase 6: User Story 4 - A leaner independent review (P2)

Files: apps/speckit-extension/commands/reference/review-rubric.md, .specify/companion.yml

### Tests

- [x] **T016** [US4] FR-011: the rubric ships, says each rule and the built command hands it over · apps/speckit-extension/tests/test_review_rubric.py

### Implementation

- [x] **T017** [US4] Write the rubric and point this repository's review hook at it · apps/speckit-extension/commands/reference/review-rubric.md, .specify/companion.yml

**Checkpoint**: each reviewer starts from the same page of rules.

## Phase 7: Polish

- [ ] **T018** Rebuild the implement command and the board's vendored viewer · apps/speckit-extension/commands/speckit.companion.implement.md, apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/vendor/
- [ ] **T019** Update the docs, changelogs and changeset · apps/website/src/content/docs/docs/results/the-overview.mdx, apps/website/src/content/docs/docs/steps/index.mdx, apps/speckit-extension/docs/node-model.md, CHANGELOG.md, apps/speckit-extension/CHANGELOG.md, .changeset/earlier-decisions.md
- [ ] **T020** Run the full test and lint suites against the Success Criteria · repository root

## Dependencies & Execution Order

Foundational blocks every story. Stories 1 to 4 share no file, so they can run in any order. Polish comes last.

- Foundational: T001 to T003 together, then T004, then T005.
- Story 1: T006 and T007, then T008 and T009.
- Story 2: T010, then T011 once T018 has rebuilt the command.
- Story 3: T012 and T013, then T014 and T015.
- Story 4: T016, then T017.
- Polish: T018, T019, then T020.
