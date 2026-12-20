# Feature Specification: Spec chain card

**Source**: #1090

## User Scenarios & Testing

### User Story 1 - See a feature's history in one place (Priority: P1)

A reader opens a spec that extends or replaces an earlier one. Below Intent, a card lists the specs that led to it and the specs that came after, oldest first. Each row says which spec it is, how it links to the one before, and how far it got. The reader presses a name and lands in that spec.

**Why this priority**: Today the history is one link at a time, so a reader clicks from spec to spec and keeps the order in their head.

**Independent Test**: Open the second of two linked specs. The card shows both, in order, with the link in words, and pressing the first name opens it.

**Acceptance Scenarios**:

1. **Given** 002 extends 001, **When** 002 is open, **Then** the card lists 001 then 002, counts "2 specs", and says "Extends 001" and the status on the 002 row.
2. **Given** that card, **When** the reader presses the name of 001, **Then** 001 opens; the name of 002 is not a link and its row is lifted.
3. **Given** 004 replaces 001, **When** either is open, **Then** the line between them is dashed, the 004 row says "Replaces 001" and the dot of 001 is hollow.
4. **Given** a spec with no link in either direction, **When** it is open, **Then** there is no card.

### User Story 2 - Keep a branching or long history short (Priority: P2)

A feature has grown many specs. The card shows only the path through the open spec. Every other branch, and the middle of a long path, is one line the reader can open in place.

**Why this priority**: Without it a nine-spec chain takes over the Overview.

**Independent Test**: Open a spec in a nine-spec chain with side branches. The path shows, each branch is one line with a count, and opening a line shows those specs without leaving the page.

**Acceptance Scenarios**:

1. **Given** 004 is extended by 005, 006 and 009, **When** 006 is open, **Then** the path goes through 004 and 006, and one line under 004 says "2 more specs extend 004".
2. **Given** that line, **When** the reader presses it, **Then** 005 and 009 show below it, with their links and statuses, and their names open them.
3. **Given** the open spec has a replacement and an extender, **When** the path goes forward, **Then** it follows the replacement; with only extenders it follows the newest.
4. **Given** a path of twelve specs with the seventh open, **When** the card draws, **Then** it shows 001, 005 to 009 and 012, with "3 specs in between" and "2 specs in between".
5. **Given** 004 replaces 001 and extends 002, **When** 004 is open, **Then** the path follows 001 and a line says "004 also extends 1 earlier spec".

### User Story 3 - Read the link facts in one place (Priority: P3)

The Intent box stops listing Extends, Replaces, Replaced by and Extended by, because the card holds all four.

**Why this priority**: The same fact in two boxes is noise, but the card works without this.

**Independent Test**: Open a linked spec. The four rows are gone from Intent, and Source, Amended, Working area and Size are still there.

**Acceptance Scenarios**:

1. **Given** a spec with a source, an amendment and an extends link, **When** it is open, **Then** Intent shows Source and Amended, and only the card shows the link.

### Edge Cases

- The linked folder is not a spec in this project: it shows as plain text, with no number, status or link.
- A folder name has no number: the number is left out and the link words use the spec's name.
- Two or more specs point at each other in a loop: each is drawn once, the drawing ends, and the words show both links.
- One spec both extends and replaces the same spec: one row, one dashed line, and both links in words.
- A record cannot be read: that spec adds no links of its own and the rest still shows.
- A spec names itself: the link is ignored.
- A side branch has its own branches: they are in the same fold, and every spec in the chain can be reached from the card.
- A long name wraps and is never cut.
- The pane is narrower than about 560 px: the link words and the status go under the name.
- High contrast, and colors forced by the system: the lines, the dots and the open row stay visible.
- A host that knows only the open spec's own record (the Copilot canvas, the viewer element) shows the links it knows as plain text.

## Requirements

### Functional Requirements

- **FR-001**: The Overview MUST show a spec chain card directly below Intent when the open spec has at least one link in either direction, and no card otherwise.
- **FR-002**: The card MUST count every spec in the chain, folded ones included.
- **FR-003**: The card MUST list the path through the open spec oldest first. Going back it follows the replaced spec, otherwise the extended one. Going forward it follows the replacement, otherwise the newest spec that extends it.
- **FR-004**: Each row MUST show the spec's number, name, link in words and status, and MUST mark an extends link with a solid line, a replaces link with a dashed line and a replaced spec with a hollow dot.
- **FR-005**: The open spec's row MUST be lifted and its name MUST NOT be a link. Every other name that is a spec in the project MUST open that spec.
- **FR-006**: Specs off the path MUST fold into one line at the path spec they join, naming the count and the link, and MUST open in place.
- **FR-007**: A path of more than seven specs MUST keep both ends, the open spec and two on each side of it, and fold each gap of two or more into one line with its count.
- **FR-008**: The card MUST draw each spec once and stop when links form a loop.
- **FR-009**: A linked folder that is not a spec in the project MUST show as plain text, and a spec whose record cannot be read MUST NOT stop the rest of the chain from showing.
- **FR-010**: A spec whose folder name has no number MUST show without one, and links to it MUST use its name.
- **FR-011**: Long names MUST wrap, and below about 560 px the link words and status MUST sit under the name.
- **FR-012**: The card MUST be readable in light, dark and high contrast themes, and its rows, links and folds MUST work from the keyboard and read in words to a screen reader.
- **FR-013**: The Intent box MUST NOT show Extends, Replaces, Replaced by or Extended by, and MUST keep Source, Amended, Working area and Size.

### Key Entities

- **Spec chain**: every spec joined to the open one by extends or replaces links, directly or through others.
- **Chain spec**: one spec in it: its folder, name, status, whether it is a spec in the project, and the specs it extends and replaces.

## Success Criteria

### Measurable Outcomes

- **SC-001**: From any spec in a chain, every other spec in it can be opened in two presses or fewer.
- **SC-002**: A chain of any length takes at most nine spec rows until a fold is opened.
- **SC-003**: Every state on the approved board has a story that matches it, in light, dark and high contrast.
- **SC-004**: No link fact is shown twice on the Overview.

## Non-goals

- Nesting specs in the sidebar. It stays one flat row per spec.
- A separate chain page or a sidebar chain view.
- Creating or editing links from the card.
- Updating an open card the moment another spec in its chain changes. It updates when the open spec's Overview next refreshes, as Replaced by does today.

## Change-level rules

- The card reads links that are already recorded and writes nothing.
- No new dependency.
- Names, folders and statuses from a record reach the page as text, never markup.

## Verification plan

1. Run the tests for the chain layout, the host's chain lookup and the Overview.
2. Look at the stories for each approved state in light, dark and high contrast, wide and narrow.
3. Open the two linked specs in the forward-specs sandbox and follow the link both ways.

## Assumptions

- "Newest" means the highest folder number, the order the sidebar already uses. Specs with no number come after numbered ones, by name.
- When a fold holds more than direct branches, its line says "N more specs branch from 004", because "extend 004" would be untrue.
- A path of more than seven specs that would fold a gap of one shows that spec as a row, since the fold saves no space.
- Status words match the ones in the open spec's header.

## Verbatim Constraints

- Kicker `Spec chain`, title `What came before and after`
- Count `2 specs`, `9 specs`
- Link words `Extends 004`, `Replaces 001`
- Fold lines `2 more specs extend 004`, `004 also extends 1 earlier spec`, `3 specs in between`
