# Data Model: Honest Close-out

## Requirements check

`requirements_check` in `.spec-context.json`. One per spec; a later check replaces it.

| Field | Type | Rule |
| --- | --- | --- |
| `ran` | `worker`, `session` or `skipped` | required; any other value refuses the batch |
| `worker_left` | text | only when a worker was tried and failed; blank is stored as `nothing` |

## Least sure about

`least_sure` in `.spec-context.json`: one line of text. A blank answer is not stored.

## Earlier decisions (view state only, never stored)

| Field | Type | Meaning |
| --- | --- | --- |
| `folder` | text | the earlier spec's folder, which the link opens |
| `name` | text | its display name |
| `relation` | `extends` or `supersedes` | how this spec links to it |
| `decisions` | list of Decision | its current answers, as that spec's own Overview shows them |

An old record has none of these fields, and nothing is drawn for it.
