# Changelog — SpecKit Companion spec-kit Extension

All notable changes to the **spec-kit extension** (`id: companion`) are documented here.

> This is **not** the VS Code extension. The spec-kit extension is versioned independently (`extension.yml` `version`); the VS Code GUI's changelog lives at the repo root: [`../CHANGELOG.md`](../CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/); this extension follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **Your project rules hold until you say so.** When a request breaks a constitution rule, plan ==stops and asks you first==, and Spec Kit's own tasks command waits too. ([#1135](https://github.com/alfredoperez/speckit-companion/pull/1135), [#1141](https://github.com/alfredoperez/speckit-companion/pull/1141)) <!-- area: pipeline -->
- **Tasks that point at the data model.** The optional Cite constrained fields node names each required or limited field, so ==Analyze stops flagging covered fields==. ([#1132](https://github.com/alfredoperez/speckit-companion/pull/1132)) <!-- area: pipeline -->
- **Ask about open choices and mark unchecked claims.** Two optional nodes ==ask you before building on a guess== and flag plan claims nobody checked. ([#1119](https://github.com/alfredoperez/speckit-companion/pull/1119)) <!-- area: pipeline -->
- **Start from the spec that came before.** The Forward specs template ==finds the finished spec your change follows== and asks before linking it. ([#1121](https://github.com/alfredoperez/speckit-companion/pull/1121)) <!-- area: pipeline -->
- **Two more workflow templates.** Start from ==More checks for a careful review or Turbo for a small change==, and edit every step afterwards. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120)) <!-- area: pipeline -->
- **Say the size you want.** Write "treat this as simple" in a request, and ==every run prints the size it chose and why==. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120)) <!-- area: pipeline -->
- **A straighter close-out.** The requirements check ==names any earlier decision you broke==, and the receipts say who ran it and what is in doubt. ([#1118](https://github.com/alfredoperez/speckit-companion/pull/1118)) <!-- area: pipeline -->

### Changed
- **The code step stays in one session.** It builds every phase itself, ==records progress once per phase==, and never sits idle behind the requirements check. ([#1113](https://github.com/alfredoperez/speckit-companion/pull/1113)) <!-- area: pipeline -->
- **Plainer names for the review sections.** The optional review nodes title their sections ==Decisions needed and Open questions==. ([#1124](https://github.com/alfredoperez/speckit-companion/pull/1124)) <!-- area: pipeline -->

### Fixed
- **A ticket id is not the spec number.** A request that names `#931` ==gets the next spec number==, instead of a folder numbered 931. ([#1114](https://github.com/alfredoperez/speckit-companion/pull/1114)) <!-- area: pipeline -->
- **A failed check names the step that failed.** A recorded check that chains steps ==ends its result on the last step that ran==. ([#1123](https://github.com/alfredoperez/speckit-companion/pull/1123)) <!-- area: pipeline -->

## [0.31.0] - 2026-12-19

Four optional pieces for the pipeline: review sections, a worktree per spec, questions before drafting, and a project file.

### Added
- **Optional review sections.** Six nodes you can turn on add ==what to review, the options and a by-hand check== to specs and plans. ([#1079](https://github.com/alfredoperez/speckit-companion/pull/1079)) <!-- area: pipeline -->
- **Start a spec in its own worktree.** An optional specify node gives ==each new spec its own git worktree==, so two specs never edit the same files. ([#1091](https://github.com/alfredoperez/speckit-companion/pull/1091)) <!-- area: pipeline -->
- **Ask before drafting an unclear request.** An optional specify node ==asks up to three questions first==, instead of writing a spec on a guess. ([#1092](https://github.com/alfredoperez/speckit-companion/pull/1092)) <!-- area: pipeline -->
- **A project file for every spec.** A new command drafts ==your project's mission, non-goals and stack==, and an optional specify node reads it first. ([#1093](https://github.com/alfredoperez/speckit-companion/pull/1093)) <!-- area: pipeline -->

## [0.30.0] - 2026-11-30

Hooks record whether they ran, and a hands-off run ends on its summary.

### Added
- **Hooks record when they run.** The builder shows ==each hook's last run== and flags a skill hook that points at a skill you don't have. ([#1069](https://github.com/alfredoperez/speckit-companion/pull/1069)) <!-- area: pipeline-builder -->

### Fixed
- **Auto ends on its summary.** A hands-off run ==names what is left== instead of closing with a question nobody is there to answer. ([#1074](https://github.com/alfredoperez/speckit-companion/pull/1074)) <!-- area: pipeline -->


