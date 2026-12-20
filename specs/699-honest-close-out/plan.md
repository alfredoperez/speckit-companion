# Implementation Plan: Honest Close-out

## Summary

A finished change gets two new facts in its run record: who ran the requirements check (with what a failed worker left) and what the author is least sure about. The batch call that already records checks writes them, and the receipts and the Overview print them. The requirements check also gets the decisions of the spec this one extends or replaces, read from that spec's own record, and names any the diff goes against. The viewer reads the same record and lists those decisions on the new spec's Overview. The independent reviewer gets a one-page rubric file to read first.

## Project Structure

```text
apps/speckit-extension/
  nodes/implement/check-requirements.md            # changed: earlier decisions, a conflict verdict, who ran it
  nodes/implement/record-verified.md               # changed: the two new facts, the doubt question, the rubric
  commands/reference/review-rubric.md              # new: the reviewer's rubric
  commands/speckit.companion.implement.md          # changed: rebuilt from the nodes
  scripts/capture.py                               # changed: the batch writes the two facts
  scripts/write-context.py                         # changed: the batch help names them
  scripts/receipts.py                              # changed: prints them
  tests/test_close_out.py                          # new: record, receipts and command wording
  docs/node-model.md                               # changed: one row
  CHANGELOG.md                                     # changed: one line
packages/viewer/
  src/contract/specContext.ts                      # changed: the two facts on the record
  src/contract/schemas.ts                          # changed: the same, validated
  src/contract/viewerState.ts                      # changed: the two facts and the earlier decisions
  src/core/stateDerivation.ts                      # changed: picks the facts, exports the decision reader
  src/view/components/OverviewDossier.tsx          # changed: check lines and the earlier decisions section
  src/view/components/ActivityPanel.tsx            # changed: places the section after Decisions
  styles/_overview-dossier.css                     # changed: the check lines
apps/vscode/
  src/core/types/spec-context.schema.json          # changed: the two facts
  src/core/types/specContext.ts                    # changed: the view state fields
  src/features/specs/specLineage.ts                # changed: reads the linked specs' decisions
  src/features/spec-viewer/specViewerProvider.ts   # changed: puts them on the view state
  webview/src/spec-viewer/components/ActivityPanel.stories.tsx  # changed: stories for both
apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/vendor/  # changed: rebuilt
apps/website/src/content/docs/docs/results/the-overview.mdx     # changed: the new lines and section
apps/website/src/content/docs/docs/steps/index.mdx              # changed: the earlier decisions in the check
.changeset/earlier-decisions.md                    # new: viewer changeset
CHANGELOG.md                                       # changed: one line
.specify/companion.yml                             # changed: this repo's review hook hands over the rubric
```

**Structure Decision**: every fact goes through the writer and the record that exist. The only new runtime file is the rubric, which the reviewer reads, so the implement command does not grow by its length.

## Call paths

```calls Record the two facts
  apply_batch() @ apps/speckit-extension/scripts/capture.py:980
+   set_close_out() @ apps/speckit-extension/scripts/capture.py:912
```
note: the risk block is untouched.

```calls Print them in the receipts
  receipts() @ apps/speckit-extension/scripts/receipts.py:84
+   close_out_lines() @ apps/speckit-extension/scripts/receipts.py:81
```
note: they print after the review depth.

```calls Show the earlier spec's decisions
  deriveViewerState() @ apps/vscode/src/features/spec-viewer/specViewerProvider.ts:1344
+   linkedDecisions() @ apps/vscode/src/features/specs/specLineage.ts:95
      resolveSpecLink() @ apps/vscode/src/features/specs/specLineage.ts:45
~     pickDecisions() @ packages/viewer/src/core/stateDerivation.ts:148
+   EarlierDecisionsSection() @ packages/viewer/src/view/components/OverviewDossier.tsx:564
```
note: the host reads the earlier record each time the state is built, so nothing is stored twice.

## Screens

```screen overview Overview of a spec that extends another
title: Verified
text: Review depth: high
text: Requirements checked by the same session. A worker was tried and left nothing. (new) (1)
text: Least sure about: the reconnect refresh on slow phones (new)
title: Decisions
text: 01 Follows join the existing queue
title: Earlier decisions (new) (2)
button: Offline favorite queue (new)
text: 01 networkMode always on favorite mutations (new)
```
1: **One line for the check.** A fresh worker reads "Requirements checked by a fresh worker."
2: **The earlier spec's own list.** Its name opens it. The first three show and the rest fold, as in Decisions.

## Constitution Check

| Principle | Assessment |
| --- | --- |
| I. Extensibility and Configuration | PASS. No provider-specific logic; the check works with or without subagents. |
| II. Spec-Driven Workflow | PASS. The pipeline and the statuses are unchanged; the close-out of implement says more. |
| III. Visual and Interactive | PASS. Both facts and the earlier decisions show on the Overview, with a link. |
| IV. Modular Architecture | PASS. The host reads files, the package view only draws, and the writer stays the one store. |
