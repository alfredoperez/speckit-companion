# Changelog — SpecKit Companion spec-kit Extension

All notable changes to the **spec-kit extension** (`id: companion`) are documented here.

> This is **not** the VS Code extension. The spec-kit extension is versioned independently (`extension.yml` `version`); the VS Code GUI's changelog lives at the repo root: [`../CHANGELOG.md`](../CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/); this extension follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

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

## [0.29.0] - 2026-11-24

Amend a spec after work starts, settle open questions before plan, and have implement check every requirement.

### Added
- **Amend a spec after work has started.** The amend command edits the spec in place, records the change, and ==replans only when requirements changed==. ([#1042](https://github.com/alfredoperez/speckit-companion/pull/1042)) <!-- area: pipeline -->
- **Bug runs typed in chat leave a record.** Assess, fix and test each record ==their start, finish and outcome== in the bug's own folder. ([#1023](https://github.com/alfredoperez/speckit-companion/pull/1023)) <!-- area: run-record -->
- **Doctor checks plugin freshness.** It flags each Claude Code plugin your Companion config or project nodes call that is ==behind its marketplace==, naming both versions. ([#1004](https://github.com/alfredoperez/speckit-companion/pull/1004)) <!-- area: install -->

### Changed
- **Implement checks the requirements by default.** Above simple size, a worker that never saw the plan calls each requirement ==met, missing or at risk==. ([#1038](https://github.com/alfredoperez/speckit-companion/pull/1038)) <!-- area: pipeline -->
- **Specify asks its open questions before plan.** Auto assumes an answer and ==records a concern for each==, and every spec states its non-goals and verification plan. ([#1037](https://github.com/alfredoperez/speckit-companion/pull/1037)) <!-- area: pipeline -->
- **Plan writes only the design docs needed.** A data model is written only for ==a new entity==, and contracts only for a new or changed API. ([#1004](https://github.com/alfredoperez/speckit-companion/pull/1004)) <!-- area: pipeline -->

### Fixed
- **Wave times stay honest when tasks close late.** Tasks closed together share ==one time== instead of each showing zero, and each close names the next wave to close. ([#1019](https://github.com/alfredoperez/speckit-companion/issues/1019)) <!-- area: run-record -->
- **Plan blocks work on an installed extension.** Picking call paths, code pins, states or screens in the plan step ==finds its guides== instead of crashing. ([#1039](https://github.com/alfredoperez/speckit-companion/pull/1039)) <!-- area: install -->


