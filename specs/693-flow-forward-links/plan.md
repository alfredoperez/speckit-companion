# Plan: Follow Extends and Replaces between specs

## Summary

The Overview's Extends and Replaces values become buttons that open the named spec, and an older spec gains "Replaced by" and "Extended by" rows. The host does all the file work. One new helper module resolves a recorded folder to one of the open folder's specs and builds the reverse links from every spec's record. The viewer host adds the results to the viewer state, the way it already sets `sourceIsIdea`. The view draws a button only when the host says the link resolves, and sends a new `openSpecFolder` action that the host re-checks before calling the existing `speckit.openSpec` command. The sidebar uses the same helper to add `replaced by <name>` to a replaced spec's row.

## Project Structure

```
packages/viewer/src/
├── contract/viewer.ts                     # changed: openSpecFolder action
├── contract/schemas.ts                    # changed: openSpecFolder in VIEWER_MESSAGE_TYPES
├── contract/viewerState.ts                # changed: extendsIsSpec, supersedesIsSpec, replacedBy, extendedBy
└── view/components/OverviewDossier.tsx    # changed: link buttons, Replaced by / Extended by rows
apps/vscode/src/
├── core/types/specContext.ts              # changed: the host copy of the same four fields
├── features/specs/specLineage.ts          # new: resolve a link, build reverse links, cached index
├── features/specs/__tests__/specLineage.test.ts  # new
├── features/specs/specExplorerProvider.ts # changed: replaced by <name> in the row description
├── features/spec-viewer/specViewerProvider.ts    # changed: fill the four fields in readViewerState
├── features/spec-viewer/messageHandlers.ts       # changed: openSpecFolder handler
└── features/fileWatchers.ts               # changed: a record change drops the cached index
apps/vscode/webview/src/spec-viewer/components/
├── __tests__/OverviewDossier.test.tsx     # changed: link and reverse-row tests
└── ActivityPanel.stories.tsx              # changed: a story with lineage links both ways
apps/website/src/content/docs/docs/steps/index.mdx  # changed: flow-forward section
CHANGELOG.md, .changeset/flow-forward-links.md      # changed / new
```

**Structure Decision**: one host module owns lineage so the viewer and the sidebar read the same answer; the package only gains fields and one action.

## Calls

```
OverviewDossier (click)
  → onAction({ type: 'openSpecFolder', folder })
  → messageHandlers.handleOpenSpecFolder(folder)
      → specLineage.resolveSpecLink(root, folder, specs)   // re-checked on the host
      → executeCommand('speckit.openSpec', absDir)
specViewerProvider.readViewerState
  → specLineage.lineageIndex(root)            // cached, rebuilt after a record change
  → derivedVs.extendsIsSpec / supersedesIsSpec / replacedBy / extendedBy
specExplorerProvider root build
  → specLineage.buildLineage(entries already read for the groups)
  → row description gets "replaced by <name>"
fileWatchers spec-context change → specLineage.invalidateLineage()
```

## Constitution Check

| Principle | Assessment |
|---|---|
| I. Extensibility and Configuration | PASS: spec folders come from `speckit.specDirectories` through the existing resolver |
| II. Spec-Driven Workflow | PASS: reads the links specify already records; writes nothing |
| III. Visual and Interactive | PASS: links are one click; the sidebar shows replacement at a glance |
| IV. Modular Architecture | PASS: one new module in `features/specs/`; `core/` gains only type fields |
| Package view never talks to VS Code | PASS: the view sends `openSpecFolder` through `onAction` |
| Host owns the filesystem | PASS: resolution and the scan run in `apps/vscode/src` |
| Repository text reaches panels as text | PASS: folder and spec names render as JSX text |
| `.spec-context.json` writers | PASS: nothing new writes a record |
