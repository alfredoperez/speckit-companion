# The board does the four things people left it for

**Source**: #1274

## User Scenarios & Testing

### User Story 1 - Stay on the board (Priority: P1)

A person adds words to a step, marks a check failed, opens a file and finds the help page without leaving the board.

**Why this priority**: each of the four sent the person back to VS Code or the terminal.

**Independent Test**: do the four on the board of a throwaway project and read what was sent.

**Acceptance Scenarios**:

1. **Given** a step's button, **When** a person opens Say more, types and sends, **Then** the words go after the command, as in VS Code.
2. **Given** a tasks file with several open parts, **When** a person opens Say more on implement, **Then** they can choose one part.
3. **Given** a step in `verify.md`, **When** a person marks it failed and says what they saw, **Then** the document and the record keep it, and Fix failed steps sends the request VS Code sends.
4. **Given** a file name in the tasks, **When** a person presses it, **Then** the file opens in their editor.
5. **Given** the board, **When** a person wants help, **Then** one link opens the board's docs page.

### Edge Cases

- A path outside the project, also through a symlink, is refused.
- The board redraws while a form is open: the words and the focus stay.
- `verify.md` changed since the page was drawn: the mark is refused and the page asks for it again.

## Requirements

- **FR-001**: Say more MUST offer the same choices as VS Code and send the same words.
- **FR-002**: A person MUST be able to mark a check passed, failed or skipped on the board.
- **FR-003**: Fix failed steps MUST send the same request VS Code sends.
- **FR-004**: A file name MUST open the file in the person's editor, and a path outside the project MUST be refused.
- **FR-005**: The board MUST have one link to its docs page.

## Success Criteria

- **SC-001**: None of the four needs another app.

## Non-goals

- Bugs and ideas on the board
- A setting for which editor opens

## Change-level rules

- None

## Verification plan

- Drive every button in a real browser at full width and at 380 pixels.

## Assumptions

- The Copilot SDK has no call that opens a file, so the board runs the person's editor command.

## Approach

- Move the shared rules out of the VS Code app into the viewer's core, and let both use them. The form opens inside the card, under its button.
