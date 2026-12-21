# Tasks: Say why a spec from another worktree is read-only

## Phase 1: Say why

- [x] **T001** Name the other worktree and send it in both navigation states `apps/vscode/src/core/worktrees.ts`, `apps/vscode/src/features/spec-viewer/specViewerProvider.ts`
- [x] **T002** Draw the read-only banner `apps/vscode/webview/src/spec-viewer/components/ReadOnlyBanner.tsx`
- [x] **T003** Test the worktree name, both payloads and the banner (FR-001, FR-005)

## Phase 2: Offer only what works

- [x] **T004** Drop the footer and hide the writing controls in the document, rail, header and Overview `packages/viewer/styles/_line-actions.css`, `apps/vscode/webview/src/spec-viewer/components/FooterActions.tsx`
- [x] **T005** Keep saved review choices readable and inert `packages/viewer/src/view/docReview.ts`
- [x] **T006** Let navigation messages through the read-only gate `apps/vscode/src/features/spec-viewer/messageHandlers.ts`
- [x] **T007** Test the footer, the inert choices and the gate (FR-002, FR-003, FR-004, FR-005)

## Phase 3: Finish

- [x] **T008** Stories, docs, changelog and changeset
