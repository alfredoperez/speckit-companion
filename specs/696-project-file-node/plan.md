# Plan: A project file specify reads before drafting

## Summary

Add an optional specify node, `project-context`, that reads `.specify/memory/project.md` before drafting and checks the drafted spec against its non-goals, and a new command, `speckit.companion.project`, that drafts that file from the code and README. The node copies the `ask-first` add-on pattern; the command copies `speckit.companion.amend`, registered in the manifest, the registry and the two command docs. No script, record field or default build changes.

## Project Structure

```
apps/speckit-extension/
  nodes/specify/project-context.md        # new: the optional node
  nodes/specify/_order.yml                # changed: optional entry
  commands/speckit.companion.project.md   # new: the drafting command
  extension.yml                           # changed: provides.commands entry
  README.md                               # changed: Commands table row
  docs/commands.md                        # changed: family table, section, count
  docs/node-model.md                      # changed: node row
  CHANGELOG.md                            # changed: Unreleased line
  tests/test_node_replacement.py          # changed: TheProjectContextAddOn
  tests/test_project_command.py           # new: body and registration tests
.specify/extensions/.registry             # changed: registered command (CI gate)
apps/website/src/content/docs/docs/reference/commands.mdx   # changed: site reference
apps/vscode/src/ai-providers/__tests__/codexPromptResolver.test.ts  # changed: command count 22 -> 23
```

**Structure Decision**: one node and one command, each following the newest sibling of its kind.

## Constitution Check

| Principle | Assessment |
|---|---|
| I. Extensibility and Configuration | PASS: optional node, off by default |
| II. Spec-Driven Workflow | PASS: adds context to specify without changing the pipeline |
| III. Visual and Interactive | PASS: the node shows in the Workflow Builder's add-ons |
| IV. Modular Architecture | PASS: one node file, one command file |
