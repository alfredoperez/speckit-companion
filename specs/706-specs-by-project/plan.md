# Implementation Plan: Group the Specs list by project

## Summary

With two or more open projects, the list's root returns one row per project and builds today's groups inside it. Every row of the tree carries its project's folder, and every command that turns a row into a folder on disk goes through one function that reads it. With one project the root returns today's groups, with today's ids.

`core/projectRoot.ts` already lists the open projects. It now also says when that list changes, so the list, the worktree watchers and the Companion check follow folders that come and go.

## Project Structure

```text
apps/vscode/src/
├── core/projectRoot.ts                          # changed: the open projects are resolved once and announce a change
├── core/worktrees.ts                            # changed: skips worktrees that are open as projects
├── features/specs/specExplorerProvider.ts       # changed: project rows, and a project on every row
├── features/specs/specCommands.ts               # changed: every row action reads the row's project
├── features/specs/selectionContextKeys.ts       # changed: reads each selected row in its own project
├── features/fileWatchers.ts                     # changed: watches each open project's worktrees
├── features/spec-viewer/specViewerProvider.ts   # changed: the install banner reads the spec's project
├── speckit/specKitExtensionInstallCommands.ts   # changed: installs into the project it is given
└── extension.ts                                 # changed: follows Companion and Spec Kit files in every open project
```

**Structure Decision**: no new module. The grouping is one more level in the tree provider, and the row's folder has one owner in the commands.

## Call paths

```calls Delete a spec
~ registerSpecKitCommands() @ apps/vscode/src/features/specs/specCommands.ts
+   rowDir() @ apps/vscode/src/features/specs/specCommands.ts
```
note: Archive, Mark as Completed, Reactivate, Set Status, Reveal, Show Terminal, Resume and Converge read the same function.

```calls Build the list
~ getChildren() @ apps/vscode/src/features/specs/specExplorerProvider.ts
+   projectRows() @ apps/vscode/src/features/specs/specExplorerProvider.ts
      getOpenProjects() @ apps/vscode/src/core/projectRoot.ts
```

## Screens

```screen list Specs list with several projects
title: Specs
list: architecture (4) | platform-web (28) | skills  no specs yet (new) (1)
row:
  text: Get Companion inside the project that lacks it (changed) (2)
list: Active (4) | Completed (24) | Archived
```
1: **One row per project.** The number is all of its specs, and an empty project says so.
2: **Install where it is missing.** The row sits inside the project that lacks the extension.

## Constitution Check

| Principle | Assessment |
|---|---|
| I. Extensibility and Configuration | PASS: no new setting. `speckit.projectFolder` still picks the window's project. |
| II. Spec-Driven Workflow | PASS: the groups and lifecycle actions are the same ones. |
| III. Visual and Interactive | PASS: project rows use VS Code's tree and icons. |
| IV. Modular Architecture for Complex Features | PASS: the grouping stays in the tree provider, the folder lookup in `core/projectRoot.ts`. |
