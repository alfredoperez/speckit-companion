# Feature Specification: Follow Extends and Replaces between specs

**Source**: #1083

## User Scenarios & Testing

### User Story 1 - Open the spec this one builds on (Priority: P1)

A developer reads a spec's Overview and sees it extends or replaces an earlier spec. They click that name and the earlier spec opens in the viewer, so they can read what came before without hunting for the folder.

**Why this priority**: the link is already recorded and shown; making it clickable is the smallest step that makes the history usable.

**Independent Test**: open a spec whose record names an earlier folder under Extends; click the name; the earlier spec opens.

**Acceptance Scenarios**:

1. **Given** a spec that extends `specs/041-saved-filters`, **When** its Overview shows, **Then** the Extends value is a link, and clicking it opens that spec.
2. **Given** a spec that replaces `specs/030-old`, **When** the developer clicks the Replaces value, **Then** that spec opens.
3. **Given** a spec whose Extends names a folder that no longer exists, **When** its Overview shows, **Then** the value is plain text and clicking does nothing.

### User Story 2 - See what came after (Priority: P1)

A developer opens an older spec and sees "Replaced by" or "Extended by" naming the newer spec. They click it and the newer spec opens. Without this, the older spec looks current.

**Why this priority**: the reverse link is the part that stops someone from building on a replaced spec.

**Independent Test**: give spec B a record that replaces A; open A; the Overview shows "Replaced by B" and clicking opens B.

**Acceptance Scenarios**:

1. **Given** spec B replaces spec A, **When** A's Overview shows, **Then** it reads "Replaced by" with B, and clicking B opens it.
2. **Given** specs B and C both extend A, **When** A's Overview shows, **Then** "Extended by" lists both.
3. **Given** no spec points at A, **When** A's Overview shows, **Then** neither row appears.

### User Story 3 - Spot a replaced spec in the sidebar (Priority: P2)

A developer scans the Specs list and sees which specs were replaced, and by what, before opening any.

**Why this priority**: useful at a glance, but the Overview already answers it once opened.

**Independent Test**: with B replacing A, the Specs row for A carries "replaced by" and B's name in its grey text.

**Acceptance Scenarios**:

1. **Given** spec B replaces spec A, **When** the Specs list shows, **Then** A's row description includes `replaced by` and B's readable name.
2. **Given** a spec nobody replaces, **When** the Specs list shows, **Then** its row description is unchanged.

### Edge Cases

- A link names a folder with a trailing slash, a leading `./`, or the bare folder name: it still resolves to the same spec.
- A link points outside the project folder, or at a path that is not a spec folder: it stays plain text and never opens.
- A spec names itself: no self-link and no reverse row.
- A record that fails to parse is skipped while scanning; the other links still show.
- A spec is replaced by two newer specs: "Replaced by" lists both.
- Folder names and readable names reach the page as text, never markup.

## Requirements

### Functional Requirements

- **FR-001**: The Overview MUST show Extends and Replaces as links that open the named spec, when that folder exists inside the project.
- **FR-002**: An Extends or Replaces value whose folder does not exist inside the project MUST stay plain text.
- **FR-003**: The Overview of a spec that other specs replace MUST show a "Replaced by" row naming each of them, each opening that spec.
- **FR-004**: The Overview of a spec that other specs extend MUST show an "Extended by" row naming each of them, each opening that spec.
- **FR-005**: The Specs sidebar row of a replaced spec MUST include "replaced by" and the newer spec's readable name in its description.
- **FR-006**: The site page that covers spec links MUST explain flow-forward links: Extends, Replaces and their reverse rows.

### Key Entities

- **Spec record** *(existing)*: a spec's run record; already holds the folder it extends and the folder it replaces.
- **Reverse link**: for one spec, the specs whose records extend it or replace it. Worked out from the other records, never stored.

## Success Criteria

### Measurable Outcomes

- **SC-001**: From a spec that extends or replaces another, the earlier spec opens in one click.
- **SC-002**: Every spec that another spec replaces says so on its Overview and its sidebar row.
- **SC-003**: No link opens a folder outside the project.

## Non-goals

- A view that draws a feature's whole chain of specs.
- Writing reverse links into any record.
- Changing how specify records Extends and Replaces.

## Change-level rules

- No new dependency.
- The viewer package asks the host to open a spec through its one action channel; it never opens files itself.
- Nothing new writes a spec's record.

## Verification plan

1. Unit tests: the Overview renders link buttons and the reverse rows from the viewer state, and sends the open action on click.
2. Host tests: reverse links come from scanning other records; a missing or outside folder yields no link; the sidebar row carries "replaced by".
3. By hand: in this repo, give one spec's record `supersedes` pointing at another, open both, click through both ways.

## Assumptions

- Links resolve relative to the project folder, the way specify writes them (`specs/041-saved-filters`).
- The sidebar shows only "replaced by", not "extended by": a replaced spec is the one a reader must not build on.
- The reverse scan covers the open folder's specs; specs from other worktrees are left out of it.
- Lineage rows use the same readable spec name the sidebar uses, falling back to the folder name.

## Verbatim Constraints

- Row labels: `Extends`, `Replaces`, `Replaced by`, `Extended by`.
- Sidebar description text: `replaced by <name>`.
