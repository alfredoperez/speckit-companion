# Research: Spec chain card

## Where the chain is worked out

- **Decision**: The host sends a flat list of linked specs. A pure function in the viewer package turns it into rows and folds.
- **Rationale**: Only the host can read records and resolve folders. The path, folds and wording are display rules, so they belong with the view, and a plain function is easy to test.
- **Alternatives considered**: The host sends finished rows. That puts display words in the host and leaves the canvas and the element with nothing to reuse.

## What hosts without a spec index show

- **Decision**: The state derivation builds a small chain from the open spec's own record, with every linked folder as plain text. VS Code replaces it with the full chain.
- **Rationale**: The canvas, the viewer element and a spec from another worktree know only one record. They showed Extends and Replaces in Intent, so the facts must not vanish when those rows go.
- **Alternatives considered**: Keep the rows in Intent on those hosts. That keeps two ways to show one fact.

## The old link fields

- **Decision**: Remove `extendsIsSpec`, `supersedesIsSpec`, `replacedBy` and `extendedBy` from the viewer state. Keep `extends` and `supersedes`.
- **Rationale**: Nothing reads the four once the Intent rows go, only the VS Code host ever set them, and Factory's code does not use them. The other two are the record's own fields.
- **Alternatives considered**: Leave them in place. Unused fields on a published type invite a second copy of the same fact.

## How folds open

- **Decision**: Native `details`, like the other Overview folds.
- **Rationale**: The canvas shows the Overview as static HTML with no script, and the browser gives keyboard and screen reader support.
- **Alternatives considered**: A button with component state. It would be dead on the canvas.

## How lines and dots are drawn

- **Decision**: Borders, in a style file of their own.
- **Rationale**: When the system forces colors it drops backgrounds and shadows but keeps borders, and dashed is a border style. The canvas blocks inline styles.
- **Alternatives considered**: SVG per row, as in the drawing. Row heights change when names wrap, so each SVG would need measuring.

## Which spec is the newest

- **Decision**: Order by the number at the start of the folder name, then by name, with unnumbered folders last. The last one is the newest.
- **Rationale**: It matches the sidebar's order and survives a fresh clone. Folder dates do not.
- **Alternatives considered**: The first date in the spec's history. Older specs may not have one.

## Folders named by date and time

- **Decision**: A number of more than six digits counts for order but is not shown. Those specs are linked by name.
- **Rationale**: Two folders made on one day share the date, so "Extends 20260319" could mean either.
- **Alternatives considered**: Show the full stamp. It does not fit the number column.

## Words for a fold that holds more than direct links

- **Decision**: "N more specs branch from 004" for later specs, and "004 also extends 002 and its 2 linked specs" for earlier ones. The approved words stay for the approved cases.
- **Rationale**: "3 more specs extend 004" would be untrue when one of them extends another.
- **Alternatives considered**: Nested folds. They cost a press per level.

## Status words

- **Decision**: Move the header's status wording into the package core and use it for every row.
- **Rationale**: The open spec must read the same in the header and in the card.
- **Alternatives considered**: The sidebar's wording, which lives in the extension and says "Ready to Implement" where the header says "Tasks Created".
