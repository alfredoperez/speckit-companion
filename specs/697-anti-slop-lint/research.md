# Research

**Decision**: Keep `no-chained-type-assertions`, `no-reflect-apply`, `no-reflect-get`, `no-reduce-accumulator-copy`.
**Rationale**: One run over `apps/` and `packages/` gave 14,590 hits. Only chained assertions marked real low-evidence casts (6 in source). The other three had zero hits and guard patterns nobody should write. The rest flagged correct code here: typeof at JSON boundaries, unknown at command boundaries, jest mocks of VS Code, blank-line style.
**Alternatives considered**: All 19 generic rules as warnings, which would bury the signal under 14,000 lines.

**Decision**: Errors from the start.
**Rationale**: The six source hits are fixed in this change, which is the issue's condition for errors.
**Alternatives considered**: Warnings first, which would leave a step that never fails.

**Decision**: Vendor the rules; no npm package.
**Rationale**: Upstream is meant to be vendored and has no package.
**Alternatives considered**: `cloudflare/oxlint-config`, which upstream recommends but which brings a larger rule set the issue did not ask for.
