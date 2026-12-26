# The Bug story shows the Test's call and wraps long diff lines

**Source**: #1226

## User Scenarios & Testing

### User Story 1 - Read the story to its end (Priority: P1)

A person opens a bug's Story and reads what the Test says to do, and every diff line in full.

**Why this priority**: the story ended on the checks, and a long diff line was cut at the card's edge.

**Independent Test**: open the story of a bug whose test failed.

**Acceptance Scenarios**:

1. **Given** a Test with a recommendation, **When** the Story opens, **Then** its first sentence stands after the checks with its reason under it.
2. **Given** checks, **When** they draw, **Then** they are the rows of the Test, a failed one first.
3. **Given** a diff line longer than the card, **When** it draws, **Then** it wraps beside its sign.

### Edge Cases

- No Test yet: no call.
- The file names of a diff have no sign.
- A code block in another language stays as it is.

## Requirements

- **FR-001**: The Story MUST show the Test's recommendation in the Test's own words.
- **FR-002**: The Story's checks MUST read as in the Test, a failed one first.
- **FR-003**: No diff line MUST be cut, and signs MUST keep their column.

## Success Criteria

- **SC-001**: Every diff line of the sample bug is readable at 420px.

## Non-goals

- The diffs on the Fix tab

## Change-level rules

- Document text reaches the page as text, never markup.

## Verification plan

- Tests that render the sample documents, and pictures at both widths.

## Assumptions

- The commands stay on the Test tab.

## Approach

The Story reuses the Test's check rows and the closing call.
