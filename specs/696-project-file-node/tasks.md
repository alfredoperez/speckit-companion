# Tasks: A project file specify reads before drafting

## Phase 1: User Story 1 - Specify knows what the project is for (P1)

Files: apps/speckit-extension/nodes/specify/project-context.md, apps/speckit-extension/nodes/specify/_order.yml, apps/speckit-extension/docs/node-model.md, apps/speckit-extension/tests/test_node_replacement.py

### Tests

- [x] **T001** [US1] Test FR-001 to FR-004 through the built specify command: offered as an add-on, absent by default, and when picked it carries the file read, the missing-file line, the 60-line warning and the non-goals concern · apps/speckit-extension/tests/test_node_replacement.py

### Implementation

**Wave 1 — independent (different files):**

- [x] **T002** [P] [US1] Write the `project-context` node · apps/speckit-extension/nodes/specify/project-context.md
- [x] **T003** [P] [US1] Add `project-context` under `optional:` · apps/speckit-extension/nodes/specify/_order.yml
- [x] **T004** [P] [US1] Add the node row · apps/speckit-extension/docs/node-model.md

**Checkpoint**: picking the node changes the built specify; the default build does not.

## Phase 2: User Story 2 - A first draft on an existing repo (P2)

Files: apps/speckit-extension/commands/speckit.companion.project.md, apps/speckit-extension/extension.yml, .specify/extensions/.registry, apps/speckit-extension/README.md, apps/speckit-extension/docs/commands.md, apps/website/src/content/docs/docs/reference/commands.mdx, apps/vscode/src/ai-providers/__tests__/codexPromptResolver.test.ts, apps/speckit-extension/tests/test_project_command.py

### Tests

- [x] **T005** [US2] Test FR-005 to FR-007: the body names the five sections, the 60-line cap and refuses to overwrite; the command is in extension.yml with a matching description, in the registry, the README and the commands doc · apps/speckit-extension/tests/test_project_command.py

### Implementation

**Wave 1 — independent (different files):**

- [x] **T006** [P] [US2] Write the command body · apps/speckit-extension/commands/speckit.companion.project.md
- [x] **T007** [P] [US2] Register the command · apps/speckit-extension/extension.yml
- [x] **T008** [P] [US2] Record it in the registry · .specify/extensions/.registry
- [x] **T009** [P] [US2] List it in the README Commands table · apps/speckit-extension/README.md
- [x] **T010** [P] [US2] Add it to the family table and a section, fix the count · apps/speckit-extension/docs/commands.md
- [x] **T011** [P] [US2] Add it to the site reference · apps/website/src/content/docs/docs/reference/commands.mdx
- [x] **T012** [P] [US2] Raise the command count to 23 · apps/vscode/src/ai-providers/__tests__/codexPromptResolver.test.ts

**Checkpoint**: the command is declared everywhere a command must be.

## Phase 3: Polish

- [x] **T013** Add the Unreleased changelog line · apps/speckit-extension/CHANGELOG.md

**⟶ Wait for T013, then:**

- [x] **T014** Run build `--check`, shape parity, the extension pytest, the codex resolver jest test and the changelog voice test against SC-001 to SC-003

## Dependencies & Execution Order

Phase 1 and Phase 2 own disjoint files and can run in either order; Polish follows both. Within each story the implementation wave is one wave, and its test runs once the wave is done.
