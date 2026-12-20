# Implementation Plan: Show SpecKit Companion and Its Limits in Restricted Mode

## Summary

VS Code turns the whole extension off in an untrusted folder because the manifest never says what it can do there. The manifest will declare limited support, so the icon and the Specs view stay. Activation stops at one gate until the folder is trusted: it shows an empty Specs view with a welcome message that explains the limit, and starts in full the moment trust is granted. Every command is off until then.

## Constitution Check

| Principle | Assessment |
|---|---|
| I. Extensibility and Configuration | PASS. No setting is added or changed. |
| II. Spec-Driven Workflow | PASS. The workflow is the same once the folder is trusted. |
| III. Visual and Interactive | PASS. The limit is explained in the view, with a button to lift it. |
| IV. Modular Architecture | PASS. The gate is one small function in `core/`, which imports nothing from features. |

## Project Structure

```text
package.json                                          # changed: limited trust support, welcome text, command and view conditions
apps/vscode/src/extension.ts                          # changed: activation goes through the gate
apps/vscode/src/core/workspaceTrust.ts                # new: the gate
apps/vscode/src/core/__tests__/workspaceTrust.test.ts # new: gate and manifest tests
apps/vscode/tests/__mocks__/vscode.ts                 # changed: workspace trust
apps/website/src/content/docs/docs/install.mdx        # changed: one line on Restricted Mode
CHANGELOG.md                                          # changed: one Unreleased line
```

**Structure Decision**: the gate sits in `core/` so a test can run it without loading the whole extension.

## Call paths

```calls opening a folder that is not trusted
~ activate() @ apps/vscode/src/extension.ts:73
+   startWhenTrusted() **new** @ apps/vscode/src/core/workspaceTrust.ts
+     start() @ apps/vscode/src/extension.ts:73
```
note: start() is today's activation, unchanged; it runs at once in a trusted window, or when trust is granted.

## Screens

```screen restricted SpecKit in Restricted Mode
title: Specs
text: This folder is in Restricted Mode, so SpecKit is off. (new) (1)
text: Until you trust it, you cannot list or open specs, run a step or an assistant, or use the Workflow Builder. (new)
button: Manage Workspace Trust (new) (2)
```
1: **Only before trust.** The other panes are hidden until the folder is trusted.
2: **VS Code's own page.** Trusting there starts SpecKit in the same window.
