# Research

## Colours in a diff

- **Decision**: colour after the page is drawn, from each line's text, with the old side (kept and removed lines) and the new side (kept and added lines) coloured apart, one hunk at a time.
- **Rationale**: a string or comment that spans lines is only whole on its own side. It is how the code card is already coloured, so the text stays escaped and the highlighter escapes its own output.
- **Alternatives considered**: one line at a time, which loses state across lines; colouring in the core renderer, which would pull the highlighter into hosts that never show a page.

## Readable comments on tinted lines

- **Decision**: keep the tint and lift only the comment colour toward the text colour on those lines.
- **Rationale**: measured in both themes, seven of the eight colours pass 4.5:1 on the 28% tint; comments reach 3.2 to 4.4.
- **Alternatives considered**: a weaker tint. Comments pass only near 14%, where added and removed lines are hard to tell apart.

## Undo on a project without Companion

- **Decision**: hold the file as it was before and after the write, and put it back only while it still reads as it did after.
- **Rationale**: the builder already does this for its other writes.
- **Alternatives considered**: writing the hook again, which would lose its place and any comment beside it.

## A second converge

- **Decision**: the board remembers that converge was sent until the record shows it, or a short time passes.
- **Rationale**: the other steps already refuse this way; converge was left out where a writer exists.
- **Alternatives considered**: only disabling the button, which a second window gets past.
