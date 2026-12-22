# Tasks: Run each step in the spec's own project

## Phase 1: Reproduce

- [x] **T001** Write a failing test: with two projects open, a step, Resume, Converge and both checkpoints run in the spec's project (FR-002, FR-005) · `apps/vscode/src/features/specs/__tests__/stepOwningProject.test.ts`

## Phase 2: Foundational

- [x] **T002** Add `getProjectRootForPath` with its tests, one folder and docs-only folder included (FR-001, FR-007) · `apps/vscode/src/core/projectRoot.ts`

## Phase 3: The step runs in its project

- [x] **T003** [P] Terminal folder and spec pin in the shared CLI provider, Claude Code and Gemini (FR-002) · `apps/vscode/src/ai-providers/`
- [x] **T004** [P] Command spelling and Codex prompt file and options (FR-003) · `apps/vscode/src/ai-providers/aiProvider.ts`, `codexCliProvider.ts`, `initOptions.ts`
- [x] **T005** [P] One Wibey terminal per project (FR-004) · `apps/vscode/src/ai-providers/wibeyCliProvider.ts`
- [x] **T006** [P] Full spec path in the panel providers (FR-006) · `apps/vscode/src/ai-providers/promptBuilder.ts`
- [x] **T007** Spec path in the prompt, Resume, Converge and the optional commands (FR-003) · `apps/vscode/src/features/specs/specCommands.ts`, `dispatchStep.ts`

## Phase 4: Checkpoints and the viewer

- [x] **T008** [P] Commit and pull request checkpoints, workflow and pipeline lookups (FR-005) · `apps/vscode/src/features/workflows/`
- [x] **T009** [P] The viewer's read-only check and project facts (FR-008) · `apps/vscode/src/features/spec-viewer/specViewerProvider.ts`

## Phase 5: Polish

- [x] **T010** Changelog line, docs page, type check, lint and related tests (SC-001, SC-002) · `CHANGELOG.md`, `apps/website/src/content/docs/`

T001 and T002 come before the rest. T007 needs T003 and T004.
