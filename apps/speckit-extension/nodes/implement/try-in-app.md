---
id: try-in-app
name: Try it in the running app
summary: Opens your app, tries up to five requirements a person can see and saves a screenshot of each.
kind: gate
command: implement
reads: [implement-exec]
---
**Have the requirements tried in the running app by workers that know nothing about how you built this.** A button that does nothing passes every test nobody wrote for it. A try of your own does not count, not even one you made in a browser while building.

**Skip this with one line** when `.spec-context.json` says `size: simple`, when no requirement shows on a screen, or when `.specify/companion.yml` has no `app` with a `start` and a `url`: `[companion] Skipped trying the app: <a simple change | nothing to see on a screen | no app.start and app.url in .specify/companion.yml>`. A skip holds nothing open.

1. **Choose.** Take the requirements in `spec.md` a person can see or do on a screen, the ones the request turns on first, **five at most**. The rest are not checked: list each by name with the reason, `no screen` or `past the five`.

2. **Find a browser before you start anything**: a browser tool this assistant already has, else the project's own Playwright. Install nothing. **Neither one, or no app below: every chosen requirement is `not checked` with that reason, go to 6.**

3. **Start the app with the project's own two values, spelled out and quoted for the shell, and no others.** A command you found or fixed yourself is not the one the person agreed to run:
   ```bash
   python3 .specify/extensions/companion/scripts/run-app.py start --run '<app.start>' --url '<app.url>'
   ```
   - `Started`: keep the `stop` call it prints.
   - `Already running`: never stop it. Find the folder that server was started in. Another folder, or you cannot tell: it may be other code, so it is no app.
   - `Did not start`: no app. Only when the code you changed broke the start, fix that code and start once more.

4. **Make `<feature_directory>/screenshots/`, delete the `<FR-id>.png` an earlier try left there, then give each chosen requirement to its own fresh worker**: five requirements, five workers, in the foreground, all in one message. When they would share one browser window, one after another. Send this and nothing else: no diff, no plan, no task list, no word on how it was built.

   > Try this requirement in the running app, as a person would: `<the requirement, word for word>`
   > The app: `<app.url>`. Save one screenshot, taken at the moment that shows your answer, to `<feature_directory>/screenshots/<FR-id>.png`.
   > Use only the screen. Read no project files, change none, start no server and install nothing. Use your browser tool, or run `node --input-type=module` from `<the project folder>`, which has Playwright, with an inline script: a 10 second limit on every action, and close the browser at the end.
   > Answer in one line. `works`: what you did and what you saw. `does not work`: the same, as soon as the thing a person would do first fails; look for no way around it. `not checked`: why you could not try it. Never guess. Stop after three failed tries at reaching the screen.

   Only on a host without subagents: try each one yourself from those things only, and add `(no fresh worker)` to its result. A worker that fails, or a `works` with no screenshot on disk, is `not checked`.

5. **`does not work` is fixed in the code, never argued away.** Fix it, run the project's tests, stop the app and start it again so it runs the new code, delete the old screenshot, then send the same brief to a new worker. After two fixes that did not help, it stays `does not work`.

6. **Stop what you started**, whatever happened above, before anything else: run the `stop` call the **latest** start printed. Each start prints its own.

7. **Record it.** Only a `works` from 4 or 5 goes in `verified`; the ones you never chose go in one concern:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --batch - <<'JSON'
   {
     "verified": [{"what": "<FR-id> in the running app", "result": "works: <what was seen>, screenshots/<FR-id>.png"}],
     "concerns": [{"note": "Not checked in the app: <FR-id> (no screen), <FR-id> (past the five)", "step": "implement"}]
   }
   JSON
   ```
   Each chosen requirement that is `not checked` or still `does not work` becomes an open step in `<feature_directory>/verify.md`, for a person. The open step is what keeps the spec at `implemented`, so never tick it and never run `speckit.companion.mark-complete`. Keep the steps already there, and replace the ones an earlier try added:

   ```markdown
   # Verify by hand: [FEATURE NAME]

   - [ ] **Do:** <what to do in the app> (<FR-id>, not checked: <reason>)
         **See:** <what should happen>
   ```

Then show one line per requirement in your summary: its id, `works`, `does not work` or `not checked`, and the screenshot or the reason. Go on with the rest of the run.
