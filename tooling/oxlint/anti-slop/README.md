# anti-slop (vendored)

Four Oxlint rules from [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) at revision `63dbb09f73438e550a6991dc6d778f979ffbf183`, MIT (see `LICENSE`). The files under `rules/` and `shared/` are copied unchanged; `index.ts` registers only these four.

They are the rules that found real problems here. One run of all 19 generic rules over `apps/` and `packages/` gave 14,590 hits, almost all on correct code: blank-line style, `typeof` checks at JSON boundaries, `unknown` at command boundaries, jest mocks of VS Code. Issue #1063 has the counts.

`npm run lint` runs them through the root `.oxlintrc.json`. Bump `oxlint` and `@oxlint/plugins` together, to the same exact version.
