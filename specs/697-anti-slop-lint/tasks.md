# Tasks: Lint against agent slop

## Phase 1: Foundational

**Wave 1 — independent (different files):**

- [x] **T001** [P] Vendor the four rules, their shared helpers, an entry, licence and provenance (FR-001) · tooling/oxlint/anti-slop/
- [x] **T002** [P] Add pinned devDependencies and the lint script (FR-002, FR-006) · package.json, package-lock.json

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T003** Add the Oxlint config with the plugin, the four rules as errors, default categories off and the ignores (FR-002) · .oxlintrc.json

## Phase 2: User Story 1 - CI catches low-evidence casts (P1)

Files: apps/vscode/tests/integration/antiSlopLint.test.ts, apps/vscode/src/features/specs/specContextReader.ts, apps/vscode/src/features/spec-viewer/panelStateComputer.ts, apps/vscode/src/features/workflows/workflowManager.ts, packages/viewer/src/core/stateDerivation.ts, .github/workflows/ci.yml, .vscodeignore

### Tests

- [x] **T004** [US1] Test FR-002/FR-003: `npm run lint` exits 0 on the repo, and a chained assertion in a temp file makes the lint exit non-zero naming the rule · apps/vscode/tests/integration/antiSlopLint.test.ts

### Implementation

**Wave 1 — independent (different files):**

- [x] **T005** [P] [US1] Rewrite the six chained assertions without changing behaviour (FR-003) · specContextReader.ts, panelStateComputer.ts, workflowManager.ts, stateDerivation.ts
- [x] **T006** [P] [US1] Run the lint in CI's test job (FR-004) · .github/workflows/ci.yml
- [x] **T007** [P] [US1] Keep the rules and config out of the vsix · .vscodeignore

**Checkpoint**: the lint passes on the repo and fails on a new chained assertion.

## Phase 3: User Story 2 - Agents run it before they finish (P2)

Files: CLAUDE.md, .claude/skills/release-qa/surface-map.yml

- [x] **T008** [P] [US2] Tell agents to run the lint (FR-005) · CLAUDE.md
- [x] **T009** [P] [US2] Map the lint tooling as never-shipped · .claude/skills/release-qa/surface-map.yml

## Phase 4: Polish

- [x] **T010** Run the lint, type-checks, related jest, docs-consistency and `check:vsix` against SC-001 to SC-003

## Dependencies & Execution Order

Foundational (T001, T002, then T003) blocks both stories. Stories 1 and 2 own disjoint files. Polish runs last.
