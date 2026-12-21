# Data model: Spec chain card

Nothing here is stored. Both shapes are worked out from recorded links each time.

## SpecChain (on the viewer state, as `specChain`)

| Field | What it holds |
|---|---|
| `open` | The folder of the open spec, one of the entries in `specs` |
| `specs` | Every spec in the chain, two or more, in any order |

Absent when the open spec has no link in either direction.

## SpecChainNode

| Field | What it holds |
|---|---|
| `folder` | The spec's path from the project root, or the recorded text when it is not a spec here. Unique in the chain. |
| `name` | The spec's readable name, or the recorded text |
| `isSpec` | True when the host found it in the project, so its name opens it |
| `status` | The recorded status. Absent for a folder that is not a spec here, and for a record that cannot be read. |
| `extends` | The folder of the spec it extends, when that is another entry |
| `supersedes` | The folder of the spec it replaces, when that is another entry |

**Rules**

- A link from a spec to itself is dropped.
- Two records naming the same folder outside the project share one entry.
- `extends` and `supersedes` may form a loop. The layout visits each entry once.
- A host that has not checked a folder leaves `isSpec` out, so the name stays plain text.

## Layout

The card's items, oldest first:

- **Spec row**: the entry, its number, its links in words, whether something replaces it, and the kind of line above and below it.
- **Fold**: its words, its rows, and the kind of line that runs past it. A gap in a long path has a broken line.
