# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Highlights

#### Set up a project in one window
**Project setup** lists a project's extensions, bundles, workflows, presets and assistants. Add, update or remove one, and see ==the exact command first==.
<!-- area: pipeline-builder; pr: 1187, 1191, 1193, 1213 -->

#### Answer on the page
A plan that waits for you says so, with ==a button for each answer==. Pick a plan option, overrule an assumption, and mark verify steps Pass, Fail or Skip.
<!-- area: spec-viewer; pr: 1113, 1124, 1184, 1196 -->

#### Several projects in one window
The Specs, Bugs and Ideas lists ==group by project== when several are open. New Spec, New Bug and every step work in the project you choose.
<!-- area: sidebar; pr: 1128, 1129, 1130, 1131, 1197, 1199 -->

### Added
- **Run a workflow with buttons.** Start a Spec Kit workflow from Project setup, and ==approve, reject or resume it== from the spec's footer. ([#1213](https://github.com/alfredoperez/speckit-companion/pull/1213)) <!-- area: pipeline-builder -->
- **Say more with a step's button.** The arrow beside it ==adds guidance or builds one phase==, and **Change this spec** amends a finished plan. ([#1210](https://github.com/alfredoperez/speckit-companion/pull/1210)) <!-- area: spec-viewer -->
- **Tick your checklists.** Check items off in the viewer, and implement ==asks before it builds== while some are open. ([#1188](https://github.com/alfredoperez/speckit-companion/pull/1188)) <!-- area: spec-viewer -->
- **Compare templates before you pick one.** New workflow shows what each one is for, with a picture, and New Spec ==names the workflow it will run==. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120), [#1206](https://github.com/alfredoperez/speckit-companion/pull/1206), [#1217](https://github.com/alfredoperez/speckit-companion/pull/1217)) <!-- area: pipeline-builder -->
- **A fuller Overview.** It draws ==the chain of linked specs==, links the pull request, lists the files and says who checked the requirements. ([#1118](https://github.com/alfredoperez/speckit-companion/pull/1118), [#1122](https://github.com/alfredoperez/speckit-companion/pull/1122), [#1177](https://github.com/alfredoperez/speckit-companion/pull/1177), [#1212](https://github.com/alfredoperez/speckit-companion/pull/1212)) <!-- area: overview -->
- **Know when a review is out of date.** A spec or plan edited after you approved it says ==Changed since review== in the viewer and the sidebar. ([#1127](https://github.com/alfredoperez/speckit-companion/pull/1127)) <!-- area: spec-viewer -->
- **Find text in Companion panels.** Press ==Ctrl+F / Cmd+F== to search the spec viewer, spec editor, Workflow Builder and create panels with VS Code's find box. ([#1126](https://github.com/alfredoperez/speckit-companion/pull/1126)) <!-- area: spec-viewer -->

### Fixed
- **The Workflow Builder draws what runs.** Every step, branch and overlay has its own card, ==a hook on a bug step runs==, and the **Move** links are readable. ([#1182](https://github.com/alfredoperez/speckit-companion/pull/1182), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213), [#1217](https://github.com/alfredoperez/speckit-companion/pull/1217)) <!-- area: pipeline-builder -->
- **An update never loses your preset.** It keeps the preset's priority, and **Update** shows only when ==Spec Kit can add it back==. ([#1179](https://github.com/alfredoperez/speckit-companion/pull/1179)) <!-- area: pipeline-builder -->
- **Install and health you can trust.** You get ==the latest released Spec Kit==, and Project health warns about missing files or an old version. ([#1112](https://github.com/alfredoperez/speckit-companion/pull/1112), [#1178](https://github.com/alfredoperez/speckit-companion/pull/1178), [#1213](https://github.com/alfredoperez/speckit-companion/pull/1213)) <!-- area: install -->
- **Companion says what is off, and why.** Read-only specs ==name the worktree to open==, and Restricted Mode has a button to trust the folder. ([#1111](https://github.com/alfredoperez/speckit-companion/pull/1111), [#1125](https://github.com/alfredoperez/speckit-companion/pull/1125)) <!-- area: sidebar -->
- **Smaller fixes around a spec.** Totals ==count every task and check==, **Refine** sends only its comment, **Cancel** asks before dropping text, and bug rows have a menu. ([#1103](https://github.com/alfredoperez/speckit-companion/pull/1103), [#1112](https://github.com/alfredoperez/speckit-companion/pull/1112), [#1124](https://github.com/alfredoperez/speckit-companion/pull/1124), [#1133](https://github.com/alfredoperez/speckit-companion/pull/1133), [#1141](https://github.com/alfredoperez/speckit-companion/pull/1141), [#1201](https://github.com/alfredoperez/speckit-companion/pull/1201), [#1215](https://github.com/alfredoperez/speckit-companion/pull/1215)) <!-- area: spec-viewer -->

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


