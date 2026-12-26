# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

Set up a project in one window, answer a plan on the page, and read bugs and ideas at a glance. Everything, with pictures: [What's new in 0.44](https://speckit-companion.dev/docs/whats-new/0-44).

### Highlights

#### Set up a project in one window

Open **Project setup** to manage extensions, bundles, workflows, presets and assistants for any open project. See ==the exact command== before you confirm a change and read the result on the same row.
<!-- area: pipeline-builder; pr: 1179, 1187, 1191, 1193, 1213  -->

#### Answer on the page

A waiting plan has a button for each answer, and **Changed since review** flags edits after approval. Pick a plan option, overrule an assumption or mark a check **Pass**, **Fail** or **Skip**.
<!-- area: spec-viewer; pr: 1113, 1124, 1127, 1184, 1196  -->

#### Bugs and ideas read at a glance

Each report opens with a strip of facts, and a bug test puts the ==failed check first==. Compare idea options side by side and answer a shared question once for every report that asks it.
<!-- area: spec-viewer; pr: 1243, 1251, 1253, 1256, 1258  -->

### Added

- **Several projects in one window.** Browse specs, bugs and ideas by project, choose where to create one and run each step where its spec lives. ([#1128](https://github.com/alfredoperez/speckit-companion/pull/1128), [#1129](https://github.com/alfredoperez/speckit-companion/pull/1129), [#1130](https://github.com/alfredoperez/speckit-companion/pull/1130), [#1131](https://github.com/alfredoperez/speckit-companion/pull/1131), [#1197](https://github.com/alfredoperez/speckit-companion/pull/1197), [#1199](https://github.com/alfredoperez/speckit-companion/pull/1199), [#1201](https://github.com/alfredoperez/speckit-companion/pull/1201)) <!-- area: sidebar -->
- **See what a spec changes.** Read the opening two sentences, scan headings with counts and see **Covered** once every task naming that requirement is done. ([#1103](https://github.com/alfredoperez/speckit-companion/pull/1103), [#1133](https://github.com/alfredoperez/speckit-companion/pull/1133), [#1215](https://github.com/alfredoperez/speckit-companion/pull/1215), [#1242](https://github.com/alfredoperez/speckit-companion/pull/1242), [#1248](https://github.com/alfredoperez/speckit-companion/pull/1248), [#1252](https://github.com/alfredoperez/speckit-companion/pull/1252), [#1259](https://github.com/alfredoperez/speckit-companion/pull/1259)) <!-- area: spec-viewer -->
- **Keep your place from plan to tasks.** See separate counts for new and modified files, keep task phases open through updates and navigate with the outline or `Ctrl+F`. ([#1124](https://github.com/alfredoperez/speckit-companion/pull/1124), [#1126](https://github.com/alfredoperez/speckit-companion/pull/1126), [#1247](https://github.com/alfredoperez/speckit-companion/pull/1247), [#1249](https://github.com/alfredoperez/speckit-companion/pull/1249), [#1250](https://github.com/alfredoperez/speckit-companion/pull/1250)) <!-- area: spec-viewer -->
- **Follow a change across specs.** In **Overview**, follow linked specs, open roadmap slices in build order and see who checked the requirements against the code. ([#1118](https://github.com/alfredoperez/speckit-companion/pull/1118), [#1122](https://github.com/alfredoperez/speckit-companion/pull/1122), [#1136](https://github.com/alfredoperez/speckit-companion/pull/1136), [#1177](https://github.com/alfredoperez/speckit-companion/pull/1177), [#1189](https://github.com/alfredoperez/speckit-companion/pull/1189), [#1190](https://github.com/alfredoperez/speckit-companion/pull/1190), [#1192](https://github.com/alfredoperez/speckit-companion/pull/1192), [#1212](https://github.com/alfredoperez/speckit-companion/pull/1212), [#1244](https://github.com/alfredoperez/speckit-companion/pull/1244)) <!-- area: overview -->
- **Choose how much to build.** Add guidance to a step, build one phase or story, or tick off the checklist before **Implement** starts. ([#1188](https://github.com/alfredoperez/speckit-companion/pull/1188), [#1210](https://github.com/alfredoperez/speckit-companion/pull/1210)) <!-- area: spec-viewer -->
- **See what a workflow will do.** Compare steps, documents and run size in **New workflow**, then see which workflow **New Spec** will use. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120), [#1206](https://github.com/alfredoperez/speckit-companion/pull/1206), [#1217](https://github.com/alfredoperez/speckit-companion/pull/1217), [#1241](https://github.com/alfredoperez/speckit-companion/pull/1241)) <!-- area: pipeline-builder -->
- **Run a workflow from its form.** Start in **Project setup**, then approve or reject a review or resume a failed step from the spec footer. ([#1112](https://github.com/alfredoperez/speckit-companion/pull/1112), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213)) <!-- area: pipeline-builder -->
- **Choose a workflow for your project.** Compare **Turbo**, **More checks**, **Forward specs** and **Roadmap** in the workflow guide before you choose a template. ([#1255](https://github.com/alfredoperez/speckit-companion/pull/1255)) <!-- area: docs -->

### Changed

- **Read the evidence behind a bug fix.** Compare returned and expected values, then read the test's recommendation and its reason at the end of the bug story. ([#1254](https://github.com/alfredoperez/speckit-companion/pull/1254), [#1257](https://github.com/alfredoperez/speckit-companion/pull/1257), [#1258](https://github.com/alfredoperez/speckit-companion/pull/1258)) <!-- area: spec-viewer -->
- **See what an idea leaves out.** Compare options side by side, read what falls outside scope and answer each shared question once. ([#1245](https://github.com/alfredoperez/speckit-companion/pull/1245), [#1256](https://github.com/alfredoperez/speckit-companion/pull/1256), [#1258](https://github.com/alfredoperez/speckit-companion/pull/1258)) <!-- area: spec-viewer -->
- **See what runs inside a workflow.** See the steps inside branches and loops, spot overlay changes and attach hooks to the bug steps where they run. ([#1182](https://github.com/alfredoperez/speckit-companion/pull/1182), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213)) <!-- area: pipeline-builder -->

### Fixed

- **Find what your project needs.** Open the fix from **Project health**, see which worktree holds a read-only spec or trust a folder from the sidebar. ([#1111](https://github.com/alfredoperez/speckit-companion/pull/1111), [#1125](https://github.com/alfredoperez/speckit-companion/pull/1125), [#1178](https://github.com/alfredoperez/speckit-companion/pull/1178), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213)) <!-- area: install -->

## [0.43.0] - 2026-12-19

Follow specs across your worktrees and across their own history, and comment on a spec after it is done.

### Highlights

#### Follow specs running in other worktrees
The Specs list shows ==each worktree's specs, tagged with its branch==, and opens them read-only.
<!-- area: sidebar; pr: 1088; media: worktree-specs -->

#### Follow a spec's history both ways
Extends and Replaces open that spec, and ==an older spec names the specs that replaced it==.
<!-- area: spec-viewer; pr: 1089; media: spec-links -->

### Fixed
- **The execution order reads on one line.** Each phase keeps its own name and count in the strip instead of ==wrapping one word a line==. ([#1078](https://github.com/alfredoperez/speckit-companion/pull/1078)) <!-- area: spec-viewer -->
- **Completed specs take review comments again.** You can comment on any line and Refine it, and ==the spec stays completed==. ([#1085](https://github.com/alfredoperez/speckit-companion/pull/1085)) <!-- area: spec-viewer -->

## [0.42.0] - 2026-11-30

The Workflow Builder is redesigned, and stock Spec Kit projects get the same board.

### Highlights

#### Read the whole pipeline at a glance
Each step is a lane of cards, and ==hooks sit inside their node== with whether they ran last time. Your own changes are marked in color.
<!-- area: pipeline-builder; pr: 1069; media: builder-lanes -->

#### Add a hook where it runs
Click **+ before** or **+ after** on a node, and one window ==names where it lands==. Pick a skill, an instruction, a shell command or a node file.
<!-- area: pipeline-builder; pr: 1069; media: builder-add-hook -->

#### Review, then build
A bar appears only when something is ==not built yet==. It shows what differs and any hook that would do nothing, then builds.
<!-- area: pipeline-builder; pr: 1069; media: builder-build-bar -->

#### Swap one section of a document
Open a node's **Document** to replace one section with an alternative and preview the outline. After a build, ==the next run follows it==.
<!-- area: pipeline-builder; pr: 1069; media: builder-document -->

#### Stock Spec Kit on the same board
Stock projects get the lanes, with hooks saved to their own file. **Override in this project** gives you ==your own template copy==, and Spec Kit's files open read-only.
<!-- area: pipeline-builder; pr: 1069, 1072; media: builder-stock, builder-stock-override -->

### Added
- **Switch and create workflows from the header.** The workflow list shows each saved one, and **New workflow…** starts from Shipped, this project or a preset. ([#1069](https://github.com/alfredoperez/speckit-companion/pull/1069)) <!-- area: pipeline-builder -->
- **Move, replace or remove from a popover.** Places the run would refuse are greyed out with ==the reason==, and a removed node keeps an **Undo**. ([#1069](https://github.com/alfredoperez/speckit-companion/pull/1069)) <!-- area: pipeline-builder -->
- **A narrow panel keeps every control.** Lanes stack, popovers ==open as sheets==, and Cancel and Add span the full width. ([#1069](https://github.com/alfredoperez/speckit-companion/pull/1069)) <!-- area: pipeline-builder -->

### Fixed
- **A fresh clone reads as built.** A project you just cloned ==no longer asks for a build== it already has. ([#1071](https://github.com/alfredoperez/speckit-companion/pull/1071)) <!-- area: pipeline-builder -->
- **A finished spec opens on its Overview.** The first paint shows the Overview with Overview selected in the rail, instead of the Specification. ([#1075](https://github.com/alfredoperez/speckit-companion/pull/1075)) <!-- area: spec-viewer -->


