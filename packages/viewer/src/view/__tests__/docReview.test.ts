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
    '# Plan',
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

const SPEC = ['# Spec', '## Decisions needed', '', '- **Biggest unknown:** Who owns a filter?', '- **Check this assumption:** Nobody shares.'].join('\n');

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

describe('a plan that waits for an answer', () => {
    it('sends the answer pressed and says so, and asks the host for other words', () => {
        const root = mount(PLAN.replace('URL or local storage.', '[NEEDS CLARIFICATION: "No new dependency." Follow the rule or make an exception?] No code before the answer.'));
        const row = root.querySelector('[data-field="decide"]')!;
        expect(row.querySelector('.sk-rf-text')!.textContent).toBe('"No new dependency." Follow the rule or make an exception?');
        const [follow, , own] = Array.from(row.querySelectorAll('[data-rf-answer]'));
        click(follow!);
        click(own!);
        expect(seen).toEqual([{ type: 'answerPlan', answer: 'Follow the rule' }, { type: 'answerPlan' }]);
        expect(row.querySelector('.sk-rf-sent')!.textContent).toContain('Sent: Follow the rule');
    });
});

describe('the review parts on the page', () => {
    it('presses Keep and sends the choice with its line', () => {
        const root = mount(SPEC);
        const keep = root.querySelector('[data-field="assumption"] [data-rf-choice="keep"]')!;
        click(keep);
        expect(keep.getAttribute('aria-pressed')).toBe('true');
        expect(seen).toEqual([{ type: 'reviewChoice', field: 'assumption', choice: 'keep', lineNum: 5, lineContent: 'Nobody shares.' }]);
        click(root.querySelector('[data-field="assumption"] [data-rf-choice="overrule"]'));
        expect(keep.getAttribute('aria-pressed')).toBe('false');
    });

    it('marks the picked option and sends it', () => {
        const root = mount(PLAN);
        const radio = root.querySelector<HTMLInputElement>('[data-option="B"] input')!;
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        expect(root.querySelector('[data-option="B"]')!.hasAttribute('data-picked')).toBe(true);
        expect(root.querySelector('[data-option="B"] .sk-dc-pick-text')!.textContent).toBe('Picked');
        expect(seen).toEqual([{ type: 'pickOption', option: 'B', lineNum: 16, lineContent: 'URL.' }]);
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
        expect(root.querySelector('[data-vc-counts]')!.textContent).toBe('0 passed1 failed1 not run');
        click(root.querySelector('[data-step="1"] [data-vc-result="fail"]'));
        expect(list.dataset.started).toBe('false');
        expect(root.querySelector('[data-vc-counts]')!.textContent).toBe('2 steps · 0 checked');
        expect(seen).toEqual([
            { type: 'verifyResult', step: 1, result: 'fail', lineNum: 3 },
            { type: 'verifyResult', step: 1, result: 'none', lineNum: 3 },
        ]);
    });

    it('counts a step marked under a second heading in the one total', () => {
        const root = mount(`${VERIFY}\n\n## More\n\n- [ ] **Do:** Close.`);
        click(root.querySelector('[data-step="3"] [data-vc-result="pass"]'));
        expect(root.querySelector('[data-vc-counts]')!.textContent).toBe('1 passed0 failed2 not run');
        expect(Array.from(root.querySelectorAll<HTMLElement>('.sk-vc'), (l) => l.dataset.started)).toEqual(['true', 'true']);
    });

    it('counts a skipped step as skipped, and Skip again clears it', () => {
        const root = mount(VERIFY);
        click(root.querySelector('[data-step="2"] [data-vc-result="skip"]'));
        expect(root.querySelector<HTMLElement>('[data-step="2"]')!.dataset.state).toBe('skip');
        expect(root.querySelector('[data-vc-counts]')!.textContent).toBe('0 passed0 failed1 skipped1 not run');
        click(root.querySelector('[data-step="2"] [data-vc-result="skip"]'));
        expect(seen).toEqual([
            { type: 'verifyResult', step: 2, result: 'skip', lineNum: 5 },
            { type: 'verifyResult', step: 2, result: 'none', lineNum: 5 },
        ]);
    });

    it('takes no choice on a read-only page', () => {
        document.body.dataset.readOnly = 'true';
        const spec = mount(SPEC);
        click(spec.querySelector('[data-field="assumption"] [data-rf-choice="keep"]'));
        expect(spec.querySelector('[data-rf-choice="keep"]')!.getAttribute('aria-pressed')).toBe('false');
        const verify = mount(VERIFY);
        click(verify.querySelector('[data-step="1"] [data-vc-result="pass"]'));
        expect(verify.querySelector<HTMLElement>('[data-step="1"]')!.dataset.state).toBe('');
        expect(seen).toEqual([]);
        delete document.body.dataset.readOnly;
    });

    it('shows every step on Show all', () => {
        const list = [1, 2, 3, 4, 5, 6].map((n) => `- [ ] **Do:** Step ${n}.`).join('\n');
        const md = `# Verify by hand\n\n${list}\n\n## More\n\n${list}`;
        const root = mount(md);
        click(root.querySelector('[data-vc-showall]'));
        expect(Array.from(root.querySelectorAll<HTMLElement>('.sk-vc')).map((l) => l.dataset.all)).toEqual(['true', 'true']);
    });
});

describe('the saved choices', () => {
    const comment = (id: string, text: string, createdAt: string, doc = 'plan') => ({ id, doc, anchor: { heading: null, blockText: 'b', line: 4 }, comment: text, status: 'pending' as const, createdAt });
    const saved = {
        decisions: [
            { id: 'plan-option', decision: 'Option B: URL.', by: 'you' },
        ],
        reviewComments: [comment('review-spec-check-this-assumption-a1', 'Overrule: teams share', '2026-12-03T00:00:00Z', 'spec')],
    };

    it('marks the saved pick and an Overrule comment', () => {
        const plan = mount(PLAN);
        applySavedChoices(plan, saved, 'plan');
        expect(plan.querySelector('[data-option="B"]')!.hasAttribute('data-picked')).toBe(true);
        expect(plan.querySelector<HTMLInputElement>('[data-option="B"] input')!.checked).toBe(true);
        const spec = mount(SPEC);
        applySavedChoices(spec, saved, 'spec');
        expect(spec.querySelector('[data-field="assumption"] [data-rf-choice="overrule"]')!.getAttribute('aria-pressed')).toBe('true');
        expect(seen).toEqual([]);
    });

    it('reads the choices of a spec whose tab is named after its step', () => {
        const kept = { decisions: [{ id: 'review-spec-check-this-assumption', decision: 'Kept: Nobody shares.', at: '2026-12-04T00:00:00Z' }] };
        const commented = { reviewComments: saved.reviewComments!.map((c) => (c.doc === 'spec' ? { ...c, doc: 'specify' } : c)) };
        for (const [record, choice] of [[kept, 'keep'], [commented, 'overrule']] as const) {
            const root = mount(SPEC);
            applySavedChoices(root, record, 'specify');
            expect(root.querySelector(`[data-field="assumption"] [data-rf-choice="${choice}"]`)!.getAttribute('aria-pressed')).toBe('true');
        }
    });

    it('lets the later of a Keep and a comment win', () => {
        const root = mount(SPEC);
        const keptLater = {
            decisions: [{ id: 'review-spec-check-this-assumption', decision: 'Kept: Nobody shares.', at: '2026-12-04T00:00:00Z' }],
            reviewComments: saved.reviewComments,
        };
        applySavedChoices(root, keptLater, 'spec');
        expect(root.querySelector('[data-field="assumption"] [data-rf-choice="keep"]')!.getAttribute('aria-pressed')).toBe('true');
    });

    it('keeps the choice after the row moves to another line', () => {
        const root = mount(SPEC.replace('## Decisions needed\n', '## Decisions needed\n\nA new line above.\n'));
        applySavedChoices(root, saved, 'spec');
        expect(root.querySelector('[data-field="assumption"] [data-rf-choice="overrule"]')!.getAttribute('aria-pressed')).toBe('true');
    });

    it('ignores choices saved for another document', () => {
        const root = mount(SPEC);
        applySavedChoices(root, saved, 'plan');
        expect(root.querySelector('[data-field="assumption"] [aria-pressed="true"]')).toBeNull();
    });

    it('clears what the record does not hold', () => {
        const plan = mount(PLAN);
        applySavedChoices(plan, saved, 'plan');
        applySavedChoices(plan, {}, 'plan');
        expect(plan.querySelector('[data-picked]')).toBeNull();
        const spec = mount(SPEC);
        applySavedChoices(spec, saved, 'spec');
        applySavedChoices(spec, {}, 'spec');
        expect(spec.querySelector('[aria-pressed="true"]')).toBeNull();
    });

    it('puts a step back to its saved state when the host saved nothing', () => {
        const root = mount(VERIFY.replace('[ ]', '[x]'));
        click(root.querySelector('[data-step="2"] [data-vc-result="fail"]'));
        applySavedChoices(root, {}, 'verify');
        expect(root.querySelector<HTMLElement>('[data-step="1"]')!.dataset.state).toBe('pass');
        expect(root.querySelector<HTMLElement>('[data-step="2"]')!.dataset.state).toBe('');
        expect(root.querySelector('[data-step="2"] [data-vc-result="fail"]')!.getAttribute('aria-pressed')).toBe('false');
        expect(root.querySelector('[data-vc-counts]')!.textContent).toBe('1 passed0 failed1 not run');
    });

    it('makes each review row a commentable line', () => {
        const row = mount(PLAN).querySelector<HTMLElement>('[data-field="mustnot"]')!;
        expect(row.classList.contains('line')).toBe(true);
        expect(row.dataset.line).toBe('5');
        expect(row.querySelector('.line-comment-slot')).not.toBeNull();
    });

    it('applies them when the viewer state arrives', async () => {
        const root = mount(PLAN);
        navState.value = { currentDoc: 'plan' } as unknown as NavState<ReportSummary>;
        markdownHtml.value = root.innerHTML;
        viewerState.value = saved as unknown as ViewerState;
        await new Promise((resolve) => requestAnimationFrame(resolve));
        expect(root.querySelector('[data-option="B"]')!.hasAttribute('data-picked')).toBe(true);
        viewerState.value = null;
        navState.value = null;
        markdownHtml.value = '';
    });
});
