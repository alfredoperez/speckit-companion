# Offer converge on the Copilot board and in the Claude Code mod

**Source**: #1166

## User Scenarios & Testing

### User Story 1 - Go on after Implement (Priority: P1)

A person who finished the build sees converge as the next step, wherever they follow the spec.

**Why this priority**: the run stops short of its last step on two surfaces.

**Independent Test**: open an implemented spec on the board and in the mod.

**Acceptance Scenarios**:

1. **Given** an implemented spec with every task ticked, **When** it is opened on the board, **Then** the card offers Run converge.
2. **Given** the same spec, **When** the mod shows it, **Then** it names /speckit-converge as next.
3. **Given** a complete spec, **When** , **Then** neither offers it.
4. **Given** a spec with contracts, **When** it is opened on the board, **Then** each contract has a tab.

### Edge Cases

- Tasks converge added are built before it runs again.
- A contract that is not markdown shows as code.

## Requirements

### Functional Requirements

- **FR-001**: The board MUST offer converge after Implement
- **FR-002**: The mod MUST name converge as the next step
- **FR-003**: A complete spec MUST offer neither
- **FR-004**: Contracts MUST open on the board

## Success Criteria

- **SC-001**: A person reaches converge from the board in one press.

## Non-goals

- When converge can be skipped, which another change owns

## Change-level rules

- The board and the mod read one rule for the next step

## Verification plan

- Open an implemented spec on the board and press Run converge

## Assumptions

- A spec that isn't complete still wants converge

## Approach

- Put the next step on the row the board and the mod share, in `spec-rules.mjs`
- Send the same words VS Code sends for converge
