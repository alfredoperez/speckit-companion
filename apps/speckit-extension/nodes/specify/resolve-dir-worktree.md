---
id: resolve-dir-worktree
name: Resolve the spec folder, in its own worktree
summary: Starts the spec in a new git worktree beside the project, on a branch named after the spec, so two specs never edit the same files.
kind: control
command: specify
reads: []
---
1. **Resolve the feature directory in a git worktree of its own.** `.specify/feature.json` is an **output** of this step, never an input: it points at the *previous* spec, so reusing it would clobber finished work.
   - If the request names a target path (or `SPECIFY_FEATURE_DIRECTORY` is set), use that folder and make no worktree: create it if it is missing, point `.specify/feature.json` at it by writing `{"feature_directory": "<feature_directory>"}`, and say `[companion] No worktree: the request names the folder.`
   - Otherwise derive a 2–4 word short-name from the description, in its own language and letters, and run:
     ```bash
     git fetch --all --prune
     python3 .specify/extensions/companion/scripts/mint-spec-dir.py --worktree --short-name "<short-name>"
     ```
     It numbers the spec across `specs/` and every local and remote branch, adds a worktree beside the project named `<project folder>-<spec folder>` on a new branch named after the spec folder, makes the folder inside it, points the worktree's `.specify/feature.json` at it, and prints the folder's absolute path. Never pick the number yourself; when the request names a spec number ("spec 671"; a ticket id such as "#931" is not one), add `--number 671`. When this folder is not a git repository, or is already a linked worktree, it says so on one line and makes the folder here instead, printing its path relative to the project: carry on as usual. If it stops because the worktree folder or the branch already exists, stop the step and pass its message on.

   **When it made a worktree, every later command of this run works there.** Change into the worktree (the folder above `specs/` in the printed path) now, and run each later command from it: prefix it with `cd <worktree> &&` if your shell does not keep the directory between commands. If `SPECIFY_INIT_DIR` is set, set it to the worktree too. The spec file is `<feature_directory>/spec.md`, with `<feature_directory>` the path relative to the worktree, `specs/<spec folder>`.

   Then stamp the **specify START** as the step-start instruction above directs, from the folder the spec now lives in: the directory exists now, so run it before any other work.

   Right after the stamp, store the request word for word: the user input this command received, exactly as given, never a summary. Pass it on stdin so quotes and line breaks survive:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --request - <<'COMPANION_REQUEST'
   <the user input, unchanged>
   COMPANION_REQUEST
   ```
   Leave out an `unattended: true` line: auto adds it, the person did not write it.

   **Pass on what the script printed about the worktree**: its path and the command that opens it (`code <path>`), in your final summary too, so the person knows where the spec lives and that the next steps run from there.
