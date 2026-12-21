# Feature Specification: Saved filters

**Feature Branch**: `004-saved-filters`
**Created**: 2026-12-21
**Status**: Draft

## Review this first

- **Problem:** People rebuild the same three filters every morning, because the board forgets them on reload.
- **Biggest unknown:** Whether a saved filter belongs to the person or to the board.
- **Check this assumption:** Nobody shares filters today, so per-person storage is enough.

## User Scenarios & Testing

### User Story 1 - Filters survive a reload (Priority: P1)

A person sets filters on the board, reloads, and finds the same filters applied.

**Why this priority**: It is the whole request.

**Independent Test**: Set two filters, reload, see both still applied.

**Acceptance Scenarios**:

1. **Given** a board with two filters set, **When** the person reloads, **Then** both filters are still applied.

## Requirements

### Functional Requirements

- **FR-001**: The board MUST restore the last filters a person set on it after a reload.
- **FR-002**: A link that carries a filter query MUST win over the saved filters.

## Success Criteria

- **SC-001**: A reload keeps every filter in 100% of tries.

## What the code does not tell us

- Whether any team shares a board filter by link today (unverified).
- `src/board/filterState.ts:40` reads the query once on mount.
