/**
 * @jest-environment jsdom
 */

import { renderMarkdown } from '../../core/markdown/renderer';
import { applySavedChoices, setupDocReview } from '../docReview';
import { markdownHtml, navState, viewerState } from '../signals';
import type { ViewerState } from '../../contract/viewerState';
import { setActionHandler } from '../host';
import type { NavState, ReportSummary, ViewerAction } from '../../contract';

const PLAN = [
    '## Review this first',
    '',
    '- **Decide:** URL or local storage.',
    '- **Must not break:** Deep links.',
    '',
    '## Summary',
    '',
    '- **Option A:** Local. Costs: one key.',
    '',
    '```mermaid',
    'flowchart LR',
    '  A --> B',
    '```',
    '',
    '- **Option B:** URL. Costs: long links.',
].join('\n');

const VERIFY = ['# Verify by hand', '', '- [ ] **Do:** Reload.', '  **See:** It stays.', '- [ ] **Do:** Clear.', '  **See:** It is gone.'].join('\n');

let seen: ViewerAction[] = [];

function mount(md: string): HTMLElement {
    document.body.innerHTML = `<div id="markdown-content">${renderMarkdown(md)}</div>`;
    return document.getElementById('markdown-content')!;
}

const click = (el: Element | null) => (el as HTMLElement).click();

beforeAll(() => setupDocReview());
beforeEach(() => {
    seen = [];
    setActionHandler((action) => seen.push(action));
});
afterEach(() => setActionHandler(null));

describe('the review parts on the page', () => {
    it('presses Keep and sends the choice with its line', () => {
        const root = mount(PLAN);
        const keep = root.querySelector('[data-field="mustnot"] [data-rf-choice="keep"]')!;
        click(keep);
        expect(keep.getAttribute('aria-pressed')).toBe('true');
        expect(seen).toEqual([{ type: 'reviewChoice', field: 'mustnot', choice: 'keep', lineNum: 4, lineContent: 'Deep links.' }]);
        click(root.querySelector('[data-field="mustnot"] [data-rf-choice="overrule"]'));
        expect(keep.getAttribute('aria-pressed')).toBe('false');
    });

    it('marks the picked option and sends it', () => {
        const root = mount(PLAN);
        const radio = root.querySelector<HTMLInputElement>('[data-option="B"] input')!;
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        expect(root.querySelector('[data-option="B"]')!.hasAttribute('data-picked')).toBe(true);
        expect(root.querySelector('[data-option="B"] .sk-dc-pick-text')!.textContent).toBe('Picked');
        expect(seen).toEqual([{ type: 'pickOption', option: 'B', lineNum: 15, lineContent: 'URL.' }]);
    });

    it('opens a picture full width and puts it back on close', () => {
        const root = mount(PLAN);
        const card = root.querySelector<HTMLElement>('.sk-dc')!;
        click(root.querySelector('[data-dc-open="A"]'));
        expect(card.dataset.dcOpen).toBe('A');
        expect(root.querySelector('[data-dc-body] [data-dc-picture="A"]')).not.toBeNull();
        expect(root.querySelector('[data-dc-title]')!.textContent).toBe('Option A · Local.');
        click(root.querySelector('[data-dc-close]'));
        expect(card.dataset.dcOpen).toBeUndefined();
        expect(root.querySelector('[data-dc-thumb="A"] [data-dc-picture="A"]')).not.toBeNull();
        expect(seen).toEqual([]);
    });

    it('marks a step, updates the counts and sends the result', () => {
        const root = mount(VERIFY);
        const list = root.querySelector<HTMLElement>('.sk-vc')!;
        click(root.querySelector('[data-step="1"] [data-vc-result="fail"]'));
        expect(root.querySelector<HTMLElement>('[data-step="1"]')!.dataset.state).toBe('fail');
        expect(list.dataset.started).toBe('true');
        expect(root.querySelector('[data-vc-counts]')!.textContent).toBe('0 pass1 fail1 not run');
        click(root.querySelector('[data-step="1"] [data-vc-result="fail"]'));
        expect(list.dataset.started).toBe('false');
        expect(root.querySelector('[data-vc-counts]')!.textContent).toBe('2 steps · 0 checked');
        expect(seen).toEqual([
            { type: 'verifyResult', step: 1, result: 'fail', lineNum: 3 },
            { type: 'verifyResult', step: 1, result: 'none', lineNum: 3 },
        ]);
    });

    it('shows every step on Show all', () => {
        const md = ['# Verify by hand', '', ...[1, 2, 3, 4, 5, 6].map((n) => `- [ ] **Do:** Step ${n}.`)].join('\n');
        const root = mount(md);
        click(root.querySelector('[data-vc-showall]'));
        expect(root.querySelector<HTMLElement>('.sk-vc')!.dataset.all).toBe('true');
    });
});

describe('the saved choices', () => {
    const saved = [
        { id: 'plan-option', decision: 'Option B: URL.', by: 'you' },
        { id: 'review-plan-must-not-break', decision: 'Overruled: Deep links.', by: 'you' },
        { id: 'review-spec-decide', decision: 'Kept: from another document', by: 'you' },
    ];

    it('marks the saved pick and the saved review choice by document and field', () => {
        const root = mount(PLAN);
        applySavedChoices(root, saved, 'plan');
        expect(root.querySelector('[data-option="B"]')!.hasAttribute('data-picked')).toBe(true);
        expect(root.querySelector<HTMLInputElement>('[data-option="B"] input')!.checked).toBe(true);
        expect(root.querySelector('[data-field="mustnot"] [data-rf-choice="overrule"]')!.getAttribute('aria-pressed')).toBe('true');
        expect(seen).toEqual([]);
    });

    it('keeps the choice after the row moves to another line', () => {
        const root = mount(PLAN.replace('## Review this first\n', '## Review this first\n\nA new line above.\n'));
        applySavedChoices(root, saved, 'plan');
        expect(root.querySelector('[data-field="mustnot"] [data-rf-choice="overrule"]')!.getAttribute('aria-pressed')).toBe('true');
    });

    it('ignores a choice saved for another document', () => {
        const root = mount(PLAN);
        applySavedChoices(root, saved, 'spec');
        expect(root.querySelector('[data-field="mustnot"] [aria-pressed="true"]')).toBeNull();
    });

    it('clears what the record does not hold', () => {
        const root = mount(PLAN);
        applySavedChoices(root, saved, 'plan');
        applySavedChoices(root, [], 'plan');
        expect(root.querySelector('[data-picked]')).toBeNull();
        expect(root.querySelector('[aria-pressed="true"]')).toBeNull();
    });

    it('applies them when the viewer state arrives', async () => {
        const root = mount(PLAN);
        navState.value = { currentDoc: 'plan' } as unknown as NavState<ReportSummary>;
        markdownHtml.value = root.innerHTML;
        viewerState.value = { decisions: saved } as unknown as ViewerState;
        await new Promise((resolve) => requestAnimationFrame(resolve));
        expect(root.querySelector('[data-option="B"]')!.hasAttribute('data-picked')).toBe(true);
        expect(root.querySelector('[data-field="mustnot"] [data-rf-choice="overrule"]')!.getAttribute('aria-pressed')).toBe('true');
        viewerState.value = null;
        navState.value = null;
        markdownHtml.value = '';
    });
});
