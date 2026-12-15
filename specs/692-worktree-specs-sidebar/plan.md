# Plan: Specs from other worktrees in the sidebar

## Summary

The sidebar asks git for the project's other worktrees and runs the existing spec resolver on each one. A worktree spec keeps a path relative to the open folder (`../wt/specs/700-x`), so every place that joins a spec path onto the project root already lands in the worktree, with no call site changed. Each worktree row carries its branch as a tag in the row's grey description, gets its own id, and opens read-only: the step and Resume buttons hide, because a run belongs to the window it runs in. Watchers on each worktree's spec records and on git's worktree list keep the rows current.

## Project Structure

```text
apps/vscode/src/core/
├── worktrees.ts                         # new: list other worktrees (git, porcelain -z), pure parse + runner
├── specDirectoryResolver.ts             # changed: resolveWorktreeSpecs adds tagged, root-relative entries
├── projectRoot.ts                       # changed: export samePath
└── __tests__/worktrees.test.ts          # new: parse, skip rules, real-repo worktree test
apps/vscode/src/features/specs/
├── specExplorerProvider.ts              # changed: merge worktree specs; tag, id, +worktree context value
└── __tests__/specExplorerProvider.test.ts # changed: tagged row, read-only context, same-name rule
apps/vscode/src/features/fileWatchers.ts # changed: watch worktree records and git's worktree list
package.json                             # unchanged: step menus already anchor on the exact context value
apps/website/src/content/docs/docs/navigate/viewer-and-sidebar.mdx  # changed: one paragraph
CHANGELOG.md                             # changed: one [Unreleased] line
```

**Structure Decision**: one new core module for git worktrees beside the resolver; the provider merges its results.

## Calls

```text
SpecExplorerProvider.getSpecs()
  -> resolveSpecDirectories(projectRoot)                 # today's specs, untagged
  -> listOtherWorktrees(projectRoot, git)                # git worktree list --porcelain -z, skip self/bare/prunable/missing
       -> resolveSpecDirectories(worktreeSpecRoot)       # same patterns, per worktree
       -> { name, path: relative(projectRoot, abs), worktree: tag }
fileWatchers.setupWorktreeWatchers()
  -> RelativePattern(worktreeRoot, '**/.spec-context.json') per worktree
  -> RelativePattern(gitCommonDir, 'worktrees/*/HEAD')   # add/remove -> rebuild watchers + refresh
```

## Constitution Check

| Principle | Assessment |
|---|---|
| Host owns the filesystem | PASS: git and file reads stay in `apps/vscode/src` |
| `getProjectRoot()` is the one project-folder source | PASS: worktrees are found from it, never from workspace folders |
| `core/` imports nothing from `features/` | PASS: `worktrees.ts` imports only core utils |
| Repository text reaches panels as text | PASS: branch names go into a tree item description, plain text |
| `.spec-context.json` writers | PASS: nothing new writes the record; worktree rows are read-only |
