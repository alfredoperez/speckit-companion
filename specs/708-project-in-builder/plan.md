# Implementation Plan: Switch projects in the Workflow Builder

## Summary

A board belongs to one project for its whole life. Choosing another project retires the board and starts a new one on the same tab, so the page, the watchers and the undo start clean, and a write still queued finishes where it was made. A retired board cannot draw.

## Project Structure

```text
apps/vscode/
├── src/features/pipeline-builder/builderPanel.ts   # changed: one board per project on one tab
├── src/features/specs/pipelineBuildCommands.ts     # changed: a build can name its project
├── src/features/specs/specCommands.ts              # changed: the constitution command takes a project
├── src/protocol/pipeline.ts                        # changed: the project messages
└── webview/src/pipeline-builder/ProjectMenu.tsx    # added: the menu
```
