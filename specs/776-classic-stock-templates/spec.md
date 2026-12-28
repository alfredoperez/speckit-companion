# Feature Specification: Classic matches Spec Kit's own templates

**Source**: #1333

## What changes

Every change on the Classic workflow, small ones too, gets a spec, a plan and a task list with exactly the sections Spec Kit's own templates have, in the same order and with nothing added. A team that reviews or checks documents against Spec Kit's templates meets the shape it already knows, and still gets the run record and the checks on the code around them.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The three documents have the stock shape (Priority: P1)

A person whose team knows Spec Kit's documents picks Classic, asks for a change of any size and reads the spec, plan and task list. Each one has the headings of its Spec Kit template, in the same order, and no heading Spec Kit does not have.

**Why this priority**: It is what Classic promises and does not deliver.

**Independent Test**: Build a project on Classic with the templates Spec Kit 1.5.1 ships, then compare the headings the built steps ask for with those templates.

**Acceptance Scenarios**:

1. **Given** a project on Classic, **When** a full run writes the spec, **Then** it has the stock spec sections and no Non-goals, Rules for this change, Verification plan, Exact values to keep or What changes section.
2. **Given** a project on Classic, **When** a full run writes the plan, **Then** it has Technical Context, both parts of Project Structure and Complexity Tracking, and no call path, state or screen block.
3. **Given** a project on Classic, **When** a full run writes the task list, **Then** it has Format, Path Conventions, the four parts under Dependencies & Execution Order, Parallel Example, Implementation Strategy and Notes.
4. **Given** a request that breaks a project rule, **When** plan stops to ask, **Then** the question still opens the waiting plan with its answer buttons, and leaves the plan once it is answered.

---

### User Story 2 - Classic cannot drift unnoticed (Priority: P2)

A maintainer changes Classic or one of its pieces so a heading goes missing, moves or is added. The test suite fails and names the document.

**Why this priority**: The shapes drifted once with every test green.

**Independent Test**: Change one heading and see the test fail.

**Acceptance Scenarios**:

1. **Given** the headings of Spec Kit 1.5.1 kept with the tests, **When** a Classic document's headings differ, **Then** a test fails and names the document.

---

### User Story 3 - The words match the workflow (Priority: P3)

A person choosing a workflow reads Classic's summary in the picker and its text on the site, and both say what Classic does: stock documents, with Companion's additions around them.

**Why this priority**: Today's text describes the old, partial match.

**Independent Test**: Read the picker's summary and the site page.

**Acceptance Scenarios**:

1. **Given** the workflow picker, **When** a person reads Classic's summary, **Then** it says the three documents match Spec Kit's templates for every change and names what is added around them.

### Edge Cases

- A project with its own template in place of Spec Kit's: Classic follows the project's template, as Spec Kit does.
- A project missing a template file: the build stops and names it, as it does today.
- A workflow saved from the old Classic: it keeps building with the pieces it names.
- A section with nothing to say: the heading stays, with one short line, except Key Entities, which Spec Kit itself marks as optional.
- A very small change, or a request that asks for a small run: every step still runs.
- A very large change: no extra note opens the documents.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: On a full Classic run, the spec MUST have the stock spec template's headings, in its order, and no other heading.
- **FR-002**: On a full Classic run, the plan MUST have the stock plan template's headings, in its order, and no other heading or added block.
- **FR-003**: On a full Classic run, the task list MUST have the stock task template's headings, in its order, and no other heading, with task lines in the stock format.
- **FR-004**: A question about a broken project rule MUST still stop the Classic plan, and MUST leave no heading behind once it is answered.
- **FR-005**: A test MUST compare Classic's headings with the ones Spec Kit 1.5.1 ships, name that version, and fail when they differ.
- **FR-006**: Every other workflow MUST build the same commands as before.
- **FR-007**: A project that saved a workflow from the old Classic MUST still build.
- **FR-008**: Classic's summary and its text on the site MUST say that every change's documents match Spec Kit's templates and that Companion adds only things around them.
- **FR-009**: Every Classic change, small ones too, MUST run specify, plan and tasks and get all three documents; size MUST NOT change which steps run or what they write.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The heading lists of Classic's three documents and Spec Kit 1.5.1's templates have zero differences.
- **SC-002**: The six other builds (the default and five workflows) have zero differences from before.
- **SC-003**: Changing any one heading makes the test fail.

## Non-goals

- Turbo, workflow names and messages, and the number of workflows in the menu.
- A second way to set a step's opening line.
- A paid run of an assistant to produce the three documents.

## Rules for this change

- No version bump, no new dependency and no second way to do what another open ticket is adding.

## Verification plan

1. Run the heading test, then break one heading and see it fail.
2. Build every workflow before and after the change and compare the results.

## Assumptions

- Following the templates includes their own rule on tests: test tasks appear only when the request, the spec or the project's rules ask for them.
- The headings of this repository's copies of the templates already match Spec Kit 1.5.1; the pinned copy comes from the 1.5.1 release.
