# Plan: Lint against agent slop

## Summary

Vendor four anti-slop Oxlint rules under `tooling/oxlint/anti-slop/`, register them in a root `.oxlintrc.json` as errors with Oxlint's default categories off, and add `npm run lint` over `apps` and `packages`. Pin `oxlint` and `@oxlint/plugins` to 1.78.0 as dev dependencies. Run the lint in CI's `test` job after the type-checks, keep the rules and config out of the `.vsix`, and tell agents about it in CLAUDE.md. The six existing chained assertions are rewritten as single casts or a destructure, so the lint passes from day one.

## Project Structure

```
tooling/oxlint/anti-slop/
  index.ts                     # new: plugin entry, four rules
  rules/*.ts                   # new: the four vendored rules
  shared/{scope,reflect-method,array-method}.ts  # new: what they import
  package.json                 # new: "type": "module" so Node loads the .ts files as ESM
  LICENSE, README.md           # new: MIT licence, upstream revision
.oxlintrc.json                 # new: plugin, rules, ignores
package.json, package-lock.json  # changed: devDependencies, lint script
.vscodeignore                  # changed: keep tooling/oxlint and the config out of the vsix
.github/workflows/ci.yml       # changed: lint step in the test job
CLAUDE.md                      # changed: run the lint before you finish
.claude/skills/release-qa/surface-map.yml  # changed: ignore the lint tooling
apps/vscode/tests/integration/antiSlopLint.test.ts  # new: the lint fails on a chained assertion
apps/vscode/src/features/specs/specContextReader.ts      # changed: destructure, not delete
apps/vscode/src/features/spec-viewer/panelStateComputer.ts  # changed: single cast
apps/vscode/src/features/workflows/workflowManager.ts    # changed: parse into unknown
packages/viewer/src/core/stateDerivation.ts              # changed: single casts
```

**Structure Decision**: rules live with the other build tooling; the test lives in the jest integration suite so CI runs it.

## Constitution Check

| Principle | Assessment |
|---|---|
| I. Extensibility and Configuration | PASS: dev tooling only |
| II. Spec-Driven Workflow | PASS: no workflow change |
| III. Visual and Interactive | PASS: no UI change |
| IV. Modular Architecture | PASS: vendored plugin in its own folder |
