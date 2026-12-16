# Lint against agent slop

**Source**: #1063

## User Scenarios & Testing

### User Story 1 - CI catches low-evidence casts (Priority: P1)

Most of this repo is written by agents. A maintainer wants CI to reject the patterns agents tend to write before a person reads the diff. A pull request that adds `as unknown as X` or `Reflect.apply` fails the lint step with a message that says why.

**Why this priority**: It is the back pressure the issue asks for.

**Independent Test**: Run the lint on the repo: it passes. Add a chained assertion to a source file: it fails.

**Acceptance Scenarios**:

1. **Given** the current source, **When** the lint runs, **Then** it reports no error.
2. **Given** a source file with `x as unknown as Y`, **When** the lint runs, **Then** it fails naming that rule.
3. **Given** a test file with a chained assertion used to build a mock, **When** the lint runs, **Then** it does not fail.

### User Story 2 - Agents run it before they finish (Priority: P2)

An agent working in the repo learns from the project instructions that the lint exists and how to run it.

**Why this priority**: The lint only helps early if agents run it before CI does.

**Independent Test**: The project instructions name the lint command.

**Acceptance Scenarios**:

1. **Given** the project instructions, **When** an agent reads them, **Then** they name `npm run lint`.

## Edge Cases

- Vendored and generated bundles (the canvas and mod `vendor/` folders, build output) are not linted.
- The rules' own source is not linted by them.
- Oxlint's own default rules stay off, so the step reports only the chosen rules.

## Requirements

### Functional Requirements

- **FR-001**: The repo MUST vendor only the kept rules (`no-chained-type-assertions`, `no-reflect-apply`, `no-reflect-get`, `no-reduce-accumulator-copy`) with the upstream licence and the revision they came from.
- **FR-002**: `npm run lint` MUST run those rules over `apps/` and `packages/`, skipping tests, stories, mocks, vendored bundles and build output, and MUST exit non-zero on a hit.
- **FR-003**: The current source MUST pass the lint: the six existing chained assertions are rewritten without changing behaviour.
- **FR-004**: CI MUST run the lint on every pull request that changes code, behind the same gate as the type-check.
- **FR-005**: The project instructions MUST tell agents to run the lint before they finish.
- **FR-006**: The lint tools MUST be pinned to one exact version, the same for both packages.

## Success Criteria

### Measurable Outcomes

- **SC-001**: `npm run lint` exits 0 on the branch.
- **SC-002**: A chained assertion added to a source file makes it exit non-zero, proven by a test.
- **SC-003**: The type-check and the existing suites still pass after the six rewrites.

## Non-goals

- The noisy rules (readable spacing, safety comments, runtime typeof, unknown parameters and the rest).
- Oxlint's default rule categories.
- Linting tests and stories.

## Change-level rules

- Dev dependencies only; nothing ships in the `.vsix`.
- No root changelog line: nothing changes for users.

## Verification plan

1. Run `npm run lint`: exit 0.
2. Run the lint test: a temp file with a chained assertion fails.
3. Run the type-check and the related jest tests for the six rewritten files.

## Assumptions

- Errors from the start rather than warnings, because the six source hits are fixed in this change, which is the issue's own condition for errors.
- Vendored under `tooling/oxlint/anti-slop/`, beside the other build tooling.
- Upstream recommends `cloudflare/oxlint-config` over anti-slop; the issue names anti-slop, and four vendored rules are small enough to own.

## Verbatim Constraints

- Command: `npm run lint`
- Rules: `anti-slop/no-chained-type-assertions`, `anti-slop/no-reflect-apply`, `anti-slop/no-reflect-get`, `anti-slop/no-reduce-accumulator-copy`
