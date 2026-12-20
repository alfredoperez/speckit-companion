# Implementation Plan: Spec chain card

## Summary

The Overview gets a card that shows every spec linked to the open one, oldest first. VS Code already scans every spec's record for links, so it also returns the open spec's whole chain with names and statuses. The viewer package picks the path, folds the rest and draws the card with borders and native folds. Hosts that read only one record show the links they know as plain text.

## Project Structure

```text
packages/viewer/
├── src/contract/viewerState.ts                  # changed: SpecChain type, four old link fields removed
├── src/core/specChain.ts                        # new: path, folds, words, and the one-record chain
├── src/core/__tests__/specChain.test.ts         # new: layout cases
├── src/core/statuses.ts                         # changed: status wording moves here
├── src/core/stateDerivation.ts                  # changed: sets the one-record chain
├── src/core/overviewAvailability.ts             # changed: a chain counts as something to show
├── src/view/components/SpecChainSection.tsx     # new: the card
├── src/view/components/OverviewDossier.tsx      # changed: link rows leave Intent
├── src/view/components/ActivityPanel.tsx        # changed: card after Intent
├── src/view/components/SpecHeader.tsx           # changed: uses the shared wording
└── styles/_spec-chain.css                       # new: rows, lines, dots, folds
apps/vscode/
├── src/features/specs/specLineage.ts            # changed: the whole chain for a spec
├── src/features/spec-viewer/specViewerProvider.ts  # changed: sends the chain
├── src/core/types/specContext.ts                # changed: same fields as the contract
└── webview/src/spec-viewer/components/ActivityPanel.stories.tsx  # changed: a story per state
apps/copilot-canvas/overview-entry.tsx           # changed: card after Intent
apps/website/src/content/docs/docs/              # changed: the two pages that describe the links
```

**Structure Decision**: The layout rules sit in the package's core, the card and its styles get files of their own, and the host only adds data.

## Call paths

```calls Open a spec that has links
  readViewerState() @ apps/vscode/src/features/spec-viewer/specViewerProvider.ts:1320
~   deriveViewerState() @ packages/viewer/src/core/stateDerivation.ts:455
+     recordChain() **new** @ packages/viewer/src/core/specChain.ts
~   lineageFor() @ apps/vscode/src/features/specs/specLineage.ts:75
+     buildChainNodes() @ apps/vscode/src/features/specs/specLineage.ts:70
+   chainOf() @ apps/vscode/src/features/specs/specLineage.ts:70
```
note: the host's chain replaces the one-record chain when the spec is in this project.

```calls Draw the card and open another spec
~ ActivityPanel() @ packages/viewer/src/view/components/ActivityPanel.tsx:62
+   SpecChainSection() **new** @ packages/viewer/src/view/components/SpecChainSection.tsx
+     layoutSpecChain() **new** @ packages/viewer/src/core/specChain.ts
      onAction() @ packages/viewer/src/view/host.ts:13
        handleOpenSpecFolder() @ apps/vscode/src/features/spec-viewer/messageHandlers.ts:916
```
note: opening a spec keeps its check that the folder is a spec in this project.

## Screens

```screen chain The Overview with a spec chain
title: Intent
text: Write an article offline and publish it later (changed) (1)
title: What came before and after (new) (2)
row:
  list: 001 Offline favorite queue | 2 more specs extend 001 (new) (3)
row:
  list: 004 Shared offline outbox, replaces 001 | 2 more specs extend 004 (new)
row:
  text: 006 Offline article drafts, extends 004, completed (new) (4)
```
1: **Links leave Intent.** Source, Amended, Working area and Size stay.
2: **One card.** It counts every spec in the chain.
3: **Folds.** Side branches and long gaps open in place.
4: **The open spec.** Its row is lifted and its name is not a link.

## Constitution Check

| Principle | Assessment |
|---|---|
| I. Extensibility and Configuration | PASS. No provider logic and no new setting. |
| II. Spec-Driven Workflow | PASS. Reads recorded links and statuses, and changes neither. |
| III. Visual and Interactive | PASS. The history becomes a drawing the reader can press. |
| IV. Modular Architecture | PASS. Host data, layout rules, card and styles are separate files. |
