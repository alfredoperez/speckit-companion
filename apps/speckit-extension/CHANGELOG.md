# Changelog — SpecKit Companion spec-kit Extension

All notable changes to the **spec-kit extension** (`id: companion`) are documented here.

> This is **not** the VS Code extension. The spec-kit extension is versioned independently (`extension.yml` `version`); the VS Code GUI's changelog lives at the repo root: [`../CHANGELOG.md`](../CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/); this extension follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Set a step's opening line.** Add `opening` to a step in your workflow file to replace its first instruction. ([#1331](https://github.com/alfredoperez/speckit-companion/issues/1331)) <!-- area: pipeline -->
- **Every run remembers its workflow.** The run record keeps ==the workflow's name== and notes when a search for an earlier spec finds nothing. ([#1335](https://github.com/alfredoperez/speckit-companion/pull/1335)) <!-- area: run-record -->
- **Code notes point at a word.** A note in a plan can name the word it explains, and the viewer ==underlines it==. ([#1339](https://github.com/alfredoperez/speckit-companion/issues/1339)) <!-- area: pipeline -->
- **Catch the button that does nothing.** Turn on **Try it in the running app**: implement tries what a person sees and ==the flows you list==, with screenshots. ([#1346](https://github.com/alfredoperez/speckit-companion/pull/1346), [#1349](https://github.com/alfredoperez/speckit-companion/pull/1349)) <!-- area: pipeline -->

### Changed

- **A step named for what it does.** In the Workflow Builder, **Take the short or the full path** is the step that ==picks your path==. ([#1335](https://github.com/alfredoperez/speckit-companion/pull/1335)) <!-- area: pipeline-builder -->
- **See why a change got its size.** The size line names ==the test that decided==: understood, contained risk, or resumable from the diff. ([#1335](https://github.com/alfredoperez/speckit-companion/pull/1335)) <!-- area: pipeline -->
- **Know which steps a small change skips.** Specify ends with one line that names them and says ==how to ask for the full path==. ([#1335](https://github.com/alfredoperez/speckit-companion/pull/1335)) <!-- area: pipeline -->
- **Guided keeps you involved.** It replaces **More checks**; what Brownfield, Forward specs and Roadmap added is ==one optional step== away. ([#1332](https://github.com/alfredoperez/speckit-companion/issues/1332)) <!-- area: pipeline -->
- **Turbo runs all four steps, each one short.** Every change gets a short spec, plan and task list, with no size check. ([#1331](https://github.com/alfredoperez/speckit-companion/issues/1331)) <!-- area: pipeline -->
- **Classic writes Spec Kit's own documents.** Start a new **Classic spec-kit** workflow, and every change gets a spec, plan and task list with your templates' exact sections. ([#1337](https://github.com/alfredoperez/speckit-companion/pull/1337)) <!-- area: pipeline -->

## [0.44.0] - 2026-12-27

Plan asks before it breaks a project rule, new templates set how much checking you get, and the code step stays in one session.

### Added

- **Read what changes first.** A new spec opens with two sentences on what changes before you get to the stories and requirements. ([#1240](https://github.com/alfredoperez/speckit-companion/pull/1240)) <!-- area: pipeline -->
- **Split a big change before you plan.** With **Roadmap**, approve a split into two to six linked specs, and **Resume** names the next slice to build. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120), [#1121](https://github.com/alfredoperez/speckit-companion/pull/1121), [#1207](https://github.com/alfredoperez/speckit-companion/pull/1207), [#1285](https://github.com/alfredoperez/speckit-companion/pull/1285)) <!-- area: pipeline -->
- **Ask before building on a guess.** Use **More checks** to settle an open choice and flag plan claims nobody has checked. ([#1119](https://github.com/alfredoperez/speckit-companion/pull/1119), [#1180](https://github.com/alfredoperez/speckit-companion/pull/1180)) <!-- area: pipeline -->
- **Set the size of a run.** Write `treat this as simple` in your request for a small run that still keeps your required hooks. ([#1120](https://github.com/alfredoperez/speckit-companion/pull/1120), [#1183](https://github.com/alfredoperez/speckit-companion/pull/1183)) <!-- area: pipeline -->
- **Your project rules follow the work.** Resolve rule conflicts during planning, then see the same rules applied to tasks and code. ([#1135](https://github.com/alfredoperez/speckit-companion/pull/1135), [#1137](https://github.com/alfredoperez/speckit-companion/pull/1137), [#1141](https://github.com/alfredoperez/speckit-companion/pull/1141), [#1185](https://github.com/alfredoperez/speckit-companion/pull/1185)) <!-- area: pipeline -->
- **See every run in the history.** Find **Clarify**, **Analyze** and **Checklist** with their times, and time a step's parts with the `debug-timing` hook. ([#1204](https://github.com/alfredoperez/speckit-companion/pull/1204), [#1287](https://github.com/alfredoperez/speckit-companion/pull/1287)) <!-- area: run-record -->

### Changed

- **Finish when the checks are done.** A clean requirements check can finish your spec, and a build isn't done while its checks or review still run. ([#1118](https://github.com/alfredoperez/speckit-companion/pull/1118), [#1186](https://github.com/alfredoperez/speckit-companion/pull/1186), [#1196](https://github.com/alfredoperez/speckit-companion/pull/1196), [#1203](https://github.com/alfredoperez/speckit-companion/pull/1203), [#1303](https://github.com/alfredoperez/speckit-companion/pull/1303)) <!-- area: pipeline -->
- **Build one part or every phase.** Choose a phase or story for **Implement**, or let one session build every phase and record progress after each. ([#1113](https://github.com/alfredoperez/speckit-companion/pull/1113), [#1210](https://github.com/alfredoperez/speckit-companion/pull/1210)) <!-- area: pipeline -->
- **A workflow follows through.** Run `specify workflow run` to use your own steps, pause at questions and build the work **Converge** adds. ([#1205](https://github.com/alfredoperez/speckit-companion/pull/1205)) <!-- area: pipeline -->

### Fixed

- **A failed check says why.** See which step failed, read its last lines and follow the path to the output, with your home folder left out. ([#1123](https://github.com/alfredoperez/speckit-companion/pull/1123), [#1239](https://github.com/alfredoperez/speckit-companion/pull/1239), [#1286](https://github.com/alfredoperez/speckit-companion/pull/1286)) <!-- area: pipeline -->
- **Records match what happened.** The doctor, the risk level and the task counts are right, and a solved concern can be closed. ([#1291](https://github.com/alfredoperez/speckit-companion/pull/1291), [#1292](https://github.com/alfredoperez/speckit-companion/pull/1292)) <!-- area: run-record -->
- **Specs land right, on Windows too.** Workflows build on Windows, spec names keep their accents and **Auto** stays in the assigned branch or worktree. ([#1114](https://github.com/alfredoperez/speckit-companion/pull/1114), [#1176](https://github.com/alfredoperez/speckit-companion/pull/1176), [#1181](https://github.com/alfredoperez/speckit-companion/pull/1181), [#1299](https://github.com/alfredoperez/speckit-companion/pull/1299)) <!-- area: pipeline -->

## [0.31.0] - 2026-12-19

Four optional pieces for the pipeline: review sections, a worktree per spec, questions before drafting, and a project file.

### Added
- **Optional review sections.** Six nodes you can turn on add ==what to review, the options and a by-hand check== to specs and plans. ([#1079](https://github.com/alfredoperez/speckit-companion/pull/1079)) <!-- area: pipeline -->
- **Start a spec in its own worktree.** An optional specify node gives ==each new spec its own git worktree==, so two specs never edit the same files. ([#1091](https://github.com/alfredoperez/speckit-companion/pull/1091)) <!-- area: pipeline -->
- **Ask before drafting an unclear request.** An optional specify node ==asks up to three questions first==, instead of writing a spec on a guess. ([#1092](https://github.com/alfredoperez/speckit-companion/pull/1092)) <!-- area: pipeline -->
- **A project file for every spec.** A new command drafts ==your project's mission, non-goals and stack==, and an optional specify node reads it first. ([#1093](https://github.com/alfredoperez/speckit-companion/pull/1093)) <!-- area: pipeline -->
