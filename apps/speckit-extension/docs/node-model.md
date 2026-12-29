# Composable command nodes

The Companion commands are no longer single hand-written markdown files. Each one is **assembled from smaller pieces** — a short frame plus an ordered list of nodes — so the same building blocks can be reordered or, later, swapped out per project. This page is the map of how that works and what each piece is.

> **v1 is a pure refactor.** The commands assemble back to exactly the text they had before — byte for byte. The structure (nodes, order, metadata) ships now; *changing* what a command produces by adding or dropping a section is a later step. Two checks guard this: the node-assembly parity check and the existing part-fence parity check, both run in CI.

## The vocabulary

These four words mean specific things. "Node" used to get used loosely for all of them — it doesn't anymore.

- **step** — one entry in the workflow (`workflow.yml`): `specify`, `route`, `plan`, `converge`. A step maps to one dispatched `/speckit.companion.*` command.
- **node** — one section *inside* a command, written as its own file (e.g. `draft-spec`, `plan-doc`). This is the new thing.
- **part** — a reusable block shared across commands, injected by a fence (`<!-- speckit-companion:part NAME -->`): `timing`, `sizing`, `routing`, `self-advance`. Parts stay as inner fences inside node bodies — they are *not* nodes.
- **node hook** — a user-added `before`/`after` insert defined in `.specify/companion.yml`. Distinct from the engine-level **lifecycle hook** in `extension.yml` (`before_plan` / `after_plan` → capture).

## How a command is assembled

Each decomposed command lives under `apps/speckit-extension/nodes/<command>/`:

```
nodes/plan/
  _frame.md      # the non-reorderable preamble (verbatim, no node frontmatter)
  _order.yml     # order: [gather-context, plan-doc, constitution-check, side-files, handoff]
  gather-context.md
  plan-doc.md
  constitution-check.md
  side-files.md
  handoff.md
```

`scripts/assemble_nodes.py` builds the command body:

1. Read `_frame.md` verbatim — the command frontmatter, the `## User Input` block, the step-start / stock-hook / concise part fences, and the `## Outline` lead-in. This is connective glue you'd never reorder, so it has its own home outside the node list, and a rule that must reach every node lives here rather than in one of them.
2. Read each node named in `_order.yml`, strip its frontmatter, and concatenate the bodies in order.
3. Run the **part-fence pass** so inner `<!-- speckit-companion:part NAME -->` fences fill from `presets/_parts/`.
4. Append the **orchestrator** part, when present (run-time hook instructions; see below).

The output is written to `commands/speckit.companion.<command>.md` (still committed and whole). `build.py --check` re-assembles in memory and fails on any drift from the committed body. `check_shape_parity.py` then checks that every part region in the seven namespaced bodies matches its part in `presets/_parts/` byte-for-byte.

## A node file

```markdown
---
id: plan-doc
kind: author
command: plan
writes: plan.md            # METADATA ONLY in v1 — for the future config surface, not a runtime instruction
reads: [gather-context]    # advisory ordering, validated against the active recipe
---
2. Create `<feature_directory>/plan.md` with these sections, in order:
   ...
```

**Kinds** (each describes what the node does, so they're testable):

- **investigate** — reads/loads context, produces no artifact (e.g. `gather-context`).
- **author** — owns and writes a deliverable: a spec doc/section, or the working code (e.g. `draft-spec`, `plan-doc`, `implement-exec`).
- **gate** — a check or pause that may abort or skip (e.g. `constitution-check`).
- **control** — side-effecting orchestration: setup (`resolve-dir`), routing (`classify-size`, `branch`), finish (`finalize`), or the cross-cutting `handoff` that carries the trailing parts.

A node declares its output two ways. `writes:` is what the step always produces; `may-write:` is what it produces unless the size budget folds it away — `plan` writes `research.md` and `data-model.md` at `normal` and above and folds them into `plan.md` at `simple`. Both appear in the manifest and in the builder's artifact count, because a panel showing `plan` producing one file undercounts the step by three. Only `writes:` is checked by `--verify`: calling a `simple` run incomplete for doing what it was told is the manifest crying wolf.

## specify decomposition — the spike result

`specify` was the gating spike: would it cut to byte-identical, given its inline `sizing` fence, its lifecycle-START / completion / fast-path-fold bash, and the connective glue between numbered steps? **It did.** Every byte maps to exactly one node body, the `_frame`, or a named part, and the assembler reproduces the hand-written command byte-for-byte. specify ships decomposed in v1 alongside `plan`, `tasks`, and `implement`. The bash blocks and connective prose live inside their owning `control` nodes (`resolve-dir`, `finalize`); the inline `sizing` part stays a fence inside `classify-size`.

## Mapping table — every target node and where it came from

| Command | Node | Kind | Source |
|---------|------|------|--------|
| specify | `_frame` | — | new file (frontmatter + User Input + Outline lead-in) |
| specify | `resolve-dir` | control | new file (feature-dir setup + START bash) |
| specify | `draft-spec` | author | new file (spec.md sections) |
| specify | `review-first` | author | optional, off by default: the spec's Decisions needed lines (problem, biggest unknown, assumption to check) |
| specify | `code-gaps` | author | optional, off by default: the spec's Open questions section, where `(unverified)` claims live; checks git before calling a file missing |
| specify | `ask-first` | gate | optional, off by default: when the request is still unclear after a bounded look, asks up to three questions before drafting; unattended, records them as `Asked first:` concerns and stops |
| specify | `ask-choice` | gate | optional, off by default, placed after `quality-checklist` and before `branch`: on a `simple` change, asks the one choice the request left open and waits; unattended or under the workflow engine, records it as an `Asked choice:` concern and stops |
| specify | `project-context` | author | optional, off by default: reads `.specify/memory/project.md` before drafting, warns past 60 lines, and records a concern for each requirement that contradicts a project non-goal |
| specify | `follow-spec` | gate | optional, off by default, placed after `resolve-dir`: finds the finished spec this change follows, asks before linking it, and reads its decisions before drafting; unattended, it links only a spec the request names |
| specify | `roadmap` | gate | optional, off by default, placed after `persist-size`: for an `oversized` change it proposes slices and waits for a yes, then `roadmap.py` writes the parent's `roadmap.md` and one draft spec per slice with a `parent` link; unattended or under the workflow engine it never splits |
| specify | `resolve-dir-worktree` | control | optional variant of `resolve-dir`: mints the spec in a new git worktree beside the project, on a branch named after the spec (`mint-spec-dir.py --worktree`); skips outside git or inside a linked worktree |
| specify | `quality-checklist` | author | self-check of spec.md in place, no checklist file |
| specify | `classify-size` | control | new file — absorbs the `sizing` part fence inline |
| specify | `classify-size-simple` | control | optional variant of `classify-size`, kept for projects that saved the earlier Turbo: the verdict is `simple` unless the change is high risk or the request asks for the full pipeline |
| specify | `branch` | control | new file (simple/normal branching) |
| specify | `finalize` | control | new file (Output + completion + fast-path-fold bash) |
| specify | `handoff` | control | new file — absorbs the `timing` + `self-advance` part fences |
| specify | `draft-spec-lean` | author | optional variant of `draft-spec`, used by the Turbo preset: a short spec and no checklist |
| specify | `no-size` | control | optional variant of `branch`, used by the Turbo preset: no size, no folded steps |
| plan | `_frame` | — | new file |
| plan | `lean-plan` | control | optional variant of `gather-context`, used by the Turbo preset: a short look at the code, the budget for a short plan and one check of its decisions |
| plan | `gather-context` | investigate | new file |
| plan | `plan-doc` | author | new file (plan.md) |
| plan | `review-first` | author | optional, off by default: the plan's Decisions needed lines (decide, riskiest file, must not break) |
| plan | `options` | author | optional, off by default: the Summary's `One way` and `Not <alternative>` lines |
| plan | `verify` | author | optional, off by default: the plan's Verify do/see lines, each ending with the requirement it proves, the seed for verify.md |
| plan | `mark-claims` | author | optional, off by default: each claim about today's code cites `path:line` or ends `(unverified)` |
| plan | `ask-choice` | gate | optional, off by default, placed last before `handoff`: asks the open `Decide:` choice as the plan's review stop, and corrects the plan before the step closes; approving a gate never answers it, and the workflow file's `plan-answered` step stops the engine until it is answered |
| plan | `pick-blocks` | author | new file, decides which plan blocks to write and records the pick as `planBlocksPicked`; `planBlocks` is what the plan holds, set again whenever the plan check runs and when the step closes |
| plan | `constitution-check` | gate | one row per principle; when the request itself breaks a binding rule, asks on the `Decide:` line before research and waits |
| plan | `side-files` | author | new file |
| plan | `handoff` | control | new file — absorbs `timing` + `self-advance` |
| tasks | `_frame` | — | new file |
| tasks | `tasks-doc` | author | new file (tasks.md) |
| tasks | `tasks-doc-lean` | author | optional variant of `tasks-doc`, used by the Turbo preset: one flat list in build order |
| tasks | `tests-in-place` | author | optional, off by default: puts each story's tests in the area's existing test files |
| tasks | `handoff` | control | new file — absorbs `timing` + `self-advance` |
| implement | `_frame` | — | new file |
| implement | `implement-exec` | author | new file (executes tasks.md and runs the checks) — single author node |
| implement | `check-requirements` | gate | runs by default above `simple` size: a worker with only the requirements, the diff and the linked specs' decisions calls each requirement met, missing or at risk, and names each decision the diff goes against |
| implement | `try-in-app` | gate | optional, off by default, placed after `check-requirements`: starts the app named under `app` in `companion.yml` with `run-app.py`, gives each of up to five visible requirements, and each of up to five flows listed under `app.flows`, to a worker that sees only the screen, and leaves what it could not check as open steps in `verify.md` |
| implement | `record-verified` | control | records what was verified, decided and left open, split out of `implement-exec` to keep nodes under the word limit |
| implement | `handoff` | control | new file — absorbs `timing` + `self-advance` |
| classify | — | — | **existing command** (`speckit.companion.classify.md`) — stays separately dispatchable; not decomposed in v1 |
| mark-complete | — | — | **existing command** (`speckit.companion.mark-complete.md`) — stays separately dispatchable for marking a spec complete by hand; not decomposed in v1 |


**Nodes stay under 1,000 words.** `instruction-budget.py --strict` (run in CI) fails any node or shared part past that limit. The limit is a constant in the script, not a recorded mark, so a node that outgrows it gets split rather than the number raised. The per-command directive table it prints is a report only.
Parts (`sizing`, `timing`, `self-advance`, `routing`) stay in `presets/_parts/` and are absorbed as inner fences inside the node bodies that already carried them.

## How a stock run is captured

The namespaced `/speckit.companion.*` commands above are assembled from nodes and record their own timing in the body. The **stock** `/speckit.*` commands are spec-kit's own text, which the extension never edits, so a plain SpecKit run is recorded from outside by the lifecycle hooks in `extension.yml`: `speckit.companion.before-step` writes each step's start and the `after-*` commands write its finish. Each hook is one `write-context.py --hook start|finish --step <step>` call. Specify's start is saved outside the project before the step and written by `after_specify`, because the feature directory does not exist when the step begins. [commands.md](./commands.md#lifecycle-hooks) lists every hook.

Those hooks land in the project's `.specify/extensions.yml`, which a Companion command also reads. A Companion command skips any hook there whose `extension` is `companion`, because it already recorded that step itself and running the hook would write it a second time. The rule lives in the shared `speckit-hooks` part (`presets/_parts/speckit-hooks.md`).

## Two hook systems — stock `extensions.yml` *and* Companion `companion.yml`

There are two independent hook files, and a Companion run fires **both**:

- **`.specify/extensions.yml`** is **stock spec-kit's** own extension registry — how installed spec-kit extensions (the git extension, and any others) attach `before_<step>` / `after_<step>` work to the lifecycle. Stock `/speckit.*` commands check it; so must Companion, or those extensions silently no-op under the Companion pipeline (e.g. the git extension's branch-on-specify never fires). Each command frame opens with a **Pre-Execution Checks** block — the shared `speckit-hooks` part (`presets/_parts/speckit-hooks.md`) — that reads `extensions.yml`, runs the `before_<step>` hooks before the command's work and the `after_<step>` hooks once it's reported, using the exact upstream output format and the same silent-skip-on-missing/malformed stance. This keeps stock-extension parity. On a small change specify runs the required hooks of the plan and tasks steps it folds, and an optional `after_implement` hook, such as a commit, is offered once the spec is completed.
- **`.specify/companion.yml`** (below) is **Companion's own** node-hook + recipe layer, appended as the `orchestrator` part. It is unrelated to `extensions.yml` and keyed by *node id*, not lifecycle step.

A run therefore fires stock extension hooks (compatibility) *and* Companion node hooks (customization). Both follow the "never fail the host command" rule.

## `.specify/companion.yml` — hooks and recipes

This optional, project-local file is how a team customizes the pipeline without forking any command. It is **deltas only**: if it's absent, every command runs exactly as shipped. The AI reads it at run time — there is no engine; the orchestrator instructions appended to each command (the `orchestrator` part) tell the AI what to do with it. `scripts/companion_config.py` is the executable spec of the same contract, unit-tested in CI so the prose and the behavior can't drift.

### Node hooks

Attach your own work `before` or `after` any node, keyed by the node's id:

```yaml
commands:
  implement:
    hooks:
      before:
        handoff:
          - { type: command, run: "npm test" }            # AI runs it with its terminal tool
          - { type: prompt,  text: "Confirm the CHANGELOG is updated." }  # AI inlines this instruction
      after:
        implement-exec:
          - { type: node, ref: review }                    # AI reads .specify/companion/nodes/review.md and runs it
```

- **Anchors** are `before`/`after` a named node. Several hooks at one anchor run **top to bottom, in declared order**.
- **An anchor names the step, a phase, or a node.** A name can mean more than one of those at once — the shipped `auto` step has a phase and a node both called `orchestrate` — so one wins: the step's own name first, then a node, then a phase. That is the order the command body is spliced in, and the same order the Workflow Builder draws by, so a hook appears once and on the boundary it actually runs at.
- **Hook types:** `command` (run a shell command — needs a terminal tool; chat-only providers degrade gracefully), `prompt` (an inline instruction), `node` (run a user node file from `.specify/companion/nodes/<id>.md`).
- **`background: true`** on any hook kicks it off and lets the pipeline continue without waiting — so a slow side-effect never holds the spec prisoner:

  ```yaml
  - { type: command, run: "npm run e2e", background: true }
  ```

  Use it for slow, independent work (a test run, a build, a notification). **Don't** put it on anything that writes `.spec-context.json` (the timing/capture calls): those are fast already, and two of them racing in the background can lose an update on the shared file. Background is for side-effects, not bookkeeping.

### Hook types

| type | carries | use it for |
|---|---|---|
| `prompt` | `text` | one instruction at that point |
| `command` | `run` | a shell line to run |
| `node` | `ref` → a file in `presets/_parts/` | another node's body, spliced in whole |
| `skill` | `ref` → a skill name, optional `text` | work the project has already written down |

A `node` ref is looked for in the project's `.specify/companion/nodes/` first, then in `presets/_parts/`, which is how the extension ships a node a project attaches with one line. The Companion plan step already carries a `pick-blocks` node that prints the four grammars below for the blocks a change needs, so attaching is for the stock pipeline or a project that always wants one; the check runs when the step closes either way. [`call-paths`](./call-paths.md) is one: it adds the functions a change reaches to the plan, and a check verifies every file and line it cites. [`screens`](./screens.md) is another: it adds a rough wireframe of what a person sees. [`code-pins`](./code-pins.md) is a third: it pins a note under the one line of code that needs it, and the same check holds each cited range to the file. [`states`](./states.md) is a fourth: it adds a lifecycle the viewer draws as a diagram you can click through.

`skill` is the one that carries no text of its own. A project that has written a skill has already written the instructions; copying them into a node forks them the first time the skill is edited. The hook names it and the assistant loads it, the same way a person would ask for it:

```yaml
commands:
  plan:
    hooks:
      after:
        check:
          - { type: skill, ref: verify-code-review, text: "Fail the plan on a regression." }
```

The build cannot see whether that skill exists — the assistant resolves it — so the only thing checked is that a name was given. An unnamed one would render an instruction to invoke nothing.

### The project's app

`app.start` and `app.url` say how to run the project and where it answers. Any node that needs the app reads these two and calls `run-app.py start` and `run-app.py stop`, never a start of its own. The node passes the command on the command line, so a person sees what runs, as with a `command` hook. The [site's steps page](https://speckit-companion.dev/docs/steps/#trying-it-in-the-running-app) shows how a project sets them.

### Recipes

A recipe replaces a command's node order with `nodes: [...]`:

```yaml
commands:
  plan:
    nodes: [gather-context, plan-doc, side-files, handoff]   # drops constitution-check
```

In v1 this changes *assembly order only*, not the per-node output text — true add/drop-a-section composition is a later step. A recipe that drops a node which a kept node still `reads:` is a **load-time error**, so a recipe can't silently break the pipeline.

### Naming and grouping the phases

The shipped grouping lives in each command's `_order.yml`. A project replaces it wholesale:

```yaml
commands:
  specify:
    phases:
      - name: set up
        nodes: [resolve-dir]
      - name: size it
        nodes: [classify-size, persist-size]
      - name: our review
        nodes: [draft-spec, quality-checklist]
      - name: finish
        nodes: [branch, finalize, handoff]
```

A phase name is a hook anchor, so renaming one is a real edit: `hooks.after.our review` works the moment the phase exists. Four things are refused, because each would build something other than what was asked for:

- a node in two phases, or in none
- two phases with the same name — a hook anchored there could not say which
- a phase naming a node that does not exist
- an order, flattened from the grouping, that puts a node before something it `reads:`

Whole rather than partial on purpose: the grouping is small, and half of one leaves the reader guessing where the rest of the nodes went.

### Several workflows in one project

A workflow is a whole named configuration:

```
.specify/companion/workflows/bugfix.yml     # a short loop
.specify/companion/workflows/client.yml     # with a sign-off gate after every step
```

`companion.yml` picks one:

```yaml
workflow: bugfix
```

The selected file **replaces** `companion.yml` rather than merging with it. Switching is meant to swap the pipeline whole — order, hooks, templates, routing — and a merge would produce a third configuration nobody wrote. The reserved name `shipped` selects nothing at all, which is the thing to compare against.

Nodes and fragments are shared: `.specify/companion/nodes/` and `.specify/companion/fragments/` belong to the project, not to a workflow, so a node written once is available to all of them (or to none — which workflow uses it is the workflow's business).

A `workflow:` naming a file that is not there is a build error listing the workflows that do exist, rather than a silent fall back to the defaults.

### Replacing a whole step

A recipe may name a node the **project** wrote, not only one that ships:

```yaml
commands:
  plan:
    nodes: [our-plan]
    phases:
      - name: our plan
        nodes: [our-plan]
```

with the instructions in `.specify/companion/nodes/plan/our-plan.md`. That is how a project hands a whole step to one document — someone else's plan, adapted — instead of rewriting each shipped node in place. A node named in a recipe that is neither shipped nor written is still refused, by name.

A step's own preamble, `_frame.md`, resolves through the same seam, so `.specify/companion/nodes/<command>/_frame.md` replaces it.

A workflow that only needs a different lead-in sets it in one line, which replaces what follows `## Outline`:

```yaml
commands:
  plan:
    opening: "Produce a short implementation plan in one file, `plan.md`."
```

The line belongs to the workflow, so switching workflows switches it. A project's own `_frame.md` wins over it when it rewrote those words, and the build says so.

### Replacing a node's instructions

A recipe decides *which* nodes run; a replacement decides *what one says*. Put a file at `.specify/companion/nodes/<command>/<node_id>.md` — same frontmatter, your own body — and it is read instead of the shipped node of that id:

```
.specify/companion/nodes/specify/draft-spec.md    # replaces nodes/specify/draft-spec.md
```

The resolution is one seam (`node_source` in `_command_parts.py`), so everything that reads a node picks it up: the built body, the phase grouping, `reads:` validation, the artifact manifest, and the graph the Workflow Builder draws. A build prints which nodes came from the project.

Three properties this deliberately keeps:

- **The shipped sources are never written to.** An upgrade replaces `nodes/` wholesale and cannot touch a project's copy — and cannot silently revert it either.
- **Parity never points at a project.** The overlay is off unless a build turns it on for one project root, so `build.py --check` compares the shipped bodies to the shipped nodes no matter what any project has replaced.
- **A replacement is still a node.** It keeps its id, its phase, its `reads:` and `writes:`, so hooks anchored to it still fire and the manifest still attributes its artifact to it.

To go back, delete the file — there is no state anywhere else recording that a node was replaced.

### Failure table

| Situation | Behavior |
|-----------|----------|
| No `companion.yml` | Shipped defaults, no warning |
| Malformed / unparseable | Shipped defaults **+ one warning** |
| Hook anchored to a node not in the active recipe | Warn + skip that anchor |
| `type: node` hook with a missing `ref` file | **Error** (real misconfiguration) |
| `reads:` a node the recipe dropped | **Load-time error** |

"Unparseable" means anything outside the reader's constrained subset — block maps, block sequences, inline flow, and quoted or bare scalars. Anchors and aliases, tab indentation, block scalars (`|`, `>`) and multiple documents are all read as malformed, each reported once with the line at fault, and so is any file the reader cannot read to the end. A rejected file contributes nothing: the shipped defaults are used rather than the part that happened to parse, because a half-applied config reads as configured while silently not being.

A hook never fails the host command: its own failure is reported and the pipeline continues unless that clearly makes the rest unsafe — the same "never fail the host command" stance as `mark-complete`.

> **Node hook ≠ lifecycle hook.** These `before`/`after` inserts are *node hooks* (this config). The engine-level **lifecycle hooks** in `extension.yml` (`before_plan` / `after_plan` → capture) are a different mechanism and are unaffected.
