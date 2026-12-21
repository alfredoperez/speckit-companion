# Implementation Plan: Workflow Templates and a Stated Size

## Summary

More checks and Turbo are two new files in the folder the Workflow Builder already reads, so the dialog lists them with no new code. Normal is the shipped start under a new label. Turbo swaps the size step for a variant that treats the change as small unless a high-risk item applies. The shipped size step learns to take a size from the request and always prints what it chose. The build also learns to place a project's routing change after a size variant, which it loses today.

## Project Structure

```text
apps/speckit-extension/
  workflows/presets/more-checks.yml                # new: the six review additions and the check by hand
  workflows/presets/turbo.yml                      # new: a short spec, then the code
  nodes/specify/classify-size-simple.md            # new: treats the change as small unless it is high risk
  nodes/specify/classify-size.md                   # changed: the stated size and the printed line
  nodes/specify/_order.yml                         # changed: registers the variant
  commands/speckit.companion.specify.md            # changed: rebuilt
  scripts/build-pipeline.py                        # changed: a routing note follows a variant too
  tests/test_presets.py                            # changed: what each new template builds
  tests/test_config_write_decisions.py             # changed: routing on a variant
  docs/node-model.md                               # changed: one row
  CHANGELOG.md                                     # changed: one line
apps/vscode/webview/src/pipeline-builder/
  NewWorkflowModal.tsx                             # changed: the Normal label
  __tests__/NewWorkflowModal.test.tsx              # changed: the label
  __stories__/fixtures.ts                          # changed: the new templates in the dialog story
apps/website/src/content/docs/docs/customize/workflow-builder.mdx  # changed: the templates
apps/website/src/content/docs/docs/steps/index.mdx                 # changed: the stated size
docs/screenshots/generated/builder-preset.png      # changed: recaptured
CHANGELOG.md                                       # changed: one line
```

**Structure Decision**: a template stays one file in the presets folder, and the small size is a variant of the size step, so nothing new has to learn what a template is.

## Call paths

```calls Offer and seed a template
  available_presets() @ apps/speckit-extension/scripts/build-pipeline.py:462
~   NewWorkflowModal() @ apps/vscode/webview/src/pipeline-builder/NewWorkflowModal.tsx:21
```
note: the list is the folder's files, so a new file is a new choice.

```calls Keep a routing change on a Turbo workflow
~ render() @ apps/speckit-extension/scripts/build-pipeline.py:731
    render_override_note() @ apps/speckit-extension/scripts/decision_routes.py:153
+   slot_variants() @ apps/speckit-extension/scripts/assemble_nodes.py:322
```
note: the note goes after whichever size step the workflow runs.

## Screens

```screen dialog New workflow
title: New workflow
field: Name
text: Start from
list: Normal | This project | Brownfield | Classic spec-kit | More checks | Turbo (changed) (1)
row:
  button: Cancel
  button: Create
```
1: **Two more starts.** Normal is the shipped workflow under a plainer name.

## Constitution Check

| Principle | Assessment |
| --- | --- |
| I. Extensibility and Configuration | PASS. Templates are project configuration, editable after the pick. |
| II. Spec-Driven Workflow | PASS. Turbo still writes a spec, a plan pointer and a task list, and records every step. |
| III. Visual and Interactive | PASS. The choice is made in the dialog that exists. |
| IV. Modular Architecture | PASS. One variant node and two files; no new module. |
