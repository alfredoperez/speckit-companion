# Finish the post-0.44 UI review

**Source**: #1339

## What changes

You read code in a diff with the same colours as every other code block, and your typed text, removed hooks and sent commands are safe in the places the first review pass missed. You meet it in the spec viewer, the Workflow Builder, Project setup, the New spec form and the Copilot spec board, which use one set of words, dates and counts.

## User Scenarios & Testing

### User Story 1 - Read a code change in colour (Priority: P1)

A person reads a plan or a bug fix that shows a diff (the lines a change adds and removes). The code in it is coloured like the other code on the page.

**Why this priority**: it is the one part of the review that was put off as a whole.

**Independent Test**: open a document with a diff of a TypeScript file and look for coloured keywords on added, removed and unchanged lines.

**Acceptance Scenarios**:

1. **Given** a diff that names a `.ts` file, **When** the page opens, **Then** keywords, strings and comments wear the viewer's code colours.
2. **Given** a diff whose lines hold HTML, **When** the page opens, **Then** the HTML shows as text and nothing in it runs.
3. **Given** a diff of two files, **When** the page opens, **Then** each file's name is a tab above its own lines.
4. **Given** a light or a dark theme, **When** a comment sits on an added line, **Then** it is still readable.

---

### User Story 2 - Lose nothing in the Workflow Builder (Priority: P1)

A person edits a workflow, removes a hook, or types in a dialog. A slip can be undone, and the builder says truthfully what is saved, where, and what still needs Build.

**Why this priority**: lost work and false messages cost the most.

**Independent Test**: on a project without Companion, remove your own hook and press Undo; type in New workflow and open another project.

**Acceptance Scenarios**:

1. **Given** a project without Companion with a hook of yours, **When** you remove it, **Then** Undo is offered and brings it back.
2. **Given** text typed in New workflow, Document sections, Add from a URL or Run, **When** another project opens in the builder, **Then** you are asked before the text goes.
3. **Given** a change that Build has not written yet, **When** the message shows, **Then** it says the change runs after Build.
4. **Given** a narrow window, **When** the project runs plain Spec Kit, **Then** Project setup can still be opened.

---

### User Story 3 - Send a command once from the Copilot board (Priority: P1)

A person presses the main button on the board. It cannot send the same step twice, and every part stays in place and readable.

**Why this priority**: a second converge costs a whole assistant run.

**Independent Test**: press Run converge twice in a row and count the commands sent.

**Acceptance Scenarios**:

1. **Given** Run converge was pressed, **When** it is pressed again before Copilot has started, **Then** no second command goes.
2. **Given** the New spec form is open and a workflow was picked, **When** Escape is pressed, **Then** the form closes with its text kept.
3. **Given** a plan with a code drawing, **When** it opens on the board, **Then** each note's arrow points at its word.

---

### User Story 4 - One word, date and count everywhere (Priority: P2)

A status, a date and a count read the same on the page, in the sidebar, in the forms and on the board.

**Why this priority**: it is about trust more than lost work.

**Independent Test**: open one spec in the sidebar, the viewer and the board and compare its status, dates and counts.

**Acceptance Scenarios**:

1. **Given** a spec whose tasks are written, **When** you hover it in the sidebar, **Then** it says "Tasks Created" as the page does.
2. **Given** a phase with 3 of 8 tasks done, **When** the Tasks page shows, **Then** it reads "3 of 8".

---

### User Story 5 - Understand each Project setup row (Priority: P3)

A person looks over what a project has installed. Each row says what it does and how to go back.

**Why this priority**: the layout is done; these are the last gaps.

**Independent Test**: open Project setup with one bundle, one preset and ignored specs.

**Acceptance Scenarios**:

1. **Given** an installed bundle, **When** its row shows, **Then** its description is under the name.
2. **Given** git ignores a spec folder, **When** Keeping specs shows, **Then** it says how to undo that.

## Edge Cases

- A diff with no file name, or a file type the highlighter does not know: plain text, as today.
- A changed line that itself starts with `--` or `++`: kept as a line, never read as a file name.
- A deleted or new file (`/dev/null` on one side): the tab shows the real name.
- A comment that spans lines, where only one side of the change opens it.
- A removed hook whose file changed since: Undo refuses rather than overwriting.
- Converge is pressed and Copilot never starts it: the button comes back.

## Requirements

### Functional Requirements

- **FR-001**: Code inside a diff MUST wear the viewer's own code colours, chosen by each file's extension.
- **FR-002**: Text from the repository MUST reach a diff as text, never as markup, before and after colouring.
- **FR-003**: Every code colour on an added or removed line MUST reach 4.5:1 against its background in the light and dark themes.
- **FR-004**: A diff of several files MUST show each file's name as a tab above its lines, without its `---` and `+++` lines.
- **FR-005**: The install banner's button on the New spec page MUST be the product green.
- **FR-006**: The id column of task rows and Overview requirements MUST be as wide as its ids need and no wider.
- **FR-007**: Counts on phases, waves, story cards and checklist groups MUST read "n of m".
- **FR-008**: Dates in the changed-since-review banner, the run log hover and the board MUST read like "Oct 9, 2026".
- **FR-009**: The sidebar tooltip MUST use the viewer's status words.
- **FR-010**: Both New spec forms MUST use the same workflow names and placeholder.
- **FR-011**: Removing your own hook on a project without Companion MUST offer Undo.
- **FR-012**: Text typed in New workflow, Document sections, Add from a URL and Run MUST NOT be lost on a project switch without a question.
- **FR-013**: The builder's messages MUST name the file really written and say that a change runs after Build when Build has not run.
- **FR-014**: A project with nothing built MUST say what to press first, and unbuilt changes MUST be announced in one place at a time.
- **FR-015**: In the builder, purple MUST mark only what is yours.
- **FR-016**: Each disabled Add, Save and Save routing button MUST show its reason.
- **FR-017**: The status line's actions MUST sit beside its message, and the add button of a step MUST NOT fill the lane.
- **FR-018**: The node popover and the side panel MUST show a node's facts in the same order with the same labels.
- **FR-019**: The builder MUST NOT show the words "Shipped", "stock" or "pipeline" to a person, and dialog labels MUST be in sentence case.
- **FR-020**: In a narrow window Project setup MUST stay reachable, the main run MUST keep its height and the document window MUST stack its columns.
- **FR-021**: The board MUST NOT send converge twice for one pass.
- **FR-022**: The board's unfinished progress segments MUST reach 3:1 against their background.
- **FR-023**: The board's fitted id columns and code-drawing notes MUST keep their place under its content policy.
- **FR-024**: The board MUST say "1 spec", wrap long plan answers, close New spec on Escape after a workflow is picked, and show "Done" in one green.
- **FR-025**: Keeping specs MUST say how to undo Ignore whenever git ignores a spec folder.
- **FR-026**: An installed bundle's row MUST show its description, a preset's priority MUST say that lower wins, and a row with nothing to open MUST have no arrow.
- **FR-027**: The Project setup tabs MUST be announced by what they are, for all six tabs.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Every line of issue #1339 is done, or has a written reason why it is left.
- **SC-002**: Every code colour on a diff line measures at least 4.5:1 in both themes.
- **SC-003**: Two presses of Run converge send one command.
- **SC-004**: No dialog with typed text in the builder can lose it on a project switch without a question.
- **SC-005**: The full test suite passes.

## Non-goals

- The mascot, the builder walkthrough pictures and the site videos.
- Folding every section heading with a count: the issue names the headings, and those fold.
- The "Auto" button on the New spec form, until the owner decides.
- A version bump or a release.

## Rules for this change

- No new dependency.
- A host other than VS Code gets no colour it did not choose: colours come from the theme files.
- The builder's undo never overwrites a file that changed since.

## Verification plan

- Unit tests for each requirement with logic in it.
- Contrast measured from the theme's own values.
- Storybook pictures of each changed part, light, dark and narrow.
- The full suite once before the push.

## Assumptions

- "Where there is room" excludes the board's small cards, tabs and the step rail, which keep the short count.
- Relative ages ("3d ago") stay where they are; their hover shows the full date.
- Command titles in the VS Code command palette keep "pipeline"; the issue is about the builder, the board and the viewer.

## Exact values to keep

- `1 hook would do nothing. Press Review to fix it.`
- `Oct 9, 2026`
- `Create spec`
