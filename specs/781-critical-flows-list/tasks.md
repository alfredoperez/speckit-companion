# Tasks: Critical flows list

- [x] **T001** Test that the builder keeps `app.flows`, that the node names the flows key, both limits, the every-build rule and the unchanged skip without flows, that a worker's brief still has only its known blanks, and that a flow's screenshot name cannot be an FR id (FR-001, FR-002, FR-003, FR-006, FR-009, FR-010, FR-011) · apps/speckit-extension/tests/test_try_in_app.py
- [x] **T002** Rewrite the node for flows: skip rule, choice, one start, brief with the data rule, `flow-<n>.png`, tried once, record and `verify.md` (FR-001 to FR-010), and keep it under the word limit · apps/speckit-extension/nodes/implement/try-in-app.md
- [x] **T003** Rebuild the generated files and run the build checks · apps/speckit-extension/
- [x] **T004** [P] Update the site section, the steps table row and the `app` row in the builder page (FR-011) · apps/website/src/content/docs/docs/steps/index.mdx, apps/website/src/content/docs/docs/customize/workflow-builder.mdx
- [x] **T005** [P] Update the node table row and the changelog line (FR-011) · apps/speckit-extension/docs/node-model.md, apps/speckit-extension/CHANGELOG.md
