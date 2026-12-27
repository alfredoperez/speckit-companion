/**
 * @jest-environment jsdom
 */
import { renderMarkdown } from 'speckit-viewer/core/markdown/renderer';
import type { ReviewComment } from '../../types';
import { resolveAnchorLine } from '../reanchor';
import { toRenderedLines } from '../restoreComments';

const SPEC = [
    '# Feature Specification: Board', '', '**Source**: #963', '', '## Requirements', '', '### Functional Requirements', '',
    '- **FR-001**: The board MUST open in under a second.', '- **FR-002**: The board MUST keep its filters.',
    '- **FR-003**: A person MUST be able to clear every filter at once.', '',
];
const TASKS = ['# Tasks: Board', '', '## Phase 1: Setup', '', '- [ ] **T001** Open the board', '- [ ] **T002** Keep the filters', ''];

/** The row a comment written on `text` comes back on, after `added` lines went in above the list. */
function comesBackOn(lines: string[], text: string, added: string[] = []): string | undefined {
    const at = lines.findIndex(line => line.includes(text));
    const page = [...lines.slice(0, 2), ...added, ...lines.slice(2)];
    document.body.innerHTML = renderMarkdown(page.join('\n'));
    const drawn = toRenderedLines(Array.from(document.querySelectorAll<HTMLElement>('.line')));
    const comment = { anchor: { heading: '', blockText: lines[at], line: at + 1 } } as ReviewComment;
    return resolveAnchorLine(comment, drawn)?.id;
}

describe('a comment comes back on the row it was written on', () => {
    it.each([[SPEC, 'FR-003'], [SPEC, 'FR-001'], [TASKS, 'T002']])('on the drawn page, for %#', (lines, id) => {
        expect(comesBackOn(lines, id)).toBe(id);
        expect(comesBackOn(lines, id, ['A new line.', ''])).toBe(id);
    });
});
