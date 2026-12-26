# Moving through a spec

**Source**: #1236

## What changes

A reader who jumps through a spec always sees where they are: the outline marks the entry they pressed, the page marks where they landed, and the open tab stays in view. Nothing glides or pulses for someone who asked for less motion, and the viewer draws its icons on any web page.

## User Scenarios & Testing

### User Story 1 - Always know where I am (Priority: P1)

A reader presses entries in the outline and the tabs, on a wide or a narrow pane.

**Why this priority**: Losing the place costs a reader on every page.

**Independent Test**: Press every outline entry of a finished spec, then open Tasks at 420px.

**Acceptance Scenarios**:

1. **Given** a short section, **When** its entry is pressed, **Then** that entry stays marked, the heading shows a mark, and the keyboard goes on from it.
2. **Given** a long page, **When** the reader scrolls to its end, **Then** the last entry is marked.
3. **Given** a page read halfway, **When** another document opens, **Then** it opens at its top.
4. **Given** a 420px pane, **When** Tasks is open, **Then** its tab is in view.

### User Story 2 - Motion and colour that mean something (Priority: P2)

**Why this priority**: A badge that pulses with no run going says something false.

**Independent Test**: Open a spec whose status says implementing with no run going.

**Acceptance Scenarios**:

1. **Given** no run is going, **When** the status says implementing, **Then** the badge does not pulse.
2. **Given** reduced motion is on, **When** a reader jumps, **Then** the page does not glide.

## Requirements

### Functional Requirements

- **FR-001**: The outline MUST mark the pressed entry until the reader scrolls on, and the last entry at the page's end.
- **FR-002**: A jump MUST mark its target for a moment and move the focus there; a second jump MUST get its full mark.
- **FR-003**: The outline MUST list every entity, and tell two phases with one title apart by number.
- **FR-004**: The open tab MUST be in view at every width, exactly one row MUST look selected, and a new document MUST open at its top.
- **FR-005**: The badge MUST pulse only while a run is live, and an implemented spec MUST have a finished colour.
- **FR-006**: Nothing MUST glide or pulse with reduced motion on.
- **FR-007**: The viewer element MUST draw its icons with no icon font on the page.
- **FR-008**: Small text MUST reach a contrast of 4.5 to 1 in the light and dark themes.

## Success Criteria

- **SC-001**: On the pages of one finished run, every pressed entry stays marked and no small text is under 4.5 to 1.

## Non-goals

- An edge fade on the narrow tab strip.

## Verification plan

- Press every outline entry on real pages in a browser, with and without reduced motion, and measure the contrast.

## Approach

One shared "land here" function for every jump. The outline listens to scrolling instead of watching headings cross a line. The element's build puts the icon font inside it.
