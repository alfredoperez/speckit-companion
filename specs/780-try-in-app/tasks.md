# Tasks: Try the requirements in the running app

## Phase 1: Foundational

Files: `apps/speckit-extension/scripts/run-app.py`, `apps/speckit-extension/scripts/package-manifest.py`, `.vscodeignore`, `apps/speckit-extension/tests/test_run_app.py`

### Tests

- [x] **T001** Test the script through its command line: it starts an app and stops all of it (FR-009), gives up on a command that ends early or never answers and leaves nothing running (FR-008, FR-009), leaves a server that already answers alone (FR-010), and refuses an address on another machine (FR-011) · apps/speckit-extension/tests/test_run_app.py

### Implementation

**⟶ Wait for T001 to finish, then:**

- [x] **T002** Write `start`, `stop` and the guard process with its two time limits · apps/speckit-extension/scripts/run-app.py

**⟶ Wait for T002 to finish, then:**

- [x] **T003** Put the script on both packing lists · apps/speckit-extension/scripts/package-manifest.py, .vscodeignore

**Checkpoint**: an app starts and stops from the command line.

## Phase 2: User Story 1 - A dead button is caught (P1)

Files: `apps/speckit-extension/nodes/implement/try-in-app.md`, `apps/speckit-extension/nodes/implement/_order.yml`, `apps/speckit-extension/tests/test_try_in_app.py`, `apps/speckit-extension/tests/test_requirements_check.py`, `apps/speckit-extension/tests/test_presets.py`

### Tests

- [x] **T004** [US1] Test that no shipped workflow has the node (FR-001), that the builder offers it with a name and a one-sentence summary (FR-012), that a project that adds it gets it after `check-requirements` in the built command (FR-002), and that it names what a worker gets and the limit of five (FR-004, FR-005) · apps/speckit-extension/tests/test_try_in_app.py

### Implementation

**⟶ Wait for T004 to finish, then:**

- [x] **T005** [US1] Write the node: the skips, the choice of requirements, the worker's brief, the three results, the fix and retry, the record (FR-003 to FR-008) · apps/speckit-extension/nodes/implement/try-in-app.md

**⟶ Wait for T005 to finish, then:**

- [x] **T006** [US1] List it as optional and update the add-on tests · apps/speckit-extension/nodes/implement/_order.yml, apps/speckit-extension/tests/test_requirements_check.py, apps/speckit-extension/tests/test_presets.py

**Checkpoint**: a project can turn the step on and build its command.

## Phase 3: User Story 2 - No app, no false proof (P1)

Files: `apps/speckit-extension/nodes/implement/verify-manually.md`

- [x] **T007** [US2] Test that the open step the node writes holds a spec with a clean requirements check at `implemented` (FR-008) · apps/speckit-extension/tests/test_try_in_app.py

**⟶ Wait for T007 to finish, then:**

- [x] **T008** [US2] Keep the steps already in `verify.md` when the hand check writes its own · apps/speckit-extension/nodes/implement/verify-manually.md

**Checkpoint**: an unchecked requirement keeps the spec open.

## Phase 4: Polish

Files: the docs, the changelog

**Wave 1 — independent (different files):**

- [x] **T009** [P] Document the step and the two keys on the site · apps/website/src/content/docs/docs/steps/index.mdx, apps/website/src/content/docs/docs/customize/workflow-builder.mdx
- [x] **T010** [P] Add the node's row and the `app` keys · apps/speckit-extension/docs/node-model.md
- [x] **T011** [P] Add the Unreleased line · apps/speckit-extension/CHANGELOG.md

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T012** Run a real sandbox: a dead button is caught with a screenshot (SC-001), a broken start command ends at `implemented` (SC-002), nothing is left running (SC-003). Then run the test and lint suites · evidence in the verify note

## Dependencies & Execution Order

Foundational blocks both stories. Story 1 blocks Story 2, because Story 2 tests the step's own text. Polish comes last, and T012 waits for its wave.
