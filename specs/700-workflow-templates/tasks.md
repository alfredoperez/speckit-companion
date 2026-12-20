# Tasks: Workflow Templates and a Stated Size

## Phase 1: Foundational

**Wave 1 — independent (different files):**

- [x] **T001** [P] Let the request state the size and print the size with its reason on every run · apps/speckit-extension/nodes/specify/classify-size.md
- [x] **T002** [P] Write the variant that treats the change as small · apps/speckit-extension/nodes/specify/classify-size-simple.md
- [x] **T003** [P] Place a routing change after a size variant · apps/speckit-extension/scripts/build-pipeline.py

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T004** Register the variant and rebuild the specify command · apps/speckit-extension/nodes/specify/_order.yml, apps/speckit-extension/commands/speckit.companion.specify.md

## Phase 2: User Story 1 - Start from a template (P1)

Files: apps/speckit-extension/workflows/presets/, apps/vscode/webview/src/pipeline-builder/

### Tests

- [x] **T005** [P] [US1] Test what each template builds, that it stays editable, and that a routing change reaches a Turbo build (FR-002, FR-003, FR-005, FR-009) · apps/speckit-extension/tests/test_presets.py
- [x] **T006** [P] [US1] Test that the dialog lists Normal and the offered templates (FR-001) · apps/vscode/webview/src/pipeline-builder/__tests__/NewWorkflowModal.test.tsx

### Implementation

- [x] **T007** [P] [US1] Write the two template files · apps/speckit-extension/workflows/presets/more-checks.yml, apps/speckit-extension/workflows/presets/turbo.yml
- [x] **T008** [P] [US1] Rename the shipped start to Normal and show the templates in the story · apps/vscode/webview/src/pipeline-builder/NewWorkflowModal.tsx, apps/vscode/webview/src/pipeline-builder/__stories__/fixtures.ts

**Checkpoint**: five starting points build.

## Phase 3: User Stories 2 and 3 - Turbo and the stated size (P1)

### Tests

- [x] **T009** [US3] Test the size steps' wording: printed line, stated size, high-risk exception, no marker left (FR-004, FR-006, FR-007, FR-008, FR-010) · apps/speckit-extension/tests/test_size_steps.py
- [x] **T010** [US2] Run Turbo and More checks on a small change, and the four sizing requests, in a sample project · specs/700-workflow-templates/

**Checkpoint**: the runs show the right files, path and line.

## Phase 4: Polish

- [x] **T011** [P] Update the docs and changelogs and recapture the dialog · apps/website/src/content/docs/docs/customize/workflow-builder.mdx, apps/website/src/content/docs/docs/steps/index.mdx, apps/speckit-extension/docs/node-model.md, apps/speckit-extension/CHANGELOG.md, CHANGELOG.md, docs/screenshots/generated/builder-preset.png
- [x] **T012** Run the full test and lint suites against the Success Criteria · repository root

## Dependencies & Execution Order

Phase 1 blocks everything. Phase 2 needs T004. Phase 3 needs the templates from Phase 2 for T010. Phase 4 is last.
