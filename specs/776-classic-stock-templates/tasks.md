# Tasks: Classic matches Spec Kit's own templates

## Phase 1: Foundational

- [x] **T001** Pin the three templates of Spec Kit 1.5.1 with their version · apps/speckit-extension/tests/fixtures/spec-kit-1.5.1/

**Checkpoint**: The stock headings are on disk to compare with.

## Phase 2: User Story 1 - The three documents have the stock shape (P1)

Files: apps/speckit-extension/nodes/, apps/speckit-extension/workflows/presets/classic.yml, apps/speckit-extension/fragments/technical-context-classic.md, apps/speckit-extension/scripts/dispatch-briefs.py, apps/speckit-extension/tests/test_presets.py, apps/speckit-extension/tests/test_dispatch_briefs.py

### Tests

- [x] **T002** [US1] FR-001 to FR-004, FR-007: build Classic and read the commands: stock template named, no Companion section, no plan blocks; a workflow saved from the old Classic builds · apps/speckit-extension/tests/test_presets.py
- [x] **T003** [US1] FR-002: a new entity under the stock Key Entities heading still gets a data model · apps/speckit-extension/tests/test_dispatch_briefs.py

### Implementation

**Wave 1 — independent (different files):**

- [x] **T004** [P] [US1] Spec nodes for Classic, offered as variants · apps/speckit-extension/nodes/specify/
- [x] **T005** [P] [US1] Plan nodes for Classic, offered as variants · apps/speckit-extension/nodes/plan/
- [x] **T006** [P] [US1] Tasks node for Classic, offered as a variant · apps/speckit-extension/nodes/tasks/
- [x] **T007** [P] [US1] Read Key Entities under its stock heading · apps/speckit-extension/scripts/dispatch-briefs.py
- [x] **T008** [P] [US1] Bring the Technical Context fragment to the 1.5.1 wording · apps/speckit-extension/fragments/technical-context-classic.md

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T009** [US1] Point Classic at its nodes and templates; apply the owner's answer on small changes (FR-009) · apps/speckit-extension/workflows/presets/classic.yml

**Checkpoint**: A Classic build asks for the stock documents and every other build is unchanged.

## Phase 3: User Story 2 - Classic cannot drift unnoticed (P2)

Files: apps/speckit-extension/tests/test_classic_headings.py

- [x] **T010** [US2] FR-005: compare Classic's headings with the pinned ones, then break one heading and see it fail · apps/speckit-extension/tests/test_classic_headings.py

**Checkpoint**: Drift in any of the three documents fails the suite.

## Phase 4: User Story 3 - The words match the workflow (P3)

Files: apps/website/src/content/docs/docs/customize/pick-a-workflow.mdx, apps/website/src/content/docs/docs/customize/workflow-builder.mdx, apps/vscode/webview/src/pipeline-builder/__stories__/fixtures.ts, apps/speckit-extension/CHANGELOG.md

- [x] **T011** [US3] FR-008: say what Classic does on the site, in the picker fixture and in the changelog · apps/website/src/content/docs/docs/customize/

**Checkpoint**: The picker, the site and the changelog say the same thing.

## Phase 5: Polish

- [x] **T012** FR-006: build every workflow, compare with the copies made before the change, then run the full suite once · apps/speckit-extension/tests/

## Dependencies & Execution Order

T001 comes first. Story 1 comes before stories 2 and 3, which read its result. In story 1, wave 1 blocks T009. Polish comes last.
