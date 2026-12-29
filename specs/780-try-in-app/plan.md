# Implementation Plan: Try the requirements in the running app

## Summary

A new optional implement node, `try-in-app`, tries the requirements a person can see in the running app, one worker each. One small standard-library script, `run-app.py`, starts and stops the app, so a later step can call the same two commands. The project names its app once, under `app:` in `.specify/companion.yml`. What could not be checked becomes an open step in `verify.md`, which already holds a spec at `implemented`, so the run record's writer does not change.

## Project Structure

```text
apps/speckit-extension/
  nodes/implement/try-in-app.md            # new: the optional node
  nodes/implement/verify-manually.md       # changed: keeps the steps already in verify.md
  nodes/implement/_order.yml               # changed: listed under optional
  scripts/run-app.py                       # new: start and stop the project's app
  scripts/package-manifest.py              # changed: ships the script
  tests/test_run_app.py                    # new: the script
  tests/test_try_in_app.py                 # new: the node and the hold
  tests/test_requirements_check.py         # changed: one more add-on under implement
  tests/test_presets.py                    # changed: the node can be added and builds
  docs/node-model.md                       # changed: one row, and the app keys
  CHANGELOG.md                             # changed: one Unreleased line
.vscodeignore                              # changed: the script ships in the .vsix
apps/website/src/content/docs/docs/
  steps/index.mdx                          # changed: how the step works, and its table row
  customize/workflow-builder.mdx           # changed: the two keys in the key table
```

**Structure Decision**: the process handling is a script because prose cannot promise a time limit or a clean stop. Everything that needs judgment stays in the node.

## Call paths

```calls the app is started, tried and stopped
  implement command @ apps/speckit-extension/nodes/implement/_order.yml:4
+   try-in-app **new** @ apps/speckit-extension/nodes/implement/try-in-app.md
+     start() **new** @ apps/speckit-extension/scripts/run-app.py
+       guard() **new** @ apps/speckit-extension/scripts/run-app.py
+     stop() **new** @ apps/speckit-extension/scripts/run-app.py
    _complete_after_clean_check() @ apps/speckit-extension/scripts/write-context.py:770
      open_hand_checks() @ apps/speckit-extension/scripts/write-context.py:720
```
note: the last two are unchanged; an open step in `verify.md` is all they need.

## States

```states one tried requirement
Chosen: Visible on a screen, one of five at most. (start) (proposed)
Works: Seen working, with a screenshot. (final) (proposed)
Broken: Does not work on the screen. (proposed)
Open: Not checked or still broken, waits for a person. (final) (proposed)
Chosen -> Works: works (proposed)
Chosen -> Broken: does not work (proposed)
Broken -> Chosen: fixed, try again (proposed)
Chosen -> Open: not checked (proposed)
Broken -> Open: two fixes failed (proposed)
grid:
Chosen | Works
Broken | Open
```

## Constitution Check

The project has no constitution. The repo's own rules in `CLAUDE.md` hold: the new script is on both packing lists, the node is prose, no version is bumped and no dependency is added.
