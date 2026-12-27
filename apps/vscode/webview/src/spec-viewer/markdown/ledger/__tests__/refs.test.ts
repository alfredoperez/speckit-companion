/**
 * @jest-environment jsdom
 */

import { parseInline } from 'speckit-viewer/core/markdown/inline';
import { renderMarkdown } from 'speckit-viewer/core/markdown/renderer';
import { idChip, priorityMark, refAnchor, slugForId } from 'speckit-viewer/core/markdown/ledger/primitives';
import { definedIds } from 'speckit-viewer/core/definedIds';
import { navState } from '../../../signals';
import type { NavState } from '../../../types';
import { linkifyIds, resolveLedgerRefs } from '../refs';

describe('ids in prose', () => {
    it.each(['FR-001', 'SC-012', 'US1', 'US-2', 'T003', 'R12', 'D4'])('turns %s into a chip', (id) => {
        const html = parseInline(`See ${id} for context`);

        expect(html).toContain(`class="lg-chip" href="#${slugForId(id)}" data-ref="${id}"`);
    });

    it('keeps US1 and US-1 on one anchor', () => {
        expect(slugForId('US1')).toBe(slugForId('US-1'));
    });

    it('reads "research.md R12" as a cross-document chip', () => {
        const html = parseInline('Chosen in research.md R12.');

        expect(html).toContain('data-ref="R12" data-doc="research"');
        expect(html).toContain('research.md R12</a>');
    });

    it('leaves ids inside code spans, links and words alone', () => {
        expect(parseInline('`FR-001`')).not.toContain('lg-chip');
        expect(parseInline('[FR-001](https://example.com)')).not.toContain('lg-chip');
        expect(parseInline('R2D2 and ABC-FR-001 and v1.R12')).not.toContain('lg-chip');
    });

    it('does not chip ids when asked not to', () => {
        expect(parseInline('T001 do it', false)).toBe('T001 do it');
    });

    it('chips a requirement id inside a task description but keeps the task id as its own chip', () => {
        const html = renderMarkdown('- [ ] T005 Implement FR-002\n');

        expect(html).toContain('lg-task-id');
        expect(html).toContain('data-ref="FR-002"');
    });

    it('keeps escaped text next to an id escaped', () => {
        expect(linkifyIds('<b>x</b> T001 &lt;script&gt;')).toContain('&lt;script&gt;');
    });
});

describe('resolveLedgerRefs', () => {
    it('keeps a chip whose target row is on the page and turns one that has none into text', () => {
        const root = document.createElement('div');
        root.innerHTML = `<p ${refAnchor('FR-001')}>row</p>${idChip('FR-001')}${idChip('FR-999')}`;

        resolveLedgerRefs(root);

        expect(Array.from(root.querySelectorAll('.lg-chip')).map((c) => c.textContent)).toEqual(['FR-001']);
        expect(root.textContent).toContain('FR-999');
    });
});

describe('refAnchor', () => {
    it('builds the id and the hover-card data, escaped', () => {
        const attrs = refAnchor('T003', { family: 'task', status: 'done', label: 'A "task"' });

        expect(attrs).toContain('id="ref-t003"');
        expect(attrs).toContain('data-status="done"');
        expect(attrs).toContain('data-label="A &quot;task&quot;"');
    });
});

describe('story priority', () => {
    it('renders the neutral P-mark, never a coloured word', () => {
        const html = renderMarkdown('### User Story 1 - Sign in (Priority: P1)\n');

        expect(html).toContain('class="lg-priority"');
        expect(html).toContain('<span>P1</span>');
        expect(html).not.toMatch(/Critical|priority-dot|priority-p1/);
        expect(html).toContain('id="ref-us-1"');
    });

    it('shows P4 as a single bar with its own label', () => {
        expect(priorityMark(4)).toContain('<span>P4</span>');
    });
});

describe('where an id goes', () => {
    const texts: Record<string, string> = {
        spec: '# Spec\n\n- **FR-001**: The system MUST show it.\n',
        plan: '# Plan\n\nAs D3 says.\n',
        tasks: '# Tasks: x\n\n## Phase 1: Setup\n\n- [ ] T001 Build it\n',
        research: '# Research: x\n\n## Decisions\n\n### D3: Keep it in state\n\n- **Decision**: a\n- **Rationale**: b\n',
    };
    const open = (types: string[], tell = true) => {
        const docs = types.map((type) => ({ type, exists: true, ...(tell ? { defines: definedIds(texts[type]!) } : {}) }));
        navState.value = { currentDoc: 'plan', coreDocs: docs, relatedDocs: [] } as unknown as NavState;
    };
    const go = (text: string, currentDoc: string) => {
        const root = document.createElement('div');
        root.innerHTML = parseInline(text);
        resolveLedgerRefs(root, currentDoc);
        return { text: root.textContent, chips: Object.fromEntries(Array.from(root.querySelectorAll<HTMLElement>('a[href]')).map((a) => [a.dataset.ref, a.dataset.to])) };
    };
    afterEach(() => { navState.value = null; });

    it.each(['spec', 'plan', 'tasks'])('sends a decision to the research that defines it, from the %s page', (page) => {
        open(['spec', 'plan', 'tasks', 'research']);
        expect(go('As D3 and T001 say.', page).chips.D3).toBe('research');
    });

    it('makes an id nothing defines plain text, on any page', () => {
        open(['spec', 'plan', 'tasks', 'research']);
        for (const page of ['spec', 'plan', 'tasks', 'research']) {
            expect(go('See D41, FR-999, T099 and research.md R9.', page)).toEqual({ text: 'See D41, FR-999, T099 and research.md R9.', chips: {} });
        }
    });

    it('links an id again once a document that defines it is written', () => {
        const root = document.createElement('div');
        root.innerHTML = parseInline('Built in T001');
        const links = () => Array.from(root.querySelectorAll<HTMLElement>('a.lg-chip[href]')).map((a) => a.dataset.to);
        open(['spec', 'plan']);
        resolveLedgerRefs(root, 'plan');
        expect(links()).toEqual([]);
        open(['spec', 'plan', 'tasks']);
        resolveLedgerRefs(root, 'plan');
        expect(links()).toEqual(['tasks']);
    });

    it('stays on the page when the text names a document that does not define the id', () => {
        open(['spec', 'plan', 'research']);
        const root = document.createElement('div');
        root.innerHTML = `<p ${refAnchor('D7')}>row</p>${parseInline('As research.md D7 says')}`;
        resolveLedgerRefs(root, 'plan');
        expect(root.querySelector<HTMLElement>('a.lg-chip[href]')?.dataset).toMatchObject({ ref: 'D7' });
        expect(root.querySelector<HTMLElement>('a.lg-chip[href]')?.dataset.to).toBeUndefined();
    });

    it('goes by the kind of id when the host does not say what is defined, and only to a document the spec has', () => {
        open(['spec', 'plan', 'research'], false);
        expect(go('FR-001, D3 and T001', 'plan').chips).toEqual({ 'FR-001': 'spec', D3: 'research' });
    });
});
