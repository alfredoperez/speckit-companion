# Tasks: Mark a spec or plan that changed since its review

## Phase 1: Foundational

- [x] **T001** Add `reviews` to the record's types and schemas, `reviewChanges` to the navigation state and the `markReviewed` message · packages/viewer/src/contract/, apps/vscode/src/core/types/spec-context.schema.json
- [x] **T002** FR-001, FR-002, FR-005, FR-008: record, first-review rule, comparison, line endings, unreadable record, finished specs · apps/vscode/src/features/specs/__tests__/documentReviews.test.ts
- [x] **T003** The review record and its comparison · apps/vscode/src/features/specs/documentReviews.ts

## Phase 2: User Story 1 - An approval goes out of date with the text it covered (P1)

### Tests

- [x] **T004** [US1] FR-001, FR-003, FR-004: approve records, the payload and the row carry the mark, the banner and the rail badge show it · apps/vscode/src/features/spec-viewer/__tests__/documentReviewFlow.test.ts, apps/vscode/webview/src/spec-viewer/components/__tests__/ChangedSinceReviewBanner.test.tsx

### Implementation

- [x] **T005** [US1] Record the approved document in the approve handler · apps/vscode/src/features/spec-viewer/messageHandlers.ts
- [x] **T006** [US1] Send the marks in both navigation states · apps/vscode/src/features/spec-viewer/specViewerProvider.ts, apps/vscode/src/features/spec-viewer/html/generator.ts
- [x] **T007** [US1] Banner and rail badge · apps/vscode/webview/src/spec-viewer/components/ChangedSinceReviewBanner.tsx, packages/viewer/src/view/components/StepTab.tsx
- [x] **T008** [US1] Mark on the document row · apps/vscode/src/features/specs/specExplorerProvider.ts

**Checkpoint**: approve, edit, and both places show the mark.

## Phase 3: User Stories 2 and 3 - A new review clears it; answers start one (P1, P2)

### Tests

- [x] **T009** [US2] FR-006, FR-007: Mark reviewed replaces the record and leaves comments alone · apps/vscode/src/features/spec-viewer/__tests__/documentReviewFlow.test.ts
- [x] **T010** [US3] FR-002: an answer, a pick and a Refine start a review and do not replace one · apps/vscode/src/features/spec-viewer/__tests__/documentReviewFlow.test.ts

### Implementation

- [x] **T011** [US2] [US3] Mark reviewed, and first reviews from answers, picks and Refine · apps/vscode/src/features/spec-viewer/messageHandlers.ts

## Phase 4: Polish

- [x] **T012** Stories and a real-window step for the whole loop · apps/vscode/webview/src/spec-viewer/components/ChangedSinceReviewBanner.stories.tsx, tooling/scripts/desktop-check.mjs
- [x] **T013** Site page, changelog, changeset and rebuilt bundles · apps/website/src/content/docs/docs/navigate/viewer-and-sidebar.mdx, CHANGELOG.md
- [x] **T014** Run the suites against the Success Criteria

## Dependencies & Execution Order

Phase 1 blocks both story phases. Phases 2 and 3 share the message handlers, so they run in order. Polish comes last.
