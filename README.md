# SpecKit Companion

![Build Status](https://img.shields.io/github/actions/workflow/status/alfredoperez/speckit-companion/release.yml?label=build)
![VS Code](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Falfredoperez%2Fspeckit-companion%2Fmain%2Fpackage.json&query=%24.engines.vscode&label=VS%20Code&color=blue)
![GitHub Release](https://img.shields.io/github/v/release/alfredoperez/speckit-companion?label=version)
![License](https://img.shields.io/badge/license-MIT-blue)

SpecKit Companion is a VS Code extension for developers who build with an AI assistant and [Spec Kit](https://github.com/github/spec-kit). It lists every spec in your project, opens each one as a page you can read and comment on, follows a run while it happens, and keeps a record of what the AI did and why. Your specs stay plain markdown in your repo, with the run record in a file beside each one, so nothing passes through a server of ours.

![A guided tour of a finished run's Overview, one part at a time: the intent, the time each step took, the scope, the checks, the first decisions, and the first requirements with their tasks and tests](docs/screenshots/generated/overview.gif)

## Install

Search for **SpecKit Companion** in the Extensions view, or run:

```bash
code --install-extension alfredoperez.speckit-companion
```

It's on Open VSX too.

### The Spec Kit extension (optional)

This second install runs inside Spec Kit and records each run, which is what the Overview above and the Resume button are built from. Add it from your project root:

```bash
specify extension add companion --from https://github.com/alfredoperez/speckit-companion/releases/download/companion-latest/companion.zip --force
```

That command needs Spec Kit 1.2.5 or newer. The [install page](https://speckit-companion.dev/docs/install) has the full walkthrough and what to do when a step fails.

## First run

1. Open your project folder in VS Code.
2. Click the SpecKit icon in the activity bar.
3. Pick your AI assistant when it asks.
4. Click `+` in the Specs view, or run **SpecKit: New Spec** from the command palette, and describe what you want built.

The [Quickstart](https://speckit-companion.dev/docs/start/your-first-spec) follows one spec from there to done.

## What you get

- **A sidebar for every spec.** Specs are grouped by where they stand, with the status of each document and the assistant each one was last sent to. [Viewer and sidebar](https://speckit-companion.dev/docs/navigate/viewer-and-sidebar)

  ![The Specs sidebar: a finished spec opened onto its documents, the other specs with when each last moved, and the Completed group](docs/screenshots/generated/specs-sidebar.gif)

- **Specs you can read.** Requirements are labeled rows, acceptance scenarios read as Given, When, Then, and tasks sit under their phases.

  ![A spec rendered as a page: its requirements as rows, the On this page outline, and the pipeline rail with every document the run wrote](docs/screenshots/generated/spec-viewer.gif)

- **A plan that draws itself.** Call paths, a lifecycle, a screen and annotated code each draw as a card in the plan. [Plan blocks](https://speckit-companion.dev/docs/steps/plan-blocks)

  ![A Call paths card in a plan: the functions a change reaches drawn as a tree, each row with its file and line](docs/screenshots/plan-block-calls.png)

- **Review comments on any line.** Comment on a spec the way you review a pull request, then click **Refine** and your assistant edits the spec from your comments. [Review with comments](https://speckit-companion.dev/docs/steps/review-with-comments)

  ![An inline review comment pinned under the plan line it is about, opened to its full note with Refine, Edit and Delete](docs/screenshots/generated/inline-comments.gif)

- **A run you can watch.** One button offers the next step, a plan that waits on a decision has a button for each answer it offers, tasks tick over while implement runs, and the finished run opens on its Overview. [The steps](https://speckit-companion.dev/docs/steps) and [the Overview](https://speckit-companion.dev/docs/results/the-overview)

  ![A run in flight: the step rail and the next-step button after tasks, then mid-implement with three of eight tasks done, the tasks that are left and the footer saying the step is running](docs/screenshots/generated/run-in-flight.gif)

- **A pipeline you can change.** The Workflow Builder draws the steps your project runs and lets you attach your own work before or after any of them. [Workflow Builder](https://speckit-companion.dev/docs/customize/workflow-builder) and [custom workflows](https://speckit-companion.dev/docs/customize/your-own-workflow)

  ![The Workflow Builder board: the specify, plan, tasks and implement steps as four columns, each with its phases and nodes, and the hooks this project attached listed under before and after with a companion.yml mark.](docs/screenshots/generated/builder-board.png)

- **Project setup in one window.** Run **SpecKit: Project Setup** to add, update or remove the extensions, bundles, workflows, presets and assistants a project uses. You see the exact command before anything changes. [Project setup](https://speckit-companion.dev/docs/customize/project-setup)

- **Bugs and ideas beside your specs.** Each has its own pane. A bug opens on its story, and an idea on its latest report or its decision, with a button for the next step. [Bugs and ideas](https://speckit-companion.dev/docs/ide/bugs-and-ideas)

## Supported assistants

Companion sends each step to the assistant you choose: a CLI in a terminal, such as Claude Code, Gemini CLI, GitHub Copilot CLI or Codex CLI, or the chat panel of your editor. The full list is under [Settings](https://speckit-companion.dev/docs/reference/configuration#providers).

<!-- other-products:start -->
## SpecKit Companion runs in four places

| Where | What it is | Start here |
|---|---|---|
| VS Code | The extension: a sidebar, a spec viewer and the Overview of every run. | [Install](https://speckit-companion.dev/docs/install) |
| Spec Kit | The engine half: records each step so every surface can show progress and resume. | [Install](https://speckit-companion.dev/docs/install) |
| GitHub Copilot app | A live spec board in the app's side panel. | [Copilot app](https://speckit-companion.dev/docs/copilot-app) |
| Claude Code | The followed spec's run above your prompt and in a pane. | [Claude Code](https://speckit-companion.dev/docs/claude-code) |
<!-- other-products:end -->

## Docs

The docs live at [speckit-companion.dev/docs](https://speckit-companion.dev/docs), with [commands](https://speckit-companion.dev/docs/reference/commands) and [settings](https://speckit-companion.dev/docs/reference/configuration) in the reference. In this repo: [Contributing](CONTRIBUTING.md) and the [Changelog](./CHANGELOG.md).

## Telemetry

The extension sends anonymous usage telemetry, never prompt content, paths or names, and sends nothing when `speckit.telemetry` or VS Code's own telemetry setting is off. Details: [Telemetry](https://speckit-companion.dev/docs/reference/configuration#telemetry).

## Support and credits

SpecKit Companion is free and open source. If it saves you time, you can support it through [GitHub Sponsors](https://github.com/sponsors/alfredoperez). It started from [kiro-for-cc](https://github.com/notdp/kiro-for-cc).

## License

[MIT](./LICENSE)
