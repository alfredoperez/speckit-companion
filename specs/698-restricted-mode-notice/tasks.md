# Tasks: Show SpecKit Companion and Its Limits in Restricted Mode

## Phase 1: Foundational

Files: `package.json`, `apps/vscode/tests/__mocks__/vscode.ts`

**Wave 1 — independent (different files):**

- [x] **T001** [P] Declare limited untrusted support with a description, and make every command, the shortcut and the four other panes wait for trust · package.json
- [x] **T002** [P] Add `isTrusted` and a trust event a test can fire to the VS Code mock · apps/vscode/tests/__mocks__/vscode.ts

## Phase 2: User Story 1 - See what Restricted Mode turns off (P1)

Files: `apps/vscode/src/features/specs/__tests__/manifest.test.ts`, the notice text in `package.json`

### Tests

- [x] **T003** [US1] FR-001, FR-002, FR-004, FR-006: in an untrusted window the manifest keeps the Specs view, shows the notice with the trust button, and turns every command, pane and shortcut off · apps/vscode/src/features/specs/__tests__/manifest.test.ts

### Implementation

- [x] **T004** [US1] Add the Restricted Mode notice to the Specs view's welcome messages · package.json

**Checkpoint**: an untrusted folder explains itself.

## Phase 3: User Story 2 - Carry on after trusting the folder (P1)

Files: `apps/vscode/src/core/workspaceTrust.ts`, `apps/vscode/src/core/__tests__/workspaceTrust.test.ts`, `apps/vscode/src/extension.ts`

### Tests

- [x] **T005** [US2] FR-003, FR-005: nothing but an empty Specs view before trust; one full start when trust is granted, after the empty view is released; an immediate start in a trusted window · apps/vscode/src/core/__tests__/workspaceTrust.test.ts

### Implementation

- [x] **T006** [US2] Add the gate and send activation through it · apps/vscode/src/core/workspaceTrust.ts, apps/vscode/src/extension.ts

**Checkpoint**: trusting the folder brings everything back in the same window.

## Phase 4: Polish

**Wave 1 — independent (different files):**

- [x] **T007** [P] Say on the install page what Restricted Mode turns off, and add one changelog line · apps/website/src/content/docs/docs/install.mdx, CHANGELOG.md

**⟶ Wait for Wave 1 to finish, then:**

- [x] **T008** Run the type check, lint and the related tests, then the full suite once, against the Success Criteria

## Dependencies & Execution Order

Foundational → Story 1 → Story 2 → Polish. T003 needs T001 and T004; T005 needs T002. T004 edits `package.json` after T001. T008 runs last.
