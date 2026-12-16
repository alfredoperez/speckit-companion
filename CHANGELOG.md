# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added
- **Follow specs running in other worktrees.** The Specs list shows ==each worktree's specs, tagged with its branch==, and opens them read-only. ([#1088](https://github.com/alfredoperez/speckit-companion/pull/1088)) <!-- area: sidebar -->
- **Follow a spec's history both ways.** Extends and Replaces open that spec, and ==an older spec names the specs that replaced it==. ([#1089](https://github.com/alfredoperez/speckit-companion/pull/1089)) <!-- area: spec-viewer -->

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

## [0.41.0] - 2026-11-24

Project health in the sidebar, Spec Kit presets in the Workflow Builder, and open questions you can clarify from the spec header.

### Highlights

#### Spec Kit presets in the Workflow Builder
A panel lists each installed preset and what it replaces, and ==warns when it clashes with Companion==.
<!-- area: pipeline-builder; pr: 1044; media: builder-presets -->

#### Clarify open questions from the header
The spec header counts the ==open questions left== in the spec, and pressing it runs Clarify.
<!-- area: spec-viewer; pr: 1046; media: open-questions -->

#### See when a spec was amended
The Overview counts the amendments and ==names the last change==.
<!-- area: overview; pr: 1042; media: overview-amended -->

### Added
- **A project health check in the sidebar.** Project health lists ==the CLI, Companion, constitution and AI agent==, and a click runs the fix. ([#1048](https://github.com/alfredoperez/speckit-companion/pull/1048)) <!-- area: sidebar -->
- **Stage times for bugs run in chat.** A bug's page shows ==how long assess, fix and test took== and marks a stage that stopped early. ([#1023](https://github.com/alfredoperez/speckit-companion/pull/1023)) <!-- area: spec-viewer -->

### Fixed
- **Custom workflows open the spec like stock ones.** A workflow's Specification step ==opens the feature spec== and keeps it out of the sub-documents. ([#1062](https://github.com/alfredoperez/speckit-companion/pull/1062)) <!-- area: spec-viewer -->
- **Phases with several files read cleanly.** A phase listing two or more files shows ==one files chip== instead of stray markup. ([#1059](https://github.com/alfredoperez/speckit-companion/pull/1059)) <!-- area: spec-viewer -->


