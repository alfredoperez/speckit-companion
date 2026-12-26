# Changelog — SpecKit Companion for the GitHub Copilot app

Changes to the **Copilot app canvas** are listed here. It is versioned on its own in `package.json`; the VS Code extension's changelog is at the repo root: [`../../CHANGELOG.md`](../../CHANGELOG.md).

## [Unreleased]

### Added

- **Review parts on the board.** Specs and plans show ==what to review first==, the plan options and the steps to check by hand, to read only. <!-- area: copilot-app -->
- **Who checked the requirements.** The Overview says ==who compared the code with the spec==, and what the assistant is least sure about. <!-- area: copilot-app -->
- **A card for linked specs.** The Overview links ==every spec before and after==, and lists the decisions of the one it extends or replaces. <!-- area: copilot-app -->
- **Answer a waiting plan.** A plan that stopped to ask shows its question, with ==a button for each answer==. <!-- area: copilot-app -->
- **Converge and contracts.** After Implement the board offers ==converge as the next step==, and a spec's contracts open as tabs. <!-- area: copilot-app -->
- **What converge found.** The Overview shows ==what is out of date==, the pull request, the files and the slices of a split change. <!-- area: copilot-app -->

### Fixed

- **Pages match their files.** Totals ==count every task and hand check==, and a story keeps the priority its spec gives it. <!-- area: copilot-app -->
- **Icons on every page.** File links show ==a file icon==, and phases have the arrow that opens them. <!-- area: copilot-app -->

## [0.3.1] - 2026-12-09

### Changed

- **The board opens straight on your specs.** The session and repository controls fold behind a ==Repository== button and open by themselves only when the board needs them. <!-- area: copilot-app -->
- **Only what needs you shows above the list.** The constitution line and project health show only when something needs a fix, and the child-session note is gone. <!-- area: copilot-app -->

### Fixed

- **No stray "null" after the constitution line.** A constitution in place printed "null" beside its date. <!-- area: copilot-app -->

## [0.3.0] - 2026-11-24

### Changed
- **The Overview uses the viewer's own components.** The board renders the dossier sections from the same code as VS Code, so ==the two cannot drift==. <!-- area: copilot-app -->
### Added

- **A project health panel on the board.** It checks the CLI, Companion, constitution, agent, dependencies and linked files, and folds when all is ready. <!-- area: copilot-app -->
- **A constitution card and stale-document lines.** The board shows ==whether the constitution is in place== and warns when a plan is older than its spec. <!-- area: copilot-app -->
- **Clarify a spec's open questions.** A spec that still carries open questions shows a Clarify chip with ==how many are left==. <!-- area: copilot-app -->

### Fixed

- **Concerns show in the Overview.** The board's run log lists the concerns a run recorded, as the VS Code viewer does. <!-- area: copilot-app -->
- **Choose coordinated sessions from a list.** The coordinating agent maintains the session options and updates the selected worktree. <!-- area: copilot-app -->
- **Project chats can select their repository.** Browse for a checkout or enter its path; the board remembers it and watches its specs. <!-- area: copilot-app -->
- **The board follows each session's worktree.** Without a saved choice, each session's board moves to its own working directory when the runtime reports a change. <!-- area: copilot-app -->
- **A coordinator can bind a child session's worktree.** The agent passes the child's id and path from its session details, and the board keeps it through ordinary buttons. <!-- area: copilot-app -->
- **A Project chat shows its session's worktree.** With session management on, the board follows the only session the chat owns and lists several for you to pick. <!-- area: copilot-app -->

## [0.2.2] - 2026-11-12

### Fixed

- **No made-up recent time on a fresh checkout.** A spec with a run record but no activity shows ==no time== instead of the checkout's file time. ([#1003](https://github.com/alfredoperez/speckit-companion/pull/1003)) <!-- area: copilot-app -->

## [0.2.1] - 2026-11-08

### Fixed

- **New spec keeps a project's timestamp numbering.** The board reads the `feature_numbering` setting newer Spec Kit writes, so the agent gets no sequential folder number. <!-- area: copilot-app -->

## [0.2.0] - 2026-10-13

The board installs as a plugin from this repo, and its buttons run their own steps on every model.

### Changed

- **The board is now packaged as a plugin.** Its files moved one level down, into `com.github.copilot/extensions/speckit-companion/`, so the Copilot app marketplace can install it ==straight from this repo==. ([#918](https://github.com/alfredoperez/speckit-companion/pull/918)) <!-- area: copilot-app -->

### Fixed

- **A button's command runs its own steps on every model.** New spec and the run buttons name the file that holds the command's steps, so an agent that never loaded the command ==reads them before it writes==. ([#913](https://github.com/alfredoperez/speckit-companion/pull/913)) <!-- area: copilot-app; issue: 817 -->
- **Plan cards work on the board.** A `states` block is drawn as a diagram where a click shows that state, and the buttons that did nothing are gone. ([#911](https://github.com/alfredoperez/speckit-companion/pull/911)) <!-- area: copilot-app -->
- **The board unlocks the next step.** A step the agent wrote the document for but never closed in the run record is closed when the turn ends. ([#881](https://github.com/alfredoperez/speckit-companion/pull/881)) <!-- area: copilot-app -->

## [0.1.0] - 2026-09-30

First version.

### Highlights

#### A spec board for the GitHub Copilot app
Open the SpecKit Companion canvas beside the chat to see every spec with its pipeline, task progress and the same Overview the VS Code viewer shows, updating live as the agent works. Buttons run the next step, and New spec asks for a workflow (Companion, Spec Kit or Auto) the way VS Code does. Opening the board tells the agent to wait for your next instruction instead of starting work.
<!-- area: copilot-app; pr: 787 -->
