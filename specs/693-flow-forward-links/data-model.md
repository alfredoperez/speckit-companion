# Data model: Follow Extends and Replaces between specs

## Spec link

One spec another spec points at, or is pointed at by.

| Field | Type | Rule |
|---|---|---|
| `folder` | string | The spec's folder relative to the project, forward slashes (`specs/041-saved-filters`) |
| `name` | string | The readable spec name, falling back to the folder name |

## Viewer state additions

Filled by the host after derivation; absent when empty.

| Field | Type | Meaning |
|---|---|---|
| `extendsIsSpec` | boolean | `extends` resolves to one of the open folder's specs |
| `supersedesIsSpec` | boolean | `supersedes` resolves to one of the open folder's specs |
| `replacedBy` | Spec link[] | Specs whose `supersedes` resolves to this spec |
| `extendedBy` | Spec link[] | Specs whose `extends` resolves to this spec |

## Lineage index

Derived, never stored. For each spec folder in the open folder, its `replacedBy` and `extendedBy` lists. Built from every spec's record; a record that fails to parse is skipped; a spec pointing at itself adds nothing. Cached per project folder and dropped when any record changes.

## New viewer action

`{ type: 'openSpecFolder'; folder: string }`: the raw folder as recorded or as a link's `folder`. The host resolves it again and opens it only when it is one of the open folder's specs.
