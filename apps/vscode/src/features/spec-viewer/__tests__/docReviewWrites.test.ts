import { applyVerifyResult } from 'speckit-viewer/core/verifySteps';
import { keptDecisionText, pickDecisionText, recordDecision, reviewRowComment, setReviewRowComment } from '../docReviewWrites';

const VERIFY = [
    '# Verify by hand: Saved filters',
    '',
    '- [ ] **Do:** reload the board',
    '      **See:** the filter is still on',
    '- [ ] **Do:** open a filtered link',
    '      **See:** the link wins',
    '',
    '## What did not work',
    '',
    '_(leave empty if everything above passed)_',
    '',
].join('\n');

const ctx = (decisions?: any[]): any => ({ workflow: 'speckit', specName: 'x', branch: 'main', currentStep: 'plan', status: 'planned', history: [], decisions });

describe('applyVerifyResult', () => {
    it('ticks the step on pass', () => {
        const out = applyVerifyResult(VERIFY, 1, 'pass', 3)!;
        expect(out.split('\n')[2]).toBe('- [x] **Do:** reload the board');
        expect(out).toContain('_(leave empty');
    });

    it('writes the note under What did not work on fail and drops the placeholder', () => {
        const out = applyVerifyResult(VERIFY, 2, 'fail', 5, 'the  filter\nreset')!;
        expect(out).toContain('- [ ] **Do:** open a filtered link');
        expect(out).toContain('## What did not work\n\n- **Step 2:** the filter reset\n');
        expect(out).not.toContain('leave empty');
    });

    it('creates the heading when it is missing', () => {
        const bare = VERIFY.split('\n## What did not work')[0]!;
        const out = applyVerifyResult(bare, 1, 'fail', 3, 'nothing happened')!;
        expect(out.endsWith('\n\n## What did not work\n\n- **Step 1:** nothing happened\n')).toBe(true);
    });

    it('replaces an earlier note for the same step and keeps the others', () => {
        const once = applyVerifyResult(VERIFY, 1, 'fail', 3, 'first')!;
        const twice = applyVerifyResult(once, 2, 'fail', 5, 'other')!;
        const again = applyVerifyResult(twice, 1, 'fail', 3, 'second')!;
        expect(again).not.toContain('first');
        expect(again).toContain('- **Step 1:** second');
        expect(again).toContain('- **Step 2:** other');
    });

    it('clears both the tick and the note on none, and a pass clears an old note', () => {
        const failed = applyVerifyResult(VERIFY, 1, 'fail', 3, 'broke')!;
        expect(applyVerifyResult(failed, 1, 'none', 3)).not.toContain('Step 1:');
        const passed = applyVerifyResult(failed, 1, 'pass', 3)!;
        expect(passed).not.toContain('Step 1:');
        expect(passed).toContain('- [x] **Do:** reload the board');
        expect(applyVerifyResult(passed, 1, 'none', 3)).toContain('- [ ] **Do:** reload the board');
    });

    it('keeps the note of step 10 when step 1 passes', () => {
        const noted = VERIFY.replace('_(leave empty if everything above passed)_', '- **Step 1:** one\n- **Step 10:** ten');
        const out = applyVerifyResult(noted, 1, 'pass', 3)!;
        expect(out).not.toContain('**Step 1:**');
        expect(out).toContain('- **Step 10:** ten');
    });

    it('writes a skip reason under Skipped and leaves the box unticked', () => {
        const out = applyVerifyResult(VERIFY.replace('- [ ] **Do:** reload', '- [x] **Do:** reload'), 1, 'skip', 3, 'no board here')!;
        expect(out).toContain('- [ ] **Do:** reload the board');
        expect(out).toContain('## Skipped\n\n- **Step 1:** no board here\n');
        expect(out).toContain('_(leave empty');
    });

    it.each(['none', 'pass', 'fail'] as const)('drops the reason, and the emptied section, on %s', (result) => {
        const skipped = applyVerifyResult(VERIFY, 1, 'skip', 3, 'no board here')!;
        const out = applyVerifyResult(skipped, 1, result, 3, 'broke')!;
        expect(out).not.toContain('no board here');
        expect(out).not.toContain('## Skipped');
        expect(out).toContain('## What did not work');
    });

    it('keeps the other skipped steps and what the reviewer wrote after them', () => {
        const one = applyVerifyResult(VERIFY, 1, 'skip', 3, 'first')!;
        const both = `${applyVerifyResult(one, 2, 'skip', 5, 'second')!}\n## Notes\n\nMine.\n`;
        const out = applyVerifyResult(both, 1, 'none', 3)!;
        expect(out).toContain('## Skipped\n\n- **Step 2:** second\n');
        expect(out).toContain('## Notes\n\nMine.\n');
        expect(applyVerifyResult(out, 2, 'none', 5)).toContain('## Notes\n\nMine.\n');
    });

    it('refuses a line that is not the named step', () => {
        expect(applyVerifyResult(VERIFY, 1, 'pass', 4)).toBeNull();
        expect(applyVerifyResult(VERIFY, 2, 'pass', 3)).toBeNull();
    });

    it('does not count a step inside a code fence', () => {
        const fenced = ['# Verify by hand', '', '```', '- [ ] **Do:** example', '```', '- [ ] **Do:** real'].join('\n');
        expect(applyVerifyResult(fenced, 1, 'pass', 6)).toContain('- [x] **Do:** real');
    });

    it('keeps CRLF line endings', () => {
        expect(applyVerifyResult(VERIFY.replace(/\n/g, '\r\n'), 1, 'pass', 3)).toContain('- [x] **Do:** reload the board\r\n');
    });
});

describe('recordDecision', () => {
    it('adds a decision with a new id', () => {
        const out = recordDecision(ctx([{ decision: 'old', id: 'other' }]), { id: 'plan-option', decision: 'Option A: Local', by: 'you' });
        expect(out.decisions).toEqual([{ decision: 'old', id: 'other' }, { id: 'plan-option', decision: 'Option A: Local', by: 'you' }]);
    });

    it('replaces one with the same id and keeps the old answer in earlier', () => {
        const first = { id: 'plan-option', decision: 'Option A: Local', by: 'you', at: '2026-12-01T00:00:00Z' };
        const out = recordDecision(ctx([first, 'a legacy string']), { id: 'plan-option', decision: 'Option B: URL', by: 'you', at: '2026-12-02T00:00:00Z' });
        expect(out.decisions).toEqual([
            { id: 'plan-option', decision: 'Option B: URL', by: 'you', at: '2026-12-02T00:00:00Z', earlier: [{ decision: 'Option A: Local', by: 'you', at: '2026-12-01T00:00:00Z' }] },
            'a legacy string',
        ]);
    });

    it('takes only the new date when the answer is the same, so a Keep after an Overrule is the latest choice', () => {
        const stored = { id: 'plan-option', decision: 'Option A: Local', by: 'you', at: '2026-12-01T00:00:00Z', earlier: [{ decision: 'Option B: URL' }] };
        const out = recordDecision(ctx([stored]), { id: 'plan-option', decision: 'Option A: Local', by: 'you', at: '2026-12-05T00:00:00Z' });
        expect(out.decisions).toEqual([{ ...stored, at: '2026-12-05T00:00:00Z' }]);
    });
});

describe('decision text', () => {
    it('reads Kept and Option first', () => {
        expect(keptDecisionText('Deep  links.')).toBe('Kept: Deep links.');
        expect(pickDecisionText('B', 'URL query')).toBe('Option B: URL query');
    });
});

const PLAN_LINES = ['# Plan', '', '## Review this first', '', '- **Decide:** URL or local storage.', '- **Must not break:** Deep links with a `?filter=`.', ''];
const NOW = new Date('2026-12-07T10:00:00.000Z');

describe('reviewRowComment', () => {
    it('anchors on the row line byte for byte, under its heading', () => {
        const c = reviewRowComment('review-plan-must-not-break', 'plan', 'overrule', 'links  change\nsoon', PLAN_LINES, 6, NOW)!;
        expect(c.anchor).toEqual({ heading: 'Review this first', blockText: '- **Must not break:** Deep links with a `?filter=`.', line: 6 });
        expect(c.comment).toBe('Overrule: links change soon');
        expect(c.status).toBe('pending');
        expect(c.doc).toBe('plan');
        expect(c.id.startsWith('review-plan-must-not-break-')).toBe(true);
    });

    it('says Answer for an answer', () => {
        expect(reviewRowComment('review-spec-biggest-unknown', 'spec', 'answer', 'The person', PLAN_LINES, 5, NOW)!.comment).toBe('Answer: The person');
    });

    it('gives nothing for a line that is gone or blank', () => {
        expect(reviewRowComment('r', 'plan', 'overrule', 'x', PLAN_LINES, 40, NOW)).toBeNull();
        expect(reviewRowComment('r', 'plan', 'overrule', 'x', PLAN_LINES, 2, NOW)).toBeNull();
    });
});

describe('setReviewRowComment', () => {
    const pending = (id: string) => ({ id, doc: 'plan', anchor: { heading: null, blockText: 'x', line: 1 }, comment: 'Overrule: old', status: 'pending', createdAt: '2026-12-01T00:00:00Z' });
    const applied = (id: string) => ({ ...pending(id), status: 'applied' });

    it('swaps the row pending comment and keeps applied ones and other rows', () => {
        const before = ctx();
        before.reviewComments = [pending('review-plan-decide-a'), applied('review-plan-decide-b'), pending('c-other')];
        const next = reviewRowComment('review-plan-decide', 'plan', 'answer', 'new', PLAN_LINES, 5, NOW)!;
        const out = setReviewRowComment(before, 'review-plan-decide', next);
        expect(out.reviewComments!.map((c) => c.id)).toEqual(['review-plan-decide-b', 'c-other', next.id]);
    });

    it('only drops the pending one when given nothing, and leaves the record alone when there is none', () => {
        const before = ctx();
        before.reviewComments = [pending('review-plan-decide-a')];
        expect(setReviewRowComment(before, 'review-plan-decide', null).reviewComments).toEqual([]);
        const clean = ctx();
        expect(setReviewRowComment(clean, 'review-plan-decide', null)).toBe(clean);
    });
});
