# Implementation Plan: Mark a spec or plan that changed since its review

## Summary

A review stores a fingerprint of the document's text on `.spec-context.json`. The viewer and the sidebar read the document, compare, and mark it when the two differ. One small module owns the record, the comparison and the rule that finished specs are never marked, so both surfaces give the same answer.

One way: a new optional `reviews` field with one entry per document, holding a SHA-256 of the text and the time. Not a file date, which a checkout changes. Not a git revision, because a reviewed document is usually not committed yet. Not an entry in `decisions`, which records choices with a reason.

## Project Structure

```text
packages/viewer/
├── src/contract/specContext.ts, schemas.ts   # changed: optional `reviews`
├── src/contract/viewer.ts                    # changed: `reviewChanges` in the navigation state, `markReviewed` message
├── src/view/components/StepTab.tsx           # changed: "changed" badge on the rail item
apps/vscode/src/
├── core/types/spec-context.schema.json       # changed: optional `reviews`
├── features/specs/documentReviews.ts         # new: record, compare, and which specs may be marked
├── features/specs/specExplorerProvider.ts    # changed: mark on the document row
├── features/spec-viewer/messageHandlers.ts   # changed: record on approve, Mark reviewed, answers, picks and Refine
├── features/spec-viewer/specViewerProvider.ts, html/generator.ts  # changed: send the marks
apps/vscode/webview/src/spec-viewer/
└── components/ChangedSinceReviewBanner.tsx   # new: the line and its button
```

**Structure Decision**: one new module and one new banner. Everything else is an addition where the behavior already lives.

## Call paths

```calls Approve a document
  handleApprove() @ apps/vscode/src/features/spec-viewer/messageHandlers.ts:445
+   recordReview() @ apps/vscode/src/features/specs/documentReviews.ts:19
```

```calls Mark it in the viewer
~ buildViewerPayload() @ apps/vscode/src/features/spec-viewer/specViewerProvider.ts:1175
+   changedSinceReview() @ apps/vscode/src/features/specs/documentReviews.ts:25
```

```calls Mark it in the sidebar
~ getSpecDocuments() @ apps/vscode/src/features/specs/specExplorerProvider.ts:569
+   changedSinceReview() @ apps/vscode/src/features/specs/documentReviews.ts:25
```
note: both surfaces call the same comparison.

## States

```states A reviewed document
Not reviewed: Nobody approved or answered it. (start)
Reviewed: The text is the one the person saw. (proposed)
Changed since review: The text differs from it. (proposed)
Not reviewed -> Reviewed: Approve, Mark reviewed, or a first answer or Refine (proposed)
Reviewed -> Changed since review: The text changes (proposed)
Changed since review -> Reviewed: Approve or Mark reviewed (proposed)
grid:
Not reviewed | Reviewed | Changed since review
```

## Constitution Check

| Principle | Assessment |
|---|---|
| The package view never talks to VS Code | PASS: the rail badge only reads the navigation state. |
| The host owns the filesystem | PASS: only the extension reads the documents and writes the record. |
| Repository text reaches a panel as text | PASS: the page gets a date and a yes or no, never the text or its fingerprint. |
| One fact, one owner | PASS: one module holds the rule for both surfaces. |
