# Research: Workflow Templates and a Stated Size

## How Turbo makes every change small

**Decision**: a variant of the size step, `classify-size-simple`, that reuses the shared sizing rules for the high-risk list only.

**Rationale**: the short files are written only for the `simple` verdict, so the verdict has to be real. Reusing the shared rules keeps one copy of the high-risk list.

**Alternatives considered**: dropping the size step and changing `branch` to always write the short files. That would also drop the high-risk guard.

## Who settles open questions under Turbo

**Decision**: the variant tells the run to write its chosen default under Assumptions and leave no marker.

**Rationale**: the self-check is the step that settles markers, and Turbo leaves it out.

**Alternatives considered**: keeping the self-check. The ticket rules it out.

## Where the printed size lives

**Decision**: one line, `[companion] Size: <verdict> (<reason>).`, printed by both size steps, in place of the line that appeared only for a high-risk change.

**Rationale**: one shape to look for on every run.

**Alternatives considered**: storing the reason in the run record as well. Nobody asked for it.
