# Changelog — SpecKit Companion spec-kit Extension

All notable changes to the **spec-kit extension** (`id: companion`) are documented here.

> This is **not** the VS Code extension. The spec-kit extension is versioned independently (`extension.yml` `version`); the VS Code GUI's changelog lives at the repo root: [`../CHANGELOG.md`](../CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/); this extension follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **Your project rules hold everywhere.** Tasks and code follow your constitution, and plan ==stops and asks you== when a request breaks a rule. ([#1135](https://github.com/alfredoperez/speckit-companion/pull/1135), [#1141](https://github.com/alfredoperez/speckit-companion/pull/1141), [#1185](https://github.com/alfredoperez/speckit-companion/pull/1185)) <!-- area: pipeline -->
- **Converge runs when it can help.** A clean requirements check ==completes the spec== at the end of implement, and you can still run converge yourself. ([#1203](https://github.com/alfredoperez/speckit-companion/pull/1203)) <!-- area: pipeline -->
- **Four more workflow templates.** Start from ==More checks, Turbo, Forward specs or Roadmap==, which splits a change too big for one spec. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120), [#1121](https://github.com/alfredoperez/speckit-companion/pull/1121), [#1207](https://github.com/alfredoperez/speckit-companion/pull/1207)) <!-- area: pipeline -->
- **Ask about open choices and mark unchecked claims.** Two optional nodes ==ask you before building on a guess== and flag plan claims nobody checked. ([#1119](https://github.com/alfredoperez/speckit-companion/pull/1119), [#1180](https://github.com/alfredoperez/speckit-companion/pull/1180)) <!-- area: pipeline -->
- **Say the size you want.** Write "treat this as simple" in a request, and ==every run prints the size it chose and why==. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120)) <!-- area: pipeline -->
- **A straighter close-out.** A check by hand ==waits for a person==, and the receipts say who checked and what is in doubt. ([#1118](https://github.com/alfredoperez/speckit-companion/pull/1118), [#1123](https://github.com/alfredoperez/speckit-companion/pull/1123), [#1196](https://github.com/alfredoperez/speckit-companion/pull/1196)) <!-- area: pipeline -->
- **Every run in the history.** Clarify, Analyze and Checklist are ==recorded with their times==, typed or from a button. ([#1204](https://github.com/alfredoperez/speckit-companion/pull/1204)) <!-- area: pipeline -->
- **A workflow run finishes the job.** `specify workflow run` ==builds what converge adds==, stops at open questions and takes your own steps. ([#1205](https://github.com/alfredoperez/speckit-companion/pull/1205)) <!-- area: pipeline -->

### Changed
- **The code step stays in one session.** It builds every phase itself, or ==only the phase or story you name==, and records progress once per phase. ([#1113](https://github.com/alfredoperez/speckit-companion/pull/1113), [#1210](https://github.com/alfredoperez/speckit-companion/pull/1210)) <!-- area: pipeline -->

### Fixed
- **Required hooks always run.** They run ==on small changes too==, and the offer to commit appears whenever converge finishes the spec. ([#1183](https://github.com/alfredoperez/speckit-companion/pull/1183)) <!-- area: pipeline -->
- **One spec, one folder, the right name.** Names ==keep their accents and letters==, a ticket id is not the number, and Auto keeps your branch or worktree. ([#1114](https://github.com/alfredoperez/speckit-companion/pull/1114), [#1176](https://github.com/alfredoperez/speckit-companion/pull/1176), [#1181](https://github.com/alfredoperez/speckit-companion/pull/1181)) <!-- area: pipeline -->
- **Plans and tasks miss less.** Contracts cover events, libraries and file formats, and tasks name limited fields so ==Analyze stops flagging them==. ([#1132](https://github.com/alfredoperez/speckit-companion/pull/1132), [#1185](https://github.com/alfredoperez/speckit-companion/pull/1185)) <!-- area: pipeline -->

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


