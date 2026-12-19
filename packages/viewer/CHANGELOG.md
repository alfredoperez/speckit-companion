# speckit-viewer

## 0.3.0

### Minor Changes

- 363ebbb: The Overview opens the specs a spec extends or replaces, and lists the newer specs that replace or extend it under Replaced by and Extended by, through a new `openSpecFolder` action.

### Patch Changes

- b05428b: A completed spec shows the comment button on hover again. Only an archived spec or a read-only page hides it.
- e69f5fb: The execution order strip on a tasks page keeps each phase name on one line and shows every numbered phase as its own step, instead of squeezing names into a narrow column and repeating the first phase.
- cdad210: Reading a spec's risk and size verdict uses single type casts; no behaviour change.

## 0.2.0

### Minor Changes

- 14a7aa1: The Overview shows how many times a spec was amended and what the last change was.
- 2b3c348: The spec header shows how many open questions a spec still carries, and pressing it asks for Clarify.
- b57a283: Export `stalenessFrom`, `isStalenessRelevant` and `constitutionNeedsSetup` from the core, so every host decides stale documents and a template constitution by one rule.

### Patch Changes

- c967369: A tasks phase that lists two or more files shows one "N files" chip with the paths in its tooltip, instead of leaking markup as text.

## 0.1.0

### Minor Changes

- 946decf: First public release: the contract, the core, the styles with four themes, the Preact view and the `<speckit-viewer>` element.
