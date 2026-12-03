---
id: implement-exec-usb
name: Execute the tasks
kind: author
command: implement
writes: tasks.md
reads: [write-tasks]
---
1. Read `.specify/feature.json` for the feature directory. Load `<feature_directory>/tasks.md`, `plan.md` and the feature spec. The step's start is already stamped, above.

2. **Build `tasks.md` phase by phase, in order, yourself, in this session.** This overrides the outline and the timing rules above where they dispatch workers or close each wave. Dispatch no worker and run no `dispatch-briefs.py`. Tasks inside one wave are independent; a `⟶ Wait` line means what follows needs what is above it. Halt on a failed task and say why.

3. **Record nothing as you go.** Do not tick a box, and do not call `write-context.py` for a task or a wave. One call at the end of this step records all of it (step 7).

3a. **Acceptance tests go in the files the plan's Tests it extends names**, using those files' own setup, render helpers and naming. Create no helper file of a kind the repo does not already have. Only when the plan names no test file for the area, use four layers, so specs speak only the user's language and one small file per feature knows how to work the app:
   - Put the three files beside the project's existing tests, in its language and its test runner, named `<feature>.spec`, `<feature>.dsl` and `<feature>.driver`.
   - **Spec** (`<feature>.spec`): one test per check, named by its `Should` cell, three to six lines, calling only the feature's domain helper. No render call, no store, no query client, no mocked request, no CSS class, no test id in a spec.
   - **Domain helper** (`<feature>.dsl`): methods named for what a person does or sees (`favoriteWhileOffline('a')`, `waitingCount()`), each taking an object with defaults so a spec states only what it cares about. It calls the driver and nothing else.
   - **Driver** (`<feature>.driver`): the only file that knows how the app is reached: it renders the real app or page, clicks, types, fails the network, rebuilds the app from storage for a reload, and reads what is on screen in the place a person looks. It waits by polling with a timeout, never a fixed sleep, and each method either succeeds or throws with a message in the user's words.
   - Grow them one check at a time: one spec, the one helper method it needs, the one driver method behind it, green, then the next. Unit tests beside the code only for a rule with several branches the checks reach once.

3b. **Acceptance tests first, one per check.** For each `AC-###`, write the test named by its `Should` cell, driving the app the way the check's When says, and asserting its Then **where the check says a person sees it** (inside the header, on that row), not anywhere on the page. Run it and see it fail before you write the code. Write no other test unless the task list names it. Wait on the screen with the test library's waiting helpers, never a fixed sleep. A check you cannot make pass in this step is marked as an expected failure (`it.failing`), never skipped, and named in the summary.

4. **Run the project's own checks before you call this done**: the suite and the type-check or build the project really uses, read from its `package.json` scripts or the repo's own instructions. A test you wrote that fails is yours to fix now. So is an old test your change made wrong. If you cannot run them, say so in the summary.

5. **Read your own diff and delete what it does not need**: a helper with one caller, a branch no input reaches, a wrapper that only forwards.

**Output**: working changes per `tasks.md`.
