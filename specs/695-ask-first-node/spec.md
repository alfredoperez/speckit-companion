# Ask first when a request is unclear

**Source**: #1064

## User Scenarios & Testing

### User Story 1 - Unclear requests get questions, not documents (Priority: P1)

A developer turns on the optional "Ask first" node for specify. When they hand specify a request that is still unclear after a short look at the code, specify asks up to three questions before it writes anything, waits for the answers, and then sizes and drafts the spec with them. A clear request goes straight on and asks nothing.

**Why this priority**: Writing a spec, plan and tasks on a guess is the waste this ticket exists to stop.

**Independent Test**: Pick the node in the Workflow Builder, build, and read the specify command: the ask-first instructions sit before the size check.

**Acceptance Scenarios**:

1. **Given** the node is picked, **When** the specify command is built, **Then** its ask-first instructions come before the size check.
2. **Given** an unclear request in an attended run, **When** specify runs, **Then** it prints the unclear notice, asks at most three questions in a table, and waits before drafting.
3. **Given** a clear request, **When** specify runs with the node, **Then** it asks nothing and goes on.
4. **Given** answers arrive, **When** they are recorded, **Then** each is a decision by the person, keyed `ask-first-<n>`.

### User Story 2 - Unattended runs stop instead of guessing (Priority: P1)

In an auto run nobody can answer. The node records each open question as a concern and stops the run before drafting, so the person sees what was unclear.

**Why this priority**: Guessing is exactly what the node is there to prevent.

**Independent Test**: Read the built node text: the unattended branch records concerns and stops.

**Acceptance Scenarios**:

1. **Given** an unattended run and an unclear request, **When** specify reaches the node, **Then** each question is a concern starting `Asked first:` and the run ends before drafting with the questions in its summary.

### User Story 3 - Off unless picked (Priority: P2)

Projects that do not pick the node see no change.

**Why this priority**: New pieces stay optional until a bench proves them.

**Independent Test**: Build the default specify and confirm the node is absent but offered as an add-on.

**Acceptance Scenarios**:

1. **Given** a default project, **When** specify is built, **Then** the node is not in it.
2. **Given** the Workflow Builder, **When** it lists specify's add-ons, **Then** "ask-first" is offered.

## Edge Cases

- A request that is clear but high-risk is not this node's case; the size check still sends it to the full pipeline.
- More than three open questions: keep the three that matter most, the rest become assumptions in the spec.
- The person skips a question: treat it as unanswered and record the default as an assumption.

## Requirements

### Functional Requirements

- **FR-001**: The extension MUST ship an optional specify node `ask-first`, off by default and offered as an add-on.
- **FR-002**: When picked, the node MUST run before the size check.
- **FR-003**: After at most three reads of the code, an unclear request MUST get the notice line and at most three questions in a table, and the node MUST wait for answers before drafting.
- **FR-004**: A clear request MUST pass through the node with no question.
- **FR-005**: Each answer MUST be recorded as a decision by the person with id `ask-first-<n>`.
- **FR-006**: In an unattended run the node MUST record each open question as a concern starting `Asked first:` and stop before drafting, never guessing.
- **FR-007**: The node-model doc and the extension changelog MUST list the node.

## Success Criteria

### Measurable Outcomes

- **SC-001**: The default specify build is unchanged (parity check passes).
- **SC-002**: With the node picked, the built specify command places it before the size check, proven by a test.
- **SC-003**: The Workflow Builder lists the node among specify's add-ons, proven by a test.

## Non-goals

- Changing the default size check or adding an `ask` verdict to it.
- A viewer badge for "started with questions".

## Change-level rules

- No version bump; changelog under Unreleased only.
- Only the spec-kit extension's own docs change.

## Verification plan

1. Run the extension test suite; the new tests pass.
2. Run `python3 scripts/build.py --check` and `check_shape_parity.py`; both pass.
3. In a sandbox, pick the node, build, and run specify with a vague request; it asks before writing.

## Assumptions

- Built as an optional node rather than a classifier change, per the rule that new workflow pieces start optional.
- Decisions and concerns reuse the existing writer flags; no new record field.

## Verbatim Constraints

- Node id: `ask-first`
- Notice: `[companion] Request is unclear — asking before drafting.`
- Decision id: `ask-first-<n>`, `"by": "you"`
- Concern note prefix: `Asked first:`

## Approach

- New `apps/speckit-extension/nodes/specify/ask-first.md`: kind gate, `reads: [resolve-dir]`, a `summary:` line.
- `apps/speckit-extension/nodes/specify/_order.yml`: add `ask-first` to `optional:`.
- `apps/speckit-extension/docs/node-model.md`: one row.
- `apps/speckit-extension/tests/test_node_replacement.py`: class `TheAskFirstAddOn` with three tests (offered, off by default, before classify-size when picked).
- `apps/speckit-extension/CHANGELOG.md`: one Unreleased line.
