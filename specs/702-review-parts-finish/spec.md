# Feature Specification: Finish the review parts and the first viewer fixes

**Source**: #1102

## User Scenarios & Testing

### User Story 1 - The review parts read the way a reviewer expects (Priority: P1)

A reviewer opens a spec or a plan written with the review nodes on. The page opens with one title and one status, then a "Decisions needed" card before the user stories. The card's tag says Spec or Plan. Keep and Overrule sit on the assumption, not on a rule. A plan that already chose its approach shows that approach and a "Considered and dropped" list, with nothing to pick. A plan with a real choice still offers one radio per option. Each option's diagram shows as a picture with readable labels.

**Why this priority**: These are the parts reviewers meet first, and today they contradict each other (Draft beside Completed, a card below the stories, source text where a diagram should be).

**Independent Test**: Open the saved-filters fixture's spec and plan in VS Code, and the review stories in Storybook, and read the card names, positions, buttons and pictures.

**Acceptance Scenarios**:

1. **Given** a spec whose first section is "Decisions needed" (or the older "Review this first"), **When** it opens, **Then** the review card renders above the user stories, titled "Decisions needed", tagged "Spec".
2. **Given** a plan with the review card, **When** it opens, **Then** the card is tagged "Plan" and its "Must not break" row has no Keep or Overrule.
3. **Given** a plan with one "One way" line and "Not …" lines, **When** it opens, **Then** it shows the chosen approach and a "Considered and dropped" list, and no pick control.
4. **Given** a plan with lettered options that each carry a diagram, **When** it opens in VS Code, **Then** every option card shows its diagram drawn as a picture, with labels a person can read, and opening one shows it full width.
5. **Given** a completed spec opened with the page header, **When** it renders, **Then** the title and the status appear once, and no Draft chip shows.

### User Story 2 - A hand check can be skipped, honestly (Priority: P1)

A reviewer working through Verify by hand cannot run one step. They press Skip, say why, and the step reads as skipped with the reason. It never counts as passed, and it looks different from a step nobody has touched.

**Why this priority**: Today the only honest answer for a step that cannot run is to leave it untouched, which reads as forgotten.

**Independent Test**: Open a verify.md, skip step 2 with a reason, and read the list and the file.

**Acceptance Scenarios**:

1. **Given** an untouched step, **When** the reviewer presses Skip and gives a reason, **Then** the row shows "Skipped" with the reason, the counts say "1 skipped", and the pass count does not change.
2. **Given** a skipped step, **When** the reviewer presses Skip again, **Then** the step goes back to untouched and its reason is removed from the file.
3. **Given** a skipped step, **When** the reviewer presses Pass, **Then** the step is passed and its skip reason is removed.
4. **Given** the Skip prompt, **When** the reviewer cancels it, **Then** nothing is written and the row stays as it was.

### User Story 3 - Shared actions behave and read the same everywhere (Priority: P2)

A reviewer refines one comment and only that comment goes to the assistant. In a pane narrower than 500 pixels, Archive and Regenerate are still reachable. Action labels use sentence case, and the completion action has one name everywhere.

**Why this priority**: Each is a small trap: an unwanted batch send, a vanished button, two names for one action.

**Independent Test**: Add two comments and refine one; narrow the viewer below 500 pixels; read the footer, rail and editor labels.

**Acceptance Scenarios**:

1. **Given** two pending comments, **When** the reviewer presses Refine on one, **Then** only that comment is sent and marked applied, and the other stays pending.
2. **Given** a viewer narrower than 500 pixels on a spec that offers Archive and Regenerate, **When** the reviewer opens Other actions, **Then** both are there.
3. **Given** the footer, the rail and the inline editor, **When** they render, **Then** their action labels are sentence case and the completion action reads "Mark complete".

### User Story 4 - Diagrams and the page read cleanly (Priority: P2)

Full-size diagrams draw with lines and labels a person can read in light and dark themes. Plan, research, tasks and spec pages carry no colored side stripes. The unverified marker says "unverified", the word the documents use. The requirements count sits with its heading.

**Why this priority**: Polish the critique named; each is visible on every spec.

**Independent Test**: Open a plan with a diagram in both themes and compare the captured stories before and after.

**Acceptance Scenarios**:

1. **Given** a claim ending "(unverified)", **When** it renders, **Then** its marker reads "unverified".
2. **Given** a spec with a Requirements section, **When** it renders, **Then** the count line is the section's only heading, with no second "Requirements" heading below it.
3. **Given** a plan, research or tasks page, **When** it renders, **Then** no block has a colored left stripe.

### Edge Cases

- A document written before the rename keeps "Review this first" and "What the code does not tell us"; both still render as the review card and stay readable.
- A plan with both a "One way" line and lettered options: the first group found wins, as today.
- A step skipped and then failed: the skip reason goes, the failure note is written.
- A verify.md with no Skipped section: the first skip adds one; removing the last skip removes the section.
- A diagram with a syntax error inside a card shows Mermaid's error, as a full-size diagram does.
- Refine on a comment whose id is no longer pending: nothing is sent.
- The Copilot board vendors the renderer but not the click handling: the Skip button is hidden there like Pass and Fail.

## Requirements

### Functional Requirements

- **FR-001**: The spec and plan review nodes MUST write the section heading "Decisions needed", and the specify code-gaps node MUST write "Open questions". The viewer MUST render both the new and the old heading as the review card, titled "Decisions needed".
- **FR-002**: The spec review card MUST render before the user story list.
- **FR-003**: The review card's tag MUST read "Spec" on a spec and "Plan" on a plan.
- **FR-004**: Keep and Overrule MUST appear only on the assumption row; the "Must not break" row MUST have no buttons.
- **FR-005**: A plan with a settled approach ("One way" plus "Not …" lines) MUST show the chosen approach and a "Considered and dropped" list with no pick control. Lettered options MUST keep one pick control per option.
- **FR-006**: An option card's diagram MUST render as a drawn picture in VS Code with readable labels, and MUST open full width when its thumbnail is pressed.
- **FR-007**: A Verify by hand step MUST offer Skip, which asks for a reason, writes it to verify.md, and shows the step as skipped with the reason.
- **FR-008**: A skipped step MUST never count as passed, MUST be counted as skipped, and MUST look different from an untouched step. Skip again, Pass or Fail MUST remove the skip reason.
- **FR-009**: The unverified marker MUST read "unverified".
- **FR-010**: The requirements count MUST be the Requirements section's only heading.
- **FR-011**: When the page header is present, the spec document MUST NOT repeat the title, branch, date or status.
- **FR-012**: Plan, research, tasks and spec pages MUST NOT draw a colored left stripe on a block; neutral edges that DESIGN.md allows stay.
- **FR-013**: Refine on one inline comment MUST send and mark only that comment.
- **FR-014**: Below 500 pixels, Archive and Regenerate MUST stay reachable through Other actions.
- **FR-015**: Footer, rail and editor action labels MUST use sentence case, and the completion action MUST read "Mark complete" everywhere it is offered.
- **FR-016**: Diagrams MUST draw with thicker lines and colors taken from the viewer's theme, in light and dark.
- **FR-017**: Storybook MUST show the review parts with drawn diagrams and the states a reviewer meets: a picked option, an opened picture, a saved Keep, a settled approach, and a checklist before a failure, after a failure and with a skipped step.

### Key Entities

- **Verify step** *(existing)*: one `- [ ] **Do:** … **See:** …` line in verify.md, now with a fourth state, skipped, recorded under a "Skipped" section as `- **Step N:** reason`.

## Success Criteria

### Measurable Outcomes

- **SC-001**: In a real VS Code window, 3 of 3 option diagrams in the saved-filters fixture draw as pictures with readable labels (0 of 3 do today: two show a syntax error, one shows clipped labels).
- **SC-002**: A skipped step adds 0 to the pass count in 100% of cases.
- **SC-003**: Refining one of two comments sends exactly 1 comment.
- **SC-004**: At 480 pixels wide, Archive and Regenerate are each one menu click away.
- **SC-005**: A completed spec shows its title once and no Draft chip.

## Non-goals

- One color for "running" across the viewer.
- The in-place composer for Overrule, Answer and Fail.
- Renaming sections the review nodes do not write (Problem statement, Current implementation and the other option A names for a future document layout).
- Changing command palette titles, which follow VS Code's Title Case convention.

## Change-level rules

- Older specs and plans with the old headings MUST keep rendering.
- No new dependency.
- The Copilot board hides any new control it cannot wire.

## Verification plan

1. Run `npm run shots -- --only shot-review-parts` and look at the option crops: three drawn diagrams with readable labels.
2. In Storybook, open Review/Components and walk each new state.
3. In the Extension Development Host, skip a verify step, cancel a skip, refine one of two comments, and narrow the viewer below 500 pixels.

## Assumptions

- "Document-title option A" is the section-name board the owner picked: only the review sections this repo writes are renamed now.
- The plan card's "Must not break" row is a rule, so it loses Keep and Overrule; the spec's assumption row keeps them.
- The skip reason is asked with the same input box Fail uses.
- The completion action's one label is "Mark complete", the rail's existing sentence-case form.
