# Feature Specification: Honest Close-out

**Source**: #1105

When a change is finished, its record should say who checked the requirements, what the author is unsure about, and whether the change went against a decision an earlier spec made.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how the requirements were checked (Priority: P1)

A maintainer reads a finished change in the pull request or in the viewer. They see whether a fresh worker checked the requirements or the session that wrote the code did. If a worker was tried and failed, they see what it left behind. They also see the one thing the author is least sure about.

**Why this priority**: today this is only in the closing chat message, which is gone by the time anyone reviews.

**Independent Test**: record each way a check can run, then read the receipts and the Overview.

**Acceptance Scenarios**:

1. **Given** a fresh worker checked the requirements, **When** the maintainer reads the receipts or the Overview, **Then** both say a fresh worker ran the check.
2. **Given** the worker returned nothing and the session did the check itself, **When** the maintainer reads either place, **Then** it says the same session ran the check and that the worker left nothing.
3. **Given** the author named what they are least sure about, **When** the maintainer reads either place, **Then** that sentence is there.
4. **Given** a record written before this change, **When** it is opened, **Then** neither line appears and nothing else changes.

### User Story 2 - Catch a broken earlier decision (Priority: P1)

A developer builds a change on top of an earlier spec. The requirements check reads the decisions that earlier spec recorded and compares them with the diff. It names any decision the change goes against, and where that decision lives.

**Why this priority**: it is the most repeated ask in the December research, and the decisions are already recorded.

**Independent Test**: in a copy of a project where one spec extends another, make a change that breaks one recorded decision and run the check.

**Acceptance Scenarios**:

1. **Given** a spec that extends an earlier one, **When** the diff goes against one of the earlier decisions, **Then** the check names the decision, the earlier spec and the code that breaks it.
2. **Given** the change means to replace that decision, **When** the conflict is answered, **Then** the new spec records its own decision that names the old one, and the earlier record stays as it was.
3. **Given** a spec with no link, **When** the check runs, **Then** it behaves as it does today.

### User Story 3 - Read the earlier decisions from the new spec (Priority: P2)

A maintainer opens the Overview of a spec that extends or replaces another. They see the earlier spec's decisions there, under that spec's name, and one click opens it.

**Why this priority**: a person can spot a clash without opening two specs, and it needs no new record.

**Independent Test**: open the linked spec in the viewer and compare its earlier decisions with the earlier spec's own list.

**Acceptance Scenarios**:

1. **Given** a spec that extends another with 10 recorded decisions, **When** its Overview opens, **Then** all 10 can be read there, marked as the earlier spec's, with a link that opens that spec.
2. **Given** the linked spec recorded no decisions, or the link names no spec in the project, **When** the Overview opens, **Then** the section is absent and the existing link line is unchanged.

### User Story 4 - A leaner independent review (Priority: P2)

A maintainer gets an independent review that looks for duplication and code the change does not need, grades only the lines the change touched, and can be argued with.

**Why this priority**: the review already runs; it only needs a narrower job.

**Independent Test**: read the instructions the reviewer is given and run them on a diff with one planted duplicate beside an older problem.

**Acceptance Scenarios**:

1. **Given** a diff that repeats code the project already has, **When** the reviewer runs, **Then** it reports the duplicate as a finding with a file and line.
2. **Given** an older problem next to the changed lines, **When** the reviewer runs, **Then** it lists it as advice and not as a finding to fix.
3. **Given** a finding the author thinks is wrong, **When** they answer with a file and line that disproves it, **Then** the finding is closed.

### Edge Cases

- The worker returns part of the requirements: what it did return is recorded, and the session checks the rest.
- The check is skipped because the change is small: the record says it was skipped.
- The spec both extends one spec and replaces another: both sets of decisions are read and shown.
- A spec links to itself, or the earlier record cannot be read: the decisions are left out and nothing fails.
- An earlier decision was already replaced by a later answer in its own record: only its current answer counts.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The run record MUST say whether a fresh worker checked the requirements, the same session did, or the check was skipped.
- **FR-002**: When a worker failed, the run record MUST say what it left behind, and MUST say so when it left nothing.
- **FR-003**: The close-out MUST ask "What are you least sure about?" and record the answer.
- **FR-004**: The receipts MUST show how the check ran, what a failed worker left and what the author is least sure about, and show none of these for a record that lacks them.
- **FR-005**: The Overview MUST show the same three facts beside the recorded checks.
- **FR-006**: How the check ran MUST be stored apart from the risk tier, and recording one MUST NOT change the other.
- **FR-007**: The requirements check MUST read the recorded decisions of every spec this one extends or replaces, from that spec's own record.
- **FR-008**: The check MUST name each earlier decision the diff goes against, the spec that recorded it and the code that breaks it, and MUST NOT close with an unanswered conflict.
- **FR-009**: The Overview of a spec that extends or replaces another MUST show the earlier spec's decisions under its name, with a link that opens it.
- **FR-010**: Earlier decisions MUST be read where they were recorded, and never copied into another record or a central file.
- **FR-011**: Each independent reviewer MUST get a short rubric first: read-only and fresh, look for duplication and code the change does not need, grade only changed lines, report older problems as advice, and accept a file and line as an answer to a finding.
- **FR-012**: The recorded checks, the skipped-check concern and the `Risk:` line MUST keep working as they do today.

### Key Entities

- **Requirements check**: who ran it (a fresh worker, the same session, or skipped) and what a failed worker left. Belongs to one spec's run record.
- **Least sure about**: one sentence from the author at close-out. Belongs to the same record.
- **Decision** *(existing)*: a choice, its reason and what was rejected, in the spec that made it.
- **Spec link** *(existing)*: the earlier spec this one extends or replaces.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From the receipts alone, a reader can answer who checked the requirements, what a failed worker left and what the author doubts, for 3 of 3 ways a check can run.
- **SC-002**: On the linked sample project, all 10 earlier decisions show on the new spec's Overview.
- **SC-003**: On that project, a change that breaks one recorded decision is named by the check, with the decision and its spec.
- **SC-004**: The earlier spec's record is byte for byte the same after the new spec is checked and opened.
- **SC-005**: A record written before this change gives the same receipts as today.

## Non-goals

- The whole chain of specs. The check and the Overview follow direct links only; the chain view is #1090.
- Finding the earlier spec when nobody named it. That is the Forward specs step in #1104.
- A project-wide list of decisions. It was retired in #1008.
- Flagging drift on finished specs.
- A second review pass or a change to when reviews run.

## Change-level rules

- Use the writer that already records checks and decisions; add no new file for the facts.
- A project that links no specs sees no change to its check.
- No version bump and no tag.

## Verification plan

1. Record a worker check, a same-session check after an empty worker, and a skipped check; read the receipts after each.
2. Copy the linked sample project and open the newer spec's Overview: the earlier 10 decisions are listed and the link opens the older spec.
3. In the same copy, break one earlier decision and hand the check to a fresh worker: it names the decision and the spec.

## Assumptions

- A small change keeps skipping the requirements check, so it does not compare earlier decisions either. The earlier decisions still show on its Overview.
- The board in the GitHub Copilot app shows no spec links today, so it does not get the earlier decisions here.
- The question about doubt is asked on every run, whatever its size.
