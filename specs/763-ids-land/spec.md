# An id always lands somewhere, and a command is not a file

**Source**: #1265

## User Scenarios & Testing

### User Story 1 - Press an id and land on it (Priority: P1)

A person reads "D3" in the plan, presses it and lands on that decision in the research.

**Why this priority**: today the chip says "Not found in this spec" about an id the spec has.

**Independent Test**: press D3 on the plan, spec and tasks pages, and a task of a requirement on the Overview.

**Acceptance Scenarios**:

1. **Given** research that defines D3, **When** a person presses D3 on any page, **Then** the research opens at D3.
2. **Given** a requirement on the Overview with tasks, **When** a person presses a task, **Then** the tasks open at it.
3. **Given** an id nothing in the spec defines, **When** the page draws, **Then** it is plain text.

### User Story 2 - Read a command as a command (Priority: P1)

**Acceptance Scenarios**:

1. **Given** `yarn test src/x.test.ts` between backticks, **When** the page draws, **Then** it reads in full, as code, and opens nothing.

### Edge Cases

- The same id in two documents opens the one the text names, else the one that usually holds that kind of id.
- A host that does not say what each document defines gets the usual document, when the spec has it.

## Requirements

- **FR-001**: An id chip MUST open the document that defines the id, at the id, from any page and from the Overview.
- **FR-002**: An id nothing in the spec defines MUST be plain text.
- **FR-003**: A code span with a space or a wildcard MUST print in full, as code.
- **FR-004**: A box around an id MUST mean that it opens something; a row's own id is plain.

## Success Criteria

- **SC-001**: No id chip on any page does nothing when pressed.

## Approach

Each document in the viewer's list carries the ids it defines, read from the same renderer that draws the rows, so a chip never points at a row that is not drawn. One function picks the document for an id; the documents, the Overview and the hover card use it. One style rule takes the box away from an id that is not a link.
