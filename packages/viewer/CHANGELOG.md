# speckit-viewer

## 0.45.0

### Minor Changes

- f1d1e01: Sections with a count fold, id columns fit their widest id, and dates read as "Oct 9, 2026". A code note can name the word it explains (`` pin 3 `word`: note ``), a diff shows each file in its own tab with the code colours of that file, counts read "3 of 5", and a project tree marks deleted files. The tasks page names only the next task, and each check on the Overview is one line that opens.
- 6a3be33: The Overview names the workflow that ran and says when a search found no earlier spec. The spec context has an optional `workflow_name` and `no_earlier_spec`, and the viewer state an optional `workflowName` and `noEarlierSpec`. A record without them draws as before.

### Patch Changes

- cfd06bc: A spec where no story has an independent test no longer shows "No independent test written." under each one.

## 0.44.0

### Minor Changes

- 6e0e188: `reviewChoice` carries `text` and `verifyResult` carries `note`, for a host that takes the person's words on the page. `.sk-answer-slot` places a text box in a review or check row.
- fa83800: A build whose last task just closed reads "Checks running" until its step closes. `checksStillRunning` holds the rule, the viewer state has an optional `checksRunning`, and `CHECKS_RUNNING` has the words.
- ebef355: A rail item shows the "!" mark when its document differs from the text a person last reviewed. The spec context has an optional `reviews`, the navigation state an optional `reviewChanges`, and `markReviewed` is a new message.
- ca4ae2f: A check on the Overview says Failed, Passed or Ran, with a failure's output open, and the header counts the checks the same way. A home folder path in an older record reads `~`, tasks closed in one call say "recorded together", a decision shows `D1` only when its record carries that id, and an Overview that cannot be drawn no longer prints the raw error. `core/checkResults` holds the rules, and `heroStats().checks` is the header's words instead of a number.
- cdb4ca2: A checklist item is a real box with its line in the file, so a host can save a tick as `toggleCheckbox`.
- 0a93a8f: The Overview lists a run's open concerns after its checks, with solved ones folded, and the header's count leads there. A concern has an optional `step` and `resolved`, and `ConcernsSection` replaces `ConcernsCard`.
- 53b6151: Four review parts render from the new nodes' markdown: the Decisions needed card, the decision card with pictures and one pick, the unverified pill, and the verify checklist with Pass, Fail and Skip. A plan that already chose shows its approach as settled, with nothing to pick. `runDocRefinement` takes optional `ids` to send only those comments. Their choices come out as `reviewChoice`, `pickOption` and `verifyResult` actions.
- feeef92: The Overview shows the decisions of each spec this one extends or replaces (`earlierDecisions` on the view state), how the requirements check ran (`requirementsCheck`) and what the author is least sure about (`leastSure`).
- d90526c: A spec opens with what it changes, then the request in two lines with "Show the full request", then its stories by title. The counts line is gone. The Overview draws the request the same way. New `setSpecRequest` gives the Spec page a request its document does not hold.
- 8b4b95c: A failed step in `verify.md` shows a Fix failed steps button, sent to the host as `fixFailedSteps`.
- 6c6cfae: An id chip opens the document that defines the id, from any page and from the Overview, and an id nothing defines is plain text. A host says what each document defines with the new `defines` field on `SpecDocument`, filled by `definedIds(markdown)`; without it, an id goes to the document that usually holds its kind. A code span with a space or a wildcard prints in full instead of becoming a file button. Only an id that opens something has a box.
- 7b9eefa: `<speckit-viewer>` takes the specs linked to the open one as `links`, so any host can draw the whole Spec chain card and the earlier decisions. `linksOf` in `speckit-viewer/core/specLineage` builds them from the project's `.spec-context.json` records, with the same rule VS Code uses. Clicking a linked spec comes out as an `openSpecFolder` action.
- fc69609: The outline marks the entry you pressed and the last one at the page's end, lists entities, and tells phases with one title apart. A jump marks where it landed and moves the keyboard there. A new document opens at its top, the open tab stays in view, and nothing glides or pulses with reduced motion on. The badge pulses only while a run is live. `<speckit-viewer>` brings its own icons.
- b22565d: The `refineLine` message is gone. Nothing sent it, and no host did anything with it.
- fadbc87: A running step has one colour on every page, `--sk-info`: the badge, the rail, its percent and the tasks. Every fold wears the same chevron. Labels that say no state are neutral. The outline comes before the document in the tab order, and a cut tab strip fades at the end that holds more. A host that styled the percent finds that the step tab no longer sets `--impl-progress`.
- 88ed4a1: The Overview uses plain words and says each thing once: one heading a section, every working area, one active time, and long lists cut to a few and a count. It starts on the same left edge as the documents.
- f606b87: A change to a spec's own files never makes its checks read as out of date, wherever the project keeps its specs. `staleCounts` takes the spec's folder as its second argument.
- fadbc87: A passed constitution check is one line that opens on a press; a failed, justified or pending one is open, with that row first. A plan's summary reads in full up to seven sentences. "Call paths", "States" and "Screens" carry a count, file notes show at every width, and a cut code line shades the edge it runs past.
- dce8d24: Files touched lists the files each task recorded in `task_summaries`, so a record no longer needs `files_modified`. The pull request number is read from `prUrl` when `prNumber` is absent, and an address that is not `http` or `https` is dropped. `progress` is gone from the record types; nothing wrote it.
- 394f3bb: The rail of a bug or idea shows how each page came out: a report can give `results`, and `badgeTone` takes `failed`, `partial` and `closed`.
- 27db684: The bug and idea readers and pages are part of the package: `core/reports`, `core/bugs` and `core/ideas` hold the rules, `node/reports`, `node/bugs` and `node/ideas` read the folders and say what can be done next, and `view/reports` draws the story of a bug and the decision of an idea.
- 2fb4c91: A spec's record can name its `parent`: the spec folder whose roadmap it is a slice of.
- 6a9afb1: A change split into slices shows as one piece of work. `linksOf` reads each record's `parent` and returns a `roadmap`: the parent and its slices in build order. The Overview draws it as a Roadmap card with each slice's status, on the parent and on every slice. The card is also exported from `speckit-viewer/view` as `RoadmapSection`.
- fadbc87: `<speckit-viewer>` takes the text of tasks.md as `tasksMarkdown`, and then says whether each requirement is Covered, Planned or Untested. Pressing a state in a states card shows what it means. `setupStatesSelect` and `selectState` are in `speckit-viewer/view`.
- b707773: The core exports the Say more rules (`openParts`, `partLabel`, `wordsFor`) and the hand-check rules (`applyVerifyResult`, `recordHandChecks`, `failedStepsPrompt`), so every host sends the same words.
- 59ddc40: A footer action can say that its button takes the person's own words (`words`) and what it can build one of (`parts`). The `footerAction` message then carries `guidance` and `part`. The Implement step no longer reads as done while the status is still `implementing`, which is how a build of one part ends.
- 6d8cf16: Each main section of a spec, plan and research page opens with a real heading and its count. Edge cases and assumptions show an id only when the document has one.
- 33a6d68: Each Clarify, Analyze and Checklist run shows in the Run log with how long it took. `checklist` is a step name, and `SIDE_STEPS` and `isSideStep` name the three steps that never move a spec's status.
- fadbc87: A spec with one story no longer lists it twice. A `diff` block wraps with its signs in their own column. A checklist needs no second-level heading. Verify says "passed", "failed", "skipped" and "Not run", and offers every step once. A wrapped Note, Warning or Purpose reads as markdown on every line. `toBlocks` keeps a list inside a list: an item is `{ text, lists }`, and `listItems` draws them.
- c452f15: The Overview has a Spec chain card that draws every spec joined by extends and replaces links. Pass the joined specs as `specChain` on the viewer state. Without it, the card shows the links the spec's own record names. `extendsIsSpec`, `supersedesIsSpec`, `replacedBy` and `extendedBy` are gone from the viewer state, and so is the `SpecLink` type; `specChain` carries what they did.
- b0b5b6b: `<speckit-viewer>` takes `facts`: what converge found, which checks are out of date, which document changed since its review, and the question a plan stopped at. A Node host builds them with `factsOf` from the new `speckit-viewer/node`. The README lists the events the element and the Preact view send.
- 5bc9172: The Roadmap card on a split spec names the next slice to open. `isRoadmapParent` in `speckit-viewer/core/specLineage` tells such a spec from its record, and `nextSlice` in `speckit-viewer/core/specChain` picks the slice.
- 7a68c93: The Tasks page opens with up to three open tasks, or the next one when none is started, over one proportional bar. Every heading that holds tasks is a phase, and a phase counts every file its tasks name. "Hide done" shows only while it has something to hide and something to leave, and a finished list has "Open every phase".
- b055785: The story filter, Hide done, file names and id chips work in the element. A fold a reader opened stays open when the document changes. A pressed file name sends `openFile`.
- be2be19: A plan that stopped at a question says so. Pass the question as `planQuestion` on the viewer state (`planQuestionOf` from `speckit-viewer/core/planQuestion` reads it from the plan's text). The header then reads "Waiting for you" and the plan's step stops spinning. The question's row has a button for each answer and sends the new `answerPlan` action; without an `answer`, the host asks for the person's own words.
- 0e765a7: The navigation state has an optional `workflowRun`: the review or the failure a spec's workflow run waits at. `workflowRunAction` is a new message that answers it, resumes it or leaves it.
- 1cdc709: A `workflowRun` can carry `stamp`, when the run stopped there. The `workflowRunAction` message can send it back, so a host can tell an answer meant for an earlier stop at the same step.

### Patch Changes

- 93c2707: An archived spec no longer offers "Run refinement" on its comments. The footer's words show whole or not at all, and a disabled footer button shows its tooltip.
- ef304cb: A constitution row no longer starts with the period after its verdict, and `requirements_check` can say how many findings it had.
- d486681: A report's lead sentence is drawn in the primary ink.
- ae74d4c: A code card prints its file path as written, not in capitals.
- 53b6151: The plan's Project Structure shows as a compact tree with file icons and A/M badges, and reads `+` and `~` file marks.
- 3889716: Styles for evidence rows: a check or a finding with its result, its note and a folded command.
- 96de8d7: The ledger parts gain a neutral status dot and `levelBars`, which draws a size as bars beside its word.
- 27db684: A spec made from an idea carries its path on its link, so a host that renders the page to text can open it.
- afa52cb: Small text on tinted rows, in the comment box and under a running step is easier to read, and code in recorded text on the Overview is drawn as code.
- 373116a: A list inside a list keeps its level, its numbers and its parent item.
- 2a66759: `openFolds(row)` opens every fold around a row and keeps them open after a live update, until the reader closes one.
- 63453dd: Styles for options to weigh: a strip that compares them, then a card for each.
- c89dc22: A page whose `body` is marked read-only keeps the saved review choices and takes no new one. The navigation state has an optional `otherWorktree`, the branch of the worktree a read-only spec belongs to.
- 483e434: A long path or an unbroken line on the Overview wraps instead of running past a narrow pane.
- cb01bfd: A plan's file counts follow every way a file or its folder is marked new or changed. Call names and paths show in full, card labels keep their case, and green no longer marks a sketch or a proposed state.
- 674565a: An option nobody picked draws an empty circle in dark themes, "Compare options" stays away from a question about a project rule, and an Overview with only the run strip ends on one line.
- ca69b9f: An open question has its Answer button on its own line, and shows the answer once it is sent. `SpecViewerState` can hold the answers sent.
- c04f3ca: Styles for a row of values: what ran, what came back and what was expected. A report's follow-ups gain no ids of their own.
- bb8d855: The README says how to import the Preact view, where the bug and idea readers are, and lists the `fixFailedSteps` and `reportAction` events.
- cd61f25: A requirement, criterion, story, edge case, entity or assumption carries the line it has in the file, so a comment, edit or removal reaches that line.
- 9958bd1: Given, When and Then labels are readable in the VS Code light theme, and a file reference in a task row shows one icon.
- fadbc87: The comment button of a phase or wave stands beside its fold instead of inside it, so a closed phase opens before it takes a comment. The heads of a field table are real column headers, links in sentences are underlined, and id and file chips stand at least 24 pixels apart.
- 3494e73: A requirement says Covered only when every task that names it is done. Rows with no status use the full width, no label covers the text beside it, and a fold never hides a single scenario.
- 7f43bf1: The Spec page no longer marks requirements "Untested" or stories "Built by no tasks yet" when the tasks file names none of them.
- 5ba7061: The Spec tab shows its running time while the spec is being written, as the Plan and Tasks tabs do.
- ca69b9f: Styles for a diff that wraps with its signs in their own column.
- eee45a8: Every page shows what its file says: a story's own priority, all tasks and hand checks in the totals, wait lines between tasks, the whole request, unknown header lines, and no guessed "Covered by a scenario".
- 0bde57d: Task titles show for a `tasks.md` saved with Windows line endings.

## 0.3.0

### Minor Changes

- 363ebbb: The Overview opens the specs a spec extends or replaces, and lists the newer specs that replace or extend it under Replaced by and Extended by, through a new `openSpecFolder` action.

### Patch Changes

- b05428b: A completed spec shows the comment button on hover again. Only an archived spec or a read-only page hides it.
- e69f5fb: The execution order strip on a tasks page keeps each phase name on one line and shows every numbered phase as its own step, instead of squeezing names into a narrow column and repeating the first phase.
- cdad210: Reading a spec's risk and size verdict uses single type casts; no behaviour change.

## 0.2.0

### Minor Changes

- 14a7aa1: The Overview shows how many times a spec was amended and what the last change was.
- 2b3c348: The spec header shows how many open questions a spec still carries, and pressing it asks for Clarify.
- b57a283: Export `stalenessFrom`, `isStalenessRelevant` and `constitutionNeedsSetup` from the core, so every host decides stale documents and a template constitution by one rule.

### Patch Changes

- c967369: A tasks phase that lists two or more files shows one "N files" chip with the paths in its tooltip, instead of leaking markup as text.

## 0.1.0

### Minor Changes

- 946decf: First public release: the contract, the core, the styles with four themes, the Preact view and the `<speckit-viewer>` element.
