# Implementation Plan: Classic matches Spec Kit's own templates

**Spec**: [spec.md](./spec.md)

## Summary

Classic today swaps two sections of a document while the shipped authoring steps still describe Companion's own shape. Instead, Classic gets its own version of the steps that write or check the three documents, and each one follows the project's Spec Kit template heading by heading. The build already copies a named template into the project, so nothing new is needed to deliver it. A pinned copy of the Spec Kit 1.5.1 templates backs a test that compares headings.

## Constitution Check

| Principle | Result |
|---|---|
| I. Extensibility and Configuration | PASS. Classic stays an editable workflow file; each new piece is a node a project can pick or replace. |
| II. Spec-Driven Workflow | PASS. The steps and their files are unchanged. |
| III. Visual and Interactive | PASS. A waiting plan keeps the question card and its buttons. |
| IV. Modular Architecture | PASS. No new module. |

## Project Structure

The change stays in the spec-kit extension, plus the words that describe Classic.

```text
apps/speckit-extension/
├── workflows/presets/classic.yml                 # changed: names the Classic nodes and the three templates
├── nodes/specify/_order.yml                      # changed: offers the three new variants
├── nodes/specify/draft-spec-classic.md           # new: writes the spec from the stock template
├── nodes/specify/quality-checklist-classic.md    # new: checks it without asking for Companion's sections
├── nodes/specify/finalize-classic.md            # new: closes the step with plan and tasks always to follow
├── nodes/specify/handoff-classic.md             # new: always points to plan
├── nodes/plan/_order.yml                         # changed: offers the two new variants
├── nodes/plan/plan-doc-classic.md                # new: writes the plan from the stock template
├── nodes/plan/constitution-check-classic.md      # new: keeps Complexity Tracking, clears an answered question
├── nodes/plan/side-files-classic.md              # new: the research and design files, with no size rule
├── nodes/tasks/_order.yml                        # changed: offers the new variant
├── nodes/tasks/tasks-doc-classic.md              # new: writes the task list from the stock template
├── fragments/technical-context-classic.md        # changed: the 1.5.1 wording, for saved workflows
├── scripts/dispatch-briefs.py                    # changed: finds Key Entities under its stock heading
├── tests/fixtures/spec-kit-1.5.1/                # new: the three stock templates
├── tests/test_classic_headings.py                # new: compares headings
├── tests/test_presets.py                         # changed: what Classic builds
└── CHANGELOG.md                                  # changed: one Unreleased line
apps/vscode/webview/src/pipeline-builder/__stories__/fixtures.ts   # changed: Classic's summary and additions
apps/website/src/content/docs/docs/customize/pick-a-workflow.mdx   # changed: what Classic does
apps/website/src/content/docs/docs/customize/workflow-builder.mdx  # changed: what Classic does
```

**Structure Decision**: New nodes beside the ones they stand in for, because the shipped nodes must keep building the same text for every other workflow.
