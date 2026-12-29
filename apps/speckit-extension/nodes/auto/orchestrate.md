---
id: orchestrate
name: Run every step in order
summary: Runs every step in order without stopping for approval, and stops only at a question nobody answered.
kind: control
command: auto
reads: []
---

## Run the pipeline — every step, no pauses

Run the full Companion pipeline by **invoking each per-step command for real**, in order, without pausing for approval between them. You are the **conductor, not the author**: each step's behavior is defined by its own command body — do **not** write the spec, plan, design docs, task list, or code yourself from scratch. Invoke the command and let *it* do the step the way it's defined.

**This is the rule that makes auto faithful.** A standalone `speckit.companion.tasks` run produces a size-classified spec, a slim plan with its design artifacts (`research.md`, `data-model.md`, `contracts/`), and a wave-structured task list — because those behaviors live *inside* each command. If you improvise the artifacts here instead of invoking the commands, auto silently drops all of that (no sizing, no design docs, a flat task list) and stops matching the manual flow. So: **invoke, don't reproduce.**

1. **Tell every step the run is unattended.** This run has no human watching it. Give specify the request exactly as you received it, then `unattended: true` on a line of its own, so project checkpoint hooks record-and-continue instead of asking (see the unattended convention below). Carry `unattended: true` forward to every step you dispatch.

2. **Invoke each command in order — actually run it, don't re-enact it.** Use your command/skill invocation tool (the same `speckit.companion.*` command a person would type) for each step, waiting for its full work to finish before starting the next. Each command does its *own* size-classification, artifact generation, and capture — your job is only to call them in sequence and not stop:
   - `speckit.companion.specify <the request>` — runs the real specify command: makes the spec folder the way this project starts a spec, classifies size, writes the full spec, persists the size.
   - **Stay on the folder specify made, for the rest of the run.** The folder specify printed is `<feature_directory>`, never the one in the first checkout's `.specify/feature.json`; name it in every later dispatch. When specify made a worktree, the run lives there: `cd` into the worktree before every later command and dispatch, and name the folder by its absolute path. Never go back to the first checkout. Then mark the record:
     ```bash
     python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --set unattended=true
     ```
   - **Read the verdict before the next dispatch.** When specify returns, repeat its `[companion] Size:` line to the person, when it printed one. Then ask which steps are left, and dispatch exactly the ones it prints, in that order:
     ```bash
     python3 .specify/extensions/companion/scripts/workflow-state.py route --feature-dir <feature_directory>
     ```
     It follows this project's own routing for the size, and leaves out what specify already folded into lean files, because a re-run would overwrite them. Without `python3`, run plan and tasks unless `history` holds their complete entries.
   - `speckit.companion.plan <feature_directory>` — runs the real plan command: the slim plan **plus** `research.md`, `data-model.md`, and `contracts/` (right-sized by the recorded size).
   - `speckit.companion.tasks <feature_directory>` — runs the real tasks command: the wave-structured, dependency-ordered task list.
   - `speckit.companion.implement <feature_directory>` — runs the real implement command: executes the tasks and journals each finish.
   - **Read the status before converge.** When implement returns and `status` in `<feature_directory>/.spec-context.json` is `completed`, its requirements check found nothing: skip converge, the run is done. Skip it too when implement's close printed that the spec waits for a person's check, and name those steps in the summary.
   - `speckit.converge <feature_directory>` — the stock converge command, in every other case: it checks the build against the spec and either completes the spec or appends the unbuilt work as new tasks. Before each converge, run `python3 .specify/extensions/companion/scripts/write-context.py --hook start --step converge` yourself, so the pass is on record even when the host skips the before hook; it never opens a second pass. Then read `.specify/extensions/companion/commands/reference/converge-findings.md` and follow it.
   If your host has no way to invoke another command mid-session, fall back to following each command's body faithfully (read it and do exactly what it specifies — same artifacts, same sizing, same structure); never substitute a quicker improvised version.

3. **Do not pause at review gates.** Where the manual flow would stop and wait for a person at a `gate` (review-spec, review-plan, …), auto instead **records the checkpoint and continues**. Background hooks still fire and review/PR hooks still run — only the human pause is skipped. This is the one behavioral difference from a manual run. A question plan leaves on the `Decide:` line of `plan.md` is not a gate: end the whole run there, with the question and its options in the summary.

4. **End when the spec is completed.** After converge, read `<feature_directory>/.spec-context.json`. If `status` is `completed`, the run is done. If specify printed a `[companion] Skipped` line, end the run's last message with that line, word for word: it is how the person learns to ask for the full path. If converge appended tasks and the status is still `implemented`, build them yourself once, following the implement instructions already in this session (do not invoke the implement command again, which reloads them), close each wave as implement does, then converge once more, checking only the tasks it appended. That is the one correction round: if the second converge still leaves open tasks, record one concern naming them and end at `implemented`. Never start a third pass. Do not dispatch `speckit.companion.mark-complete`. Only the script writes `completed`, at implement's close or after converge; never introduce a second writer.

5. **Degrade gracefully on a one-shot environment.** Auto needs an agent that keeps acting after each step finishes. If your environment runs one command and then stops (a plain / one-shot terminal), you cannot chain the steps yourself: run the first step, record its progress, and stop. The run stays valid and resumable — the remaining steps are triggered the normal one-step-at-a-time way (by the developer or the companion panel). No error; auto simply behaves like the manual flow there.
