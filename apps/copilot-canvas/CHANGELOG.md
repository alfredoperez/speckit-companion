# Changelog — SpecKit Companion for the GitHub Copilot app

Changes to the **Copilot app canvas** are listed here. It is versioned on its own in `package.json`; the VS Code extension's changelog is at the repo root: [`../../CHANGELOG.md`](../../CHANGELOG.md).

## [Unreleased]

## [0.45.0] - 2026-12-28

A calmer board that names the workflow, shows step times and sends a step once.

### Added

- **See which workflow ran.** The **Overview** names the workflow, such as `turbo`, that built your spec. <!-- area: overview -->

### Changed

- **Meet the new mascot.** The board's header shows the new moss creature, with a check mark on its leaves. <!-- area: copilot-app -->
- **Calmer pages.** Long sections fold, each check is one line that opens, and the tasks page names only the next task. <!-- area: spec-viewer -->
- **A clearer board.** A running step can't be sent twice by mistake, each button names its command, and the pipeline shows step times. <!-- area: pipeline -->
- **Easier to read.** Dates read like Oct 9, 2026, long answers wrap, and a diff has a tab for each file. <!-- area: spec-viewer -->

## [0.44.0] - 2026-12-27

### Added

- **Read bugs and ideas on the board.** A switch above the list shows them, each with a button that runs its next step. <!-- area: spec-viewer -->
- **Read what changes first.** A spec opens with two sentences on the change and a preview of your request, with counts beside the section headings. <!-- area: spec-viewer -->
- **Answer a waiting plan.** Read the question where the plan stops and press the answer you want it to use. <!-- area: spec-viewer -->
- **Send a failed check to be fixed.** Mark a check failed with what went wrong, send it to the assistant, and use **Say more** to guide any step. <!-- area: spec-viewer -->
- **Open files and help from the board.** File names open in your editor, IDs open the document that defines them, and a link opens the docs. <!-- area: spec-viewer -->
- **Read the checks before you build.** See which assumptions need review, what each requirement state means and which steps need a person to check them. <!-- area: spec-viewer -->
- **Follow linked specs from the Overview.** Open the specs before and after yours, or use the roadmap to see each slice's status in build order. <!-- area: overview -->
- **See what still needs review.** The **Overview** shows who checked the requirements, the concerns still open and which checks are out of date. <!-- area: overview -->
- **Go from building to checking.** Choose **Converge** after **Implement** and open a spec's contracts in their own tabs. <!-- area: pipeline -->

### Changed

- **Keep your place as you read.** The outline keeps your selection, **Hide done** filters tasks and a phase stays open when its tasks update. <!-- area: spec-viewer -->
- **Find your way around the Overview.** Scan plain headings, see your active time once and check how many items a shortened list holds. <!-- area: overview -->

### Fixed

- **Done means done on the board.** A clean converge completes a plain Spec Kit spec, and a build isn't done while its checks still run. <!-- area: pipeline -->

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
