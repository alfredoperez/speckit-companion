# Tasks: Turbo runs all four steps, each one short

- [x] **T001** Build every workflow from `origin/main` and keep the result to compare (FR-009) · apps/speckit-extension/workflows/presets
- [x] **T002** Add the four short nodes and their stand-ins (FR-001 to FR-005) · apps/speckit-extension/nodes
- [x] **T003** Let a workflow set a step's opening line, and hide a decision no node makes (FR-006) · apps/speckit-extension/scripts, apps/vscode/src/features/pipeline-builder/builderPanel.ts
- [x] **T004** Point the Turbo workflow at them (FR-001) · apps/speckit-extension/workflows/presets/turbo.yml
- [x] **T005** Test the built Turbo commands, the opening line, a saved copy of the earlier Turbo, and the run record's route (FR-001 to FR-006, FR-008) · apps/speckit-extension/tests
- [x] **T006** Stop the viewer's warning, with its test, changeset and canvas copy (FR-007) · packages/viewer/src/core/markdown/ledger/specDoc.ts
- [x] **T007** Update the New workflow window, its fixtures and test (FR-010) · apps/vscode/webview/src/pipeline-builder
- [x] **T008** Update the site, the node docs and the changelogs (FR-010) · apps/website/src/content/docs, CHANGELOG.md
- [x] **T009** Compare every workflow with T001 and run the suites (FR-009) · apps/speckit-extension/tests

T002 and T003 block T004; T004 blocks T005 and T009.
