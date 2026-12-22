# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Highlights

#### Several projects in one window
Open a few projects together and the Specs list ==groups specs by project==. New Spec, the Workflow Builder and every step work in the project you choose.
<!-- area: sidebar; pr: 1128, 1129, 1130, 1131 -->

#### Answer the review on the page
Pick a plan option from its drawing, keep or overrule an assumption, and mark verify steps ==Pass, Fail or Skip==. **Refine** sends the assistant what you overruled or answered.
<!-- area: spec-viewer; pr: 1113, 1124 -->

#### See a spec's whole chain
The Overview draws ==every spec before and after== this one, and a click opens it. It also lists what you decided in the spec it extends or replaces.
<!-- area: overview; pr: 1118, 1122 -->

### Added
- **Know when a review is out of date.** A spec or plan edited after you approved it says ==Changed since review== in the viewer and the sidebar. ([#1127](https://github.com/alfredoperez/speckit-companion/pull/1127)) <!-- area: spec-viewer -->
- **Find text in Companion panels.** Press ==Ctrl+F / Cmd+F== to search the spec viewer, spec editor, Workflow Builder and create panels with VS Code's find box. ([#1126](https://github.com/alfredoperez/speckit-companion/pull/1126)) <!-- area: spec-viewer -->
- **Know who checked the requirements.** The Overview says ==who compared the code with the spec==, and what the assistant is least sure about. ([#1118](https://github.com/alfredoperez/speckit-companion/pull/1118)) <!-- area: overview -->
- **More ways to start a workflow.** New workflow offers ==Normal, More checks and Turbo== beside Brownfield and Classic. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120)) <!-- area: pipeline-builder -->

### Fixed
- **Read-only specs say why.** A spec from another worktree ==names the worktree to open==, and hides Refine and every button that could not work there. ([#1125](https://github.com/alfredoperez/speckit-companion/pull/1125)) <!-- area: spec-viewer -->
- **Refine sends one comment.** **Refine** on a comment sends ==only that comment==, and a narrow panel keeps Archive and Regenerate under Other actions. ([#1124](https://github.com/alfredoperez/speckit-companion/pull/1124)) <!-- area: spec-viewer -->
- **SpecKit stays visible in Restricted Mode.** The Specs view says what is off ==until you trust the folder==, with a button to trust it. ([#1111](https://github.com/alfredoperez/speckit-companion/pull/1111)) <!-- area: sidebar -->
- **A fuller, clearer Spec tab.** It shows ==each story's tasks and Clarify==, scenario labels are readable in light themes, and files show one icon. ([#1103](https://github.com/alfredoperez/speckit-companion/pull/1103), [#1133](https://github.com/alfredoperez/speckit-companion/pull/1133)) <!-- area: spec-viewer -->
- **Upgrade Spec Kit on Windows.** The upgrade command ==runs uv for you== when Spec Kit was installed with it. ([#1112](https://github.com/alfredoperez/speckit-companion/pull/1112)) <!-- area: install -->
- **A bug review keeps your answer.** Approve and Reject send ==the answer you clicked==, even when your project reorders the gate's options. ([#1112](https://github.com/alfredoperez/speckit-companion/pull/1112)) <!-- area: sidebar -->
- **Cancel works in New Spec.** Cancel and Escape ask ==before they drop what you typed==, then close the panel. ([#1141](https://github.com/alfredoperez/speckit-companion/pull/1141)) <!-- area: create-spec -->
- **A short spec's Overview has no empty band.** The run strip ==ends on one line== when the spec has nothing else to show. ([#1141](https://github.com/alfredoperez/speckit-companion/pull/1141)) <!-- area: overview -->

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


