# Research: Finish the review parts and the first viewer fixes

## Option-card thumbnails

**Decision**: Keep each emitted card on one line by writing a picture's line breaks as `&#10;`, and shrink the drawn SVG with `max-width: 100%` and `max-height: 100%` instead of a CSS transform.

**Rationale**: Reproduced in a real VS Code window with `npm run shots -- --only shot-review-parts`. Two of three diagrams showed "Syntax error in text": the renderer split the multi-line card and wrapped each middle code line in a commentable line, so Mermaid read HTML. The third drew with clipped labels, because Mermaid measures labels with sizes the `scale(0.33)` transform shrinks.

**Alternatives considered**: Render thumbnails with a separate `mermaid.render` call into an image (more code, a second render path). Hide thumbnails and show only the open button (loses the comparison the card exists for).

## Skipped hand checks

**Decision**: A skip writes `- **Step N:** reason` under a `## Skipped` section in verify.md and leaves the box unticked.

**Rationale**: It mirrors "What did not work" for failures, so the reader and the writer share one shape, and an unticked box keeps the step out of every pass count that reads the checkbox.

**Alternatives considered**: Record skips in `.spec-context.json` (a second store for one document's state). A `[-]` box (stock tools would count it as unknown or ticked).

## Settled approach

**Decision**: A "One way" group renders a chosen-approach card with a "Considered and dropped" list and no radios. Lettered options keep radios.

**Rationale**: The options node writes "One way" exactly when there is no real fork, so the format already says whether a choice is open.

**Alternatives considered**: Hide the radios only when `Decide: none` (couples two sections and misses plans without a review card).

## Narrow footer

**Decision**: Below 500 pixels, the footer's secondary actions move into the Other actions menu, which then shows even without workflow commands.

**Rationale**: The menu already exists and holds the same kind of action; today the narrow rule simply hides Archive, and Regenerate runs off the left edge.

**Alternatives considered**: Wrap the footer onto two rows (taller footer on every narrow page).
