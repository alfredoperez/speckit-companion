# SpecKit Companion spec board for the GitHub Copilot app

A live board of every spec in your repo, next to the chat in the GitHub Copilot app. It's for people who run [Spec Kit](https://github.com/github/spec-kit) with Copilot: you see where each spec stands, read its documents, and run the next step from a button. It works with stock Spec Kit and with [SpecKit Companion](https://speckit-companion.dev), and you don't need VS Code.

The clip below is a recreation of one run, sped up. The board is the real one, and the window and chat around it stand in for the Copilot app.

![A recreation of a run on the SpecKit Companion board, sped up: a finished spec's Overview, New spec with one line typed, Run plan pressed and the command landing in the chat, the step rail moving through Plan, Tasks and Implement, the tasks ticking from 0/6 to 6/6, and the new spec's Overview with a time per step.](https://raw.githubusercontent.com/alfredoperez/speckit-companion/main/docs/screenshots/board-story.gif)

## Install

The board is a [canvas extension](https://docs.github.com/en/copilot/how-tos/github-copilot-app/working-with-canvas-extensions). Copy this folder into your user folder and it shows up in every new session:

```bash
git clone https://github.com/alfredoperez/speckit-companion
cp -R speckit-companion/apps/copilot-canvas/com.github.copilot/extensions/speckit-companion ~/.copilot/extensions/speckit-companion
```

## First run

Open your project in the Copilot app, start a **new** session, and ask: **Open the SpecKit Companion canvas**. It's also in the session's **+** menu, under **Canvas** → **SpecKit Companion**.

Open a spec to read its documents, and press the button on the card under the pipeline to run the next step. The button sends one command into the chat, and the board updates as the agent writes. When a plan stops at a question, the card shows it with a button for each answer it offers.

A project with bugs or ideas from Spec Kit's `bug` and `assess` extensions gets a switch above the list. Read any of them there, and run its next step from a button.

![The SpecKit Companion board open on a project with five specs. The list on the left gives each spec a status and a four-step bar, and Demo, Tasked is open on the right with its pipeline and a Run implement button.](https://raw.githubusercontent.com/alfredoperez/speckit-companion/main/docs/screenshots/live-copilot-board.png)

## Share it with your team

Copy the folder into the project and commit it:

```bash
cp -R speckit-companion/apps/copilot-canvas/com.github.copilot/extensions/speckit-companion <project>/.github/extensions/speckit-companion
```

A project copy is code, so the app keeps it off until you accept it. Since Copilot app 1.1.26:

1. Merge the copy to your default branch.
2. Choose **Review repository content** on the notice the app shows, then **Accept for new sessions**.
3. Start a new session and open the canvas.

A session that was open when you accepted never gets the board. After any change under `.github/extensions/`, new sessions lose it until you accept again.

## What the board writes

The board writes three things in your project:

- Its own run instructions under `.speckit-companion/prompts/`, with a `.gitignore` beside them so they stay out of your commits.
- What you mark on a step of `verify.md`: in that file, and in the spec's `.spec-context.json`.
- In a stock project, the start and finish of each step it sent, in the spec's `.spec-context.json`. Where Companion is installed the commands record the steps, and the board only closes a specify, plan or tasks step the agent left open.

## Known limits

- **The board is clipped after you narrow the panel.** The Copilot app does not resize the panel's page, so the board can't reflow. Close the canvas and open it again after resizing.
- **Each session runs in a fresh worktree** cut from your default branch. It has no `node_modules`, so an implement step that runs tests installs the dependencies first. Companion's commands have to be committed files too, not symlinks from a `--dev` install.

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

[Guide](https://speckit-companion.dev/docs/copilot-app) · [Changelog](https://speckit-companion.dev/changelog/) · [Develop](https://github.com/alfredoperez/speckit-companion/blob/main/apps/copilot-canvas/docs/develop.md) · MIT licensed. Icons are Microsoft's [Codicons](https://github.com/microsoft/vscode-codicons), CC BY 4.0.
