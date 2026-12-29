# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

- **Antigravity shows its parts.** The Steering view lists ==its skills, agents and MCP settings==, and auto-approve works with it. ([#1353](https://github.com/alfredoperez/speckit-companion/issues/1353)) <!-- area: assistants -->

### Changed

- **Gemini CLI says who it is for.** Google keeps it for ==company licenses and paid API keys==, so the picker sends personal accounts to Antigravity. ([#1353](https://github.com/alfredoperez/speckit-companion/issues/1353)) <!-- area: assistants -->

### Fixed

- **No empty Settings row.** With IDE Chat, the Steering view no longer lists ==a Settings row that opens nothing==. ([#1353](https://github.com/alfredoperez/speckit-companion/issues/1353)) <!-- area: sidebar -->
- **Create rules for your own assistant.** **Create User Rule** and **Create Project Rule** work with ==the assistant you picked==, not only Claude Code. ([#1353](https://github.com/alfredoperez/speckit-companion/issues/1353)) <!-- area: sidebar -->

## [0.45.0] - 2026-12-28

Pick from four workflows, read code changes in colour, and keep your words when you press Escape. Everything, with pictures: [the changelog](https://speckit-companion.dev/changelog/).

### Highlights

#### Pick from four templates

**New workflow** lists Default, Turbo, Guided and Classic, ==four instead of seven==. A workflow you already saved builds as before.
<!-- area: pipeline-builder; pr: 1338; media: four-templates -->

#### Read a code change in colour

A diff in a document wears ==the same code colours== as other code, with a tab for each file.
<!-- area: spec-viewer; pr: 1343; media: diff-colours -->

#### Meet the new mascot

The same fluffy moss creature greets you ==in every place==, from the Marketplace icon to the sidebar.
<!-- area: sidebar; pr: 1345; media: new-mascot -->

### Added

- **See which workflow ran.** The Overview shows ==the workflow's name== and tells you when the run found no earlier spec to follow. ([#1335](https://github.com/alfredoperez/speckit-companion/pull/1335)) <!-- area: overview -->

### Changed

- **Turbo's documents read as finished.** A spec that leaves out independent tests on purpose no longer shows a warning under every story. ([#1336](https://github.com/alfredoperez/speckit-companion/pull/1336)) <!-- area: spec-viewer -->
- **Calmer pages.** Long sections fold, each check is ==one line that opens==, and the footer says what it runs, such as **Run plan**. ([#1342](https://github.com/alfredoperez/speckit-companion/pull/1342)) <!-- area: spec-viewer -->
- **A kinder Workflow Builder.** **Undo** brings back a removed hook, ==unsaved text asks before it goes==, and a help button explains every mark. ([#1342](https://github.com/alfredoperez/speckit-companion/pull/1342)) <!-- area: pipeline-builder -->
- **Shorter bug and idea forms.** The folder name comes from your text, ==one line says where it saves==, and **Change** lets you edit it. ([#1342](https://github.com/alfredoperez/speckit-companion/pull/1342)) <!-- area: spec-viewer -->
- **A clearer Project setup.** Each row says ==what it does==, a search names the other tabs that match, and assistants show their logos. ([#1342](https://github.com/alfredoperez/speckit-companion/pull/1342)) <!-- area: pipeline-builder -->
- **One word for one thing.** The sidebar and the pages use ==the same status words==, dates and counts, such as **3 of 5**. ([#1343](https://github.com/alfredoperez/speckit-companion/pull/1343)) <!-- area: sidebar -->

### Fixed

- **Escape closes the search box first.** A new spec, bug or idea, or a comment you're writing, ==stays open with your text==. ([#1350](https://github.com/alfredoperez/speckit-companion/pull/1350)) <!-- area: create-spec -->

## [0.44.0] - 2026-12-27

Set up a project in one window, answer a plan on the page, and read bugs and ideas at a glance. Everything, with pictures: [What's new in 0.44](https://speckit-companion.dev/docs/whats-new/0-44).

### Highlights

#### Set up a project in one window

Open **Project setup** to manage extensions, bundles, workflows, presets and assistants for any open project. See ==the exact command== before you confirm a change and read the result on the same row.
<!-- area: pipeline-builder; pr: 1179, 1187, 1191, 1193, 1213; media: project-setup -->

#### Answer on the page

A waiting plan has a button for each answer, and **Changed since review** flags edits after approval. Type your answer in the row that asks, and mark a check **Pass**, **Fail** or **Skip**.
<!-- area: spec-viewer; pr: 1113, 1124, 1127, 1184, 1196, 1300; media: answer-on-page -->

#### Bugs and ideas read at a glance

Each report opens with a strip of facts, and a bug test puts the ==failed check first==. Compare idea options side by side and answer a shared question once for every report that asks it.
<!-- area: spec-viewer; pr: 1243, 1251, 1253, 1256, 1258; media: bug-test -->

### Added

- **Several projects in one window.** Browse specs, bugs and ideas by project, see which worktree holds a spec and trust a folder from the sidebar. ([#1111](https://github.com/alfredoperez/speckit-companion/pull/1111), [#1125](https://github.com/alfredoperez/speckit-companion/pull/1125), [#1128](https://github.com/alfredoperez/speckit-companion/pull/1128), [#1129](https://github.com/alfredoperez/speckit-companion/pull/1129), [#1130](https://github.com/alfredoperez/speckit-companion/pull/1130), [#1131](https://github.com/alfredoperez/speckit-companion/pull/1131), [#1178](https://github.com/alfredoperez/speckit-companion/pull/1178), [#1197](https://github.com/alfredoperez/speckit-companion/pull/1197), [#1199](https://github.com/alfredoperez/speckit-companion/pull/1199), [#1201](https://github.com/alfredoperez/speckit-companion/pull/1201), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213)) <!-- area: sidebar -->
- **See what a spec changes.** Read the opening two sentences, press an ID to open what it names and see which requirements are **Covered**. ([#1103](https://github.com/alfredoperez/speckit-companion/pull/1103), [#1133](https://github.com/alfredoperez/speckit-companion/pull/1133), [#1215](https://github.com/alfredoperez/speckit-companion/pull/1215), [#1242](https://github.com/alfredoperez/speckit-companion/pull/1242), [#1248](https://github.com/alfredoperez/speckit-companion/pull/1248), [#1252](https://github.com/alfredoperez/speckit-companion/pull/1252), [#1259](https://github.com/alfredoperez/speckit-companion/pull/1259), [#1302](https://github.com/alfredoperez/speckit-companion/pull/1302), [#1306](https://github.com/alfredoperez/speckit-companion/pull/1306)) <!-- area: spec-viewer -->
- **Start on the tasks that are left.** The Tasks page opens with unfinished work, and the Plan page shows its whole summary and folds a passed constitution check. ([#1124](https://github.com/alfredoperez/speckit-companion/pull/1124), [#1126](https://github.com/alfredoperez/speckit-companion/pull/1126), [#1247](https://github.com/alfredoperez/speckit-companion/pull/1247), [#1249](https://github.com/alfredoperez/speckit-companion/pull/1249), [#1250](https://github.com/alfredoperez/speckit-companion/pull/1250), [#1297](https://github.com/alfredoperez/speckit-companion/pull/1297), [#1306](https://github.com/alfredoperez/speckit-companion/pull/1306)) <!-- area: spec-viewer -->
- **Follow a change across specs.** In **Overview**, follow linked specs, open the next roadmap slice and see who checked the requirements against the code. ([#1118](https://github.com/alfredoperez/speckit-companion/pull/1118), [#1122](https://github.com/alfredoperez/speckit-companion/pull/1122), [#1136](https://github.com/alfredoperez/speckit-companion/pull/1136), [#1177](https://github.com/alfredoperez/speckit-companion/pull/1177), [#1189](https://github.com/alfredoperez/speckit-companion/pull/1189), [#1190](https://github.com/alfredoperez/speckit-companion/pull/1190), [#1192](https://github.com/alfredoperez/speckit-companion/pull/1192), [#1212](https://github.com/alfredoperez/speckit-companion/pull/1212), [#1244](https://github.com/alfredoperez/speckit-companion/pull/1244), [#1285](https://github.com/alfredoperez/speckit-companion/pull/1285)) <!-- area: overview -->
- **Choose how much to build.** Add guidance to a step, build one phase or story, or tick off the checklist before **Implement** starts. ([#1188](https://github.com/alfredoperez/speckit-companion/pull/1188), [#1210](https://github.com/alfredoperez/speckit-companion/pull/1210)) <!-- area: spec-viewer -->
- **See what a workflow will do.** Compare templates, steps and documents in **New workflow**, and see what runs inside branches and loops. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120), [#1182](https://github.com/alfredoperez/speckit-companion/pull/1182), [#1206](https://github.com/alfredoperez/speckit-companion/pull/1206), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213), [#1217](https://github.com/alfredoperez/speckit-companion/pull/1217), [#1241](https://github.com/alfredoperez/speckit-companion/pull/1241), [#1255](https://github.com/alfredoperez/speckit-companion/pull/1255), [#1304](https://github.com/alfredoperez/speckit-companion/pull/1304)) <!-- area: pipeline-builder -->
- **Run a workflow from its form.** Approve or reject a review, or resume a failed step, from the spec footer, even when the spec is in another worktree. ([#1112](https://github.com/alfredoperez/speckit-companion/pull/1112), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213), [#1289](https://github.com/alfredoperez/speckit-companion/pull/1289), [#1309](https://github.com/alfredoperez/speckit-companion/pull/1309)) <!-- area: pipeline-builder -->

### Changed

- **Read the evidence behind a bug or idea.** Compare returned and expected values, read the test's recommendation and see what an idea leaves out. ([#1245](https://github.com/alfredoperez/speckit-companion/pull/1245), [#1254](https://github.com/alfredoperez/speckit-companion/pull/1254), [#1256](https://github.com/alfredoperez/speckit-companion/pull/1256), [#1257](https://github.com/alfredoperez/speckit-companion/pull/1257), [#1258](https://github.com/alfredoperez/speckit-companion/pull/1258)) <!-- area: spec-viewer -->

### Fixed

- **A failed check says it failed.** The **Overview** names each failed check, opens its output and lists the concerns still open. ([#1286](https://github.com/alfredoperez/speckit-companion/pull/1286), [#1291](https://github.com/alfredoperez/speckit-companion/pull/1291), [#1312](https://github.com/alfredoperez/speckit-companion/pull/1312)) <!-- area: overview -->
- **Running and done mean what they say.** A step reads as running only when its assistant opened, and a build isn't done while its checks still run. ([#1295](https://github.com/alfredoperez/speckit-companion/pull/1295), [#1303](https://github.com/alfredoperez/speckit-companion/pull/1303)) <!-- area: spec-viewer -->
- **Comments and buttons stay where they belong.** A comment returns to its row after an edit, the footer offers only what works and archived specs stay read-only. ([#1293](https://github.com/alfredoperez/speckit-companion/pull/1293), [#1294](https://github.com/alfredoperez/speckit-companion/pull/1294)) <!-- area: spec-viewer -->
- **Companion works on Windows.** Workflows build, changed templates apply and task titles show, and a bundle catalog kept in a file is read on every system. ([#1299](https://github.com/alfredoperez/speckit-companion/pull/1299), [#1301](https://github.com/alfredoperez/speckit-companion/pull/1301), [#1305](https://github.com/alfredoperez/speckit-companion/pull/1305)) <!-- area: install -->
