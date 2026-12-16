# Tasks: Ask first when a request is unclear

- [x] **T001** [P] Write the `ask-first` node (FR-001, FR-003 to FR-006) + apps/speckit-extension/nodes/specify/ask-first.md
- [x] **T002** [P] Add `ask-first` to `optional:` (FR-001) + apps/speckit-extension/nodes/specify/_order.yml
- [x] **T003** [P] Add the node row (FR-007) + apps/speckit-extension/docs/node-model.md
- [x] **T004** [P] Add the Unreleased changelog line (FR-007) + apps/speckit-extension/CHANGELOG.md
- [x] **T005** Test: offered as add-on, off by default, before classify-size when picked, unattended branch stops (FR-001, FR-002, FR-006) + apps/speckit-extension/tests/test_node_replacement.py
- [x] **T006** Run build `--check`, shape parity and the extension pytest (SC-001 to SC-003)

T005 and T006 wait for T001 and T002.
