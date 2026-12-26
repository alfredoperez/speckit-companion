# The Claude Code mod shows the chain, the amendments, who checked and what is in doubt

**Source**: #1167

## User Scenarios & Testing

### User Story 1 - Read the whole story of a spec in the mod (Priority: P1)

A person following a spec in Claude Code sees the specs around it and how far to trust it.

**Why this priority**: the mod leaves these facts out.

**Independent Test**: follow a spec that extends another and open the Overview tab.

**Acceptance Scenarios**:

1. **Given** a spec that extends another, **When** its Overview is opened, **Then** both specs show, oldest first.
2. **Given** a spec amended twice, **When** its Overview is opened, **Then** it says twice and names the last change.
3. **Given** a spec whose requirements were checked, **When** its Overview is opened, **Then** it says who checked and what the author is least sure about.
4. **Given** a plan that waits for an answer, **When** the spec is followed, **Then** the mod shows the question, not the next step.

### Edge Cases

- A spec with no links, amendments or check shows none of these.

## Requirements

### Functional Requirements

- **FR-001**: The mod MUST show the spec chain
- **FR-002**: The mod MUST show the amendment count, who checked and what is in doubt
- **FR-003**: The mod MUST say that a plan waits for an answer

## Success Criteria

- **SC-001**: The mod and VS Code name the same chain for one spec.

## Non-goals

- Check freshness in the mod, which would need git on every refresh

## Change-level rules

- The words for who checked live in one place

## Verification plan

- Follow a spec that extends another and press 2 in the mod

## Assumptions

- Links between specs may lag until the next scan

## Approach

- Lay out the chain with the viewer package's own layout
- Keep every spec's record from the last scan
