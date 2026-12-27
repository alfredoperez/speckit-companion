/**
 * @jest-environment jsdom
 */

import { renderMarkdown } from '../../core/markdown/renderer';
import { restoreDocControls, reveal, setupDocControls } from '../docControls';
import { setupFileRefClickHandler } from '../fileRefs';
import { setActionHandler } from '../host';

const tasks = (t1: string, extra = ''): string => [
    '# Tasks: Drafts', '', extra, '## Phase 1: Setup', '', '**Wave 1 — independent (T002 only):**', '', `- [${t1}] T001 [US4] a · in \`src/a.ts\``, '- [x] T002 [US2] b',
    '', '## Phase 2: Done', '', '- [x] T003 [US1] c', '',
].join('\n');

/** What a host does: put the HTML in, then restore. */
function draw(md: string, key = 'spec/tasks'): HTMLElement {
    document.body.innerHTML = `<div id="markdown-content">${renderMarkdown(md)}</div>`;
    const root = document.getElementById('markdown-content')!;
    restoreDocControls(root, key);
    return root;
}
const phase = (root: HTMLElement, key: string) => root.querySelector<HTMLDetailsElement>(`.lg-phase[data-phase="${key}"]`)!;

beforeAll(() => {
    setupDocControls();
    setupFileRefClickHandler();
});

describe('a live update', () => {
    it('keeps a fold the reader opened, also when a phase is added above it', () => {
        const root = draw(tasks(' '), 'a/tasks');
        expect(phase(root, '2').open).toBe(false);
        phase(root, '2').querySelector<HTMLElement>('summary')!.click();
        const again = draw(tasks(' ', '## Phase 9: New\n\n- [x] T009 z\n'), 'a/tasks');
        expect(phase(again, '2').open).toBe(true);
        expect(phase(again, '9').open).toBe(false);
    });

    it('reads a press on the comment button in a heading as no fold', () => {
        phase(draw(tasks(' '), 'e/tasks'), '2').querySelector<HTMLElement>('.line-add-btn')!.click();
        expect(phase(draw(tasks(' '), 'e/tasks'), '2').open).toBe(false);
    });

    it('closes a phase that finished when the reader never touched it', () => {
        expect(phase(draw(tasks(' '), 'b/tasks'), '1').open).toBe(true);
        expect(phase(draw(tasks('x'), 'b/tasks'), '1').open).toBe(false);
    });

    it('carries no fold to another spec', () => {
        phase(draw(tasks(' '), 'c/tasks'), '2').querySelector<HTMLElement>('summary')!.click();
        expect(phase(draw(tasks(' '), 'd/tasks'), '2').open).toBe(false);
    });

    it('keeps the story filter, and drops it on a document without one', () => {
        draw(tasks(' ')).querySelector<HTMLElement>('[data-lg-story="US2"]')!.click();
        expect(draw(tasks(' ')).querySelectorAll('li.lg-hidden')).toHaveLength(2);
        draw('# Plan\n\ntext', 'spec/plan');
        expect(draw(tasks(' ')).querySelectorAll('li.lg-hidden')).toHaveLength(0);
    });
});

describe('a link to a row', () => {
    it('opens the closed phase and lifts the filter that hide it', () => {
        const root = draw(tasks(' '), 'f/tasks');
        root.querySelector<HTMLElement>('[data-lg-story="US2"]')!.click();
        reveal(root.querySelector('#ref-t003')!);
        expect(phase(root, '2').open).toBe(true);
        expect(root.querySelectorAll('.lg-hidden')).toHaveLength(0);
    });

    it('starts another spec with no filter', () => {
        draw(tasks(' '), 'g/tasks').querySelector<HTMLElement>('.lg-toggle')!.click();
        expect(draw(tasks(' '), 'h/tasks').querySelectorAll('.lg-hidden')).toHaveLength(0);
    });
});

describe('a page that would be empty', () => {
    const allDone = tasks('x').replace('- [ ]', '- [x]');

    it('shows every row again when the last task finishes with Hide done on', () => {
        draw(tasks(' '), 'i/tasks').querySelector<HTMLElement>('.lg-toggle')!.click();
        expect(draw(allDone, 'i/tasks').querySelectorAll('.lg-hidden')).toHaveLength(0);
    });

    it('says so when a story has no open task to show', () => {
        const root = draw(tasks(' '), 'j/tasks');
        root.querySelector<HTMLElement>('.lg-toggle')!.click();
        expect(root.querySelector<HTMLElement>('.lg-tasks-none')!.hidden).toBe(true);
        root.querySelector<HTMLElement>('[data-lg-story="US1"]')!.click();
        expect(root.querySelector<HTMLElement>('.lg-tasks-none')!.hidden).toBe(false);
    });

    it('opens every phase and wave of a finished list at one press, and keeps them open', () => {
        draw(allDone, 'k/tasks').querySelector<HTMLElement>('.lg-open-all')!.click();
        expect(draw(allDone, 'k/tasks').querySelectorAll('.lg-phase:not([open]), .lg-wave:not([open])')).toHaveLength(0);
    });
});

describe('the Tasks page', () => {
    it('lists stories in number order', () => {
        const ids = Array.from(draw(tasks(' ')).querySelectorAll('.lg-filter code')).map((c) => c.textContent);
        expect(ids).toEqual(['US1', 'US2', 'US4']);
    });

    it('prints a wave\'s note as the file wrote it', () => {
        expect(draw(tasks(' ')).querySelector('.lg-wave-meta')!.textContent).toBe('independent (T002 only) · starts first');
    });

    it('asks the host to open a pressed file', () => {
        const sent: unknown[] = [];
        setActionHandler((action) => sent.push(action));
        draw(tasks(' ')).querySelector<HTMLElement>('.file-ref')!.click();
        expect(sent).toEqual([{ type: 'openFile', filename: 'src/a.ts' }]);
        setActionHandler(null);
    });
});
