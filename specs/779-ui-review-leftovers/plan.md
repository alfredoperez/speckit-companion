# Plan: finish the post-0.44 UI review

**Scale note**: about 40 files in four areas (viewer package, builder, Copilot board, forms and sidebar). The parts do not depend on each other; watch the builder's undo and the board's send guard, because those can lose or repeat a person's work.

## Summary

The review's first pass left small gaps on five screens and put off colours in diffs. Each gap is fixed where the first pass put its rule: the diff reuses the code card's highlighter, the project without Companion reuses the builder's own undo, and the dialogs report typed text through the hook the other forms already use. Nothing new is added beside those.

## Project Structure

```text
packages/viewer/
  src/core/markdown/diff.ts                  # changed: a tab per file, a language per line group
  src/core/markdown/ledger/tasks.ts          # changed: counts read "n of m"
  src/core/markdown/ledger/specDoc.ts        # changed: story counts
  src/core/markdown/preprocessors.ts         # changed: checklist group counts
  src/core/relativeTime.ts                   # changed: one full date and time
  src/view/highlighting.ts                   # changed: colours diffs, old side and new side apart
  src/view/components/TimelineEvent.tsx      # changed: hover date
  styles/_report-pages.css                   # changed: comment colour on tinted lines
  styles/_ledger-tasks.css                   # changed: id column
  styles/_overview-dossier.css               # changed: id column
apps/vscode/src/features/
  pipeline-builder/builderPanel.ts           # changed: undo for your own hooks, message words
  pipeline-builder/keepingSpecs.ts           # changed: names the ignored folders
  pipeline-builder/projectSetup.ts           # changed: bundle description, priority words
  pipeline-builder/stockGuard.ts             # changed: words
  specs/specStatusLabel.ts                   # changed: the viewer's words
  workflows/workflowManager.ts               # changed: workflow names
apps/vscode/src/protocol/setup.ts            # changed: ignored folders
apps/vscode/webview/src/pipeline-builder/    # changed: header, status line, dialogs, lanes, node facts
apps/vscode/webview/styles/pipeline-builder.css  # changed: narrow rules, purple, status line, add button
apps/vscode/webview/styles/_install-banner.css   # changed: green button
apps/copilot-canvas/com.github.copilot/extensions/speckit-companion/
  server.mjs                                 # changed: one converge at a time
  prompts.mjs                                # changed: "1 spec"
  public/app.js                              # changed: dates, drawn layout, focus
  public/styles.css                          # changed: segments, wrapping, one green
```

**Structure Decision**: every change sits in the file that already owns the behaviour; no file is added except tests.

## Constitution Check

| Principle | Assessment |
|---|---|
| I. Extensibility and Configuration | PASS: no provider or setting changes |
| II. Spec-Driven Workflow | PASS: the steps and their order stay |
| III. Visual and Interactive | PASS: every change is on a screen |
| IV. Modular Architecture | PASS: no new module; each fix stays in the module that owns it |
