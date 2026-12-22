# Implementation Plan: Choose the project in New Spec

## Summary

The New Spec panel remembers one chosen project and reads it wherever it read the window's project. The form gets a Project menu that posts the choice, and the panel answers with that project's workflows and install offer. A dispatch can now carry a project without a spec folder, which every terminal provider reads in one function.

## Project Structure

```text
apps/vscode/
├── src/ai-providers/cliTerminalProvider.ts        # changed: a dispatch can name its project
├── src/features/spec-editor/specEditorProvider.ts # changed: the chosen project
├── src/features/spec-editor/specEditorCommands.ts # changed: opens with a project
├── src/protocol/spec-editor.ts                    # changed: the project messages
└── webview/src/spec-editor/index.ts               # changed: the Project menu
```
