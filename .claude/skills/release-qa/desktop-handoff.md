You are Claude Desktop with computer use on the real Mac. You only click, scroll and look. Do not run commands, install anything, type into VS Code, or write files: everything that needs a shell is already done, a script has already checked the viewer, the navigation, the Workflow Builder and the themes, and a recorder on the Mac saves screenshots of the QA windows on its own. Two short parts are left, about fifteen minutes of clicking: do them in one sitting, since access lapses after thirty idle minutes. Reply with results in the format at the bottom and stop.

## Already set up

Your user's normal VS Code has SpecKit Companion {{VERSION}} installed. This run's VS Code window is **{{SANDBOX}}** (find it with the Window menu, and ignore every other window): a todo app where `{{TIMED}}` has finished specify and waits for Plan.

Claude Code already trusts the folder, so the terminals it opens will not ask anything. **You cannot click VS Code's Trust button:** your safety rules refuse it. If the window shows Restricted Mode, ask the user to click Trust, then carry on. Grant access to **Visual Studio Code** (click tier) and, for part B only, **GitHub Copilot**. Confirm the front window's title before each click. If a click is refused because the grant lapsed, request access again.

## Checks

Write PASS, FAIL or BLOCKED and one line of what you saw for each. For a FAIL, give the exact clicks.

**A. One spec through VS Code's buttons.** {{SANDBOX}} window.
1. Click `{{TIMED}}`'s spec in the sidebar. The footer's forward button reads Next: Plan.
2. Click it. A terminal runs; do not click while it runs. Wait until Plan shows done and plan.md is open.
3. Click Next: Tasks, wait; click Next: Implement, wait (a few minutes). The spec ends Completed, under the Completed group. Look at the Overview's step times: each looks like seconds or minutes of work, not the time the spec sat idle.
4. If a terminal stops on a question you cannot click, do not wait on it and do not ask your user to type. Write `A<n> QUESTION:` with the step and the exact question, and go on to part B. Claude Code answers it from the Mac, and you are asked to finish part A afterwards.
Note the Mac clock time at each click and each settle.

**B. GitHub Copilot app.** Only if the app is up to date and signed in; otherwise BLOCKED with the reason.
1. Open the project `{{SANDBOX_PATH}}`, new session, send exactly `Open the SpecKit Companion canvas`. The board opens and the agent says it is waiting. Copy its reply.
2. On the board, New spec, pick Spec Kit, type `Add a Clear completed button.`, click Specify. The chat gets a message starting `/speckit-specify` (`/speckit.specify` in a project with no skill folders), ending with one sentence that names a run-instructions file under `.speckit-companion/prompts/`.

## Reply

One line per step, `A1 PASS: …`, `B1 FAIL: … clicks: …`, `A2 QUESTION: …`, and so on, then the clock times from A. Nothing else.
