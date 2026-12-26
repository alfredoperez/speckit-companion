---
id: resolve-dir-git
name: Resolve the spec folder, on a branch
summary: Creates the spec's folder and a git branch named after it, numbered past every branch's specs.
kind: control
command: specify
reads: []
---
1. **Resolve the feature directory and put it on a branch of its own.** `.specify/feature.json` is an **output** of this step, never an input: it points at the *previous* spec, so reusing it would clobber finished work.

   If the request names a target path (or `SPECIFY_FEATURE_DIRECTORY` is set), use that folder: create it if it is missing, point `.specify/feature.json` at it by writing `{"feature_directory": "<feature_directory>"}`, and go straight to its branch below.

   Otherwise number the feature against everything that already claims a number, not only what is on disk. A teammate's branch may hold `014` with no `specs/014-…` here yet:
   ```bash
   git fetch --all --prune
   ```
   Then derive a 2–4 word short-name from the description, in its own language and letters, and run `python3 .specify/extensions/companion/scripts/mint-spec-dir.py --branches --short-name "<short-name>"`. It takes the next number across `specs/` and every local and remote branch, or a timestamp when this project's `feature_numbering` says so, creates the folder under a lock so a run started at the same time gets the next one, points `.specify/feature.json` at it and prints its path. Never pick the number yourself; when the request names a spec number ("spec 671"; a ticket id such as "#931" is not one), add `--number 671` and the script uses it, refusing a number another folder already holds. The spec file is `<feature_directory>/spec.md`.

   Create and check out the branch named after the folder:
   ```bash
   git checkout -b <the last segment of the spec folder, for example 651-x>
   ```
   **Never write into a directory that already contains a feature spec (`spec.md`, or an older `*.spec.md`)**: that's a prior spec, not this one. The exception is a folder the request names whose specify step is still open, or whose `.spec-context.json` has `parent` and status `draft` (a slice of a roadmap, waiting to be written): go on with that spec.

   Then stamp the **specify START** as the step-start instruction above directs: the directory exists now, so run it before any other work.

   Right after the stamp, store the request word for word: the user input this command received, exactly as given, never a summary. Pass it on stdin so quotes and line breaks survive:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --request - <<'COMPANION_REQUEST'
   <the user input, unchanged>
   COMPANION_REQUEST
   ```
   Leave out an `unattended: true` line: auto adds it, the person did not write it.

   If the branch already exists, check it out rather than creating a second one, and say so. If the working tree has uncommitted changes that would be carried onto a new branch, stop and say what they are.
