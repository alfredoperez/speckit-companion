# Implementation Plan: Finish the review parts and the first viewer fixes

> **Scale note**: about 25 files across the viewer package, the webview, the host, three pipeline nodes, Storybook and the desktop check. Watch the shared CSS: the stripe removal and the narrow footer touch rules every page uses.

## Summary

Most of this is small edits where the cause is already known. The review card learns the new heading names and its new tags. The spec ledger stops repeating the header and puts the story list under its own heading. The decision card splits into a settled form and a choice form. The verify checklist gains a skipped state written to a "Skipped" section in verify.md. Two message types widen: `runDocRefinement` takes optional comment ids, and `verifyResult` takes `skip`.

The thumbnail bug has two causes, both reproduced in a real VS Code window with the new saved-filters fixture. The decision card is emitted as several lines of HTML, so the renderer turns the diagram's middle lines into commentable text lines, and Mermaid reads a broken diagram ("Syntax error in text"). A diagram short enough to survive draws with clipped labels, because the thumbnail is shrunk with a CSS transform while Mermaid measures its labels. The fix keeps every emitted card on one line by writing the code's line breaks as `&#10;`, and shrinks the drawn SVG with `max-width` and `max-height` in place of the transform.

One way: fix each item where its cause lives, in the files the investigation named, and add the skipped state beside Pass and Fail using the same write path. Not a new review component library: the four parts already exist and only need these changes. Not rendering thumbnails as images through a separate Mermaid call: the one-line fix plus plain SVG scaling draws them with the same code full-size diagrams use.

## Project Structure

```text
apps/speckit-extension/nodes/
├── specify/review-first.md            # changed: heading "Decisions needed"
├── specify/code-gaps.md               # changed: heading "Open questions"
└── plan/review-first.md               # changed: heading "Decisions needed"
apps/speckit-extension/commands/*.md   # changed: rebuilt from the nodes
packages/viewer/src/
├── contract/viewer.ts                 # changed: runDocRefinement ids, verifyResult skip
├── core/markdown/ledger/reviewDocs.ts # changed: headings, tags, buttons, settled card, one-line pictures, skip state, "unverified"
├── core/markdown/ledger/specDoc.ts    # changed: story index under its heading, requirements eyebrow only
├── view/docReview.ts                  # changed: Skip click, skipped counts
└── view/highlighting.ts               # changed: theme tokens and thicker lines
packages/viewer/styles/
├── _doc-review.css                    # changed: thumbnail scaling, settled card, skipped row
├── _ledger-spec.css                   # changed: hide repeated title, meta and chip under the page header; no stripes
├── _ledger-plan.css, _ledger-research.css, _ledger-tasks.css, _ledger.css  # changed: no colored stripes
└── _base.css, _footer.css             # changed: narrow footer moves secondary actions into Other actions
apps/vscode/src/features/spec-viewer/
├── docReviewWrites.ts                 # changed: applyVerifyResult writes and clears skip reasons
├── messageHandlers.ts                 # changed: skip prompt, refine by ids
└── footerActions.ts                   # changed: "Mark complete"
apps/vscode/src/features/workflows/workflowManager.ts  # changed: "Mark complete" step label
apps/vscode/webview/src/spec-viewer/
├── editor/refinements.ts              # changed: Refine on one card sends its id
├── components/InlineEditor.tsx        # changed: "Add comment"
├── components/footer/CatalogFooter.tsx # changed: narrow menu items
└── markdown/ReviewComponents.stories.tsx # changed: new states
.storybook/main.ts                     # changed: load Mermaid
apps/vscode/tests/fixtures/plan-blocks/004-saved-filters/  # new: spec and plan with every review part
tooling/scripts/desktop-check.mjs      # changed: shot-review-parts step
```

**Structure Decision**: no new module; every change lands in the file that owns the behavior today.

## Call paths

```calls Skip a hand check
  onVerifyResult() @ packages/viewer/src/view/docReview.ts:120
~   handleVerifyResult() @ apps/vscode/src/features/spec-viewer/messageHandlers.ts:780
~     applyVerifyResult() @ apps/vscode/src/features/spec-viewer/docReviewWrites.ts:13
~   preprocessVerifyChecklist() @ packages/viewer/src/core/markdown/ledger/reviewDocs.ts:370
```
note: the reason lands in verify.md under "## Skipped" as "- **Step N:** reason", and the page reads it back from there.

```calls Refine one comment
  renderComment() @ apps/vscode/webview/src/spec-viewer/editor/refinements.ts:100
~   dispatchDocRefinement() @ apps/vscode/src/features/spec-viewer/messageHandlers.ts:1354
```
note: the inline card sends its own id; the footer's Refine (N) still sends every pending comment.

## States

```states A hand check
Untouched: Nobody has run it. (start)
Passed: Ran and worked.
Failed: Ran and broke, with a note.
Skipped: Not run, with a reason. (proposed)
Untouched -> Passed: Pass
Untouched -> Failed: Fail
Untouched -> Skipped: Skip (proposed)
Skipped -> Untouched: Skip again (proposed)
Skipped -> Passed: Pass (proposed)
Passed -> Untouched: Pass again
Failed -> Untouched: Fail again
grid:
Untouched | Passed | .
Skipped   | Failed | .
```
note: any state moves to any other by its button; pressing the current state's button clears it.

## Constitution Check

| Principle | Assessment |
|---|---|
| The package view never talks to VS Code | PASS: Skip and Refine go through `onAction` and `postMessage`. |
| The host owns the filesystem | PASS: verify.md is written only by `messageHandlers.ts` through `applyVerifyResult`. |
| Repository text reaches a panel as text | PASS: the skip reason goes through `parseInline`, and the picture code through `escapeHtml` before `&#10;`. |
| One fact, one owner | PASS: no setting or provider changes. |
