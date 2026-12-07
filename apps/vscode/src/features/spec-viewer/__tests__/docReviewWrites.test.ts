import { applyVerifyResult, pickDecisionText, recordDecision, reviewDecisionText } from '../docReviewWrites';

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

    it('leaves the record alone when the answer is the same', () => {
        const before = ctx([{ id: 'plan-option', decision: 'Option A: Local' }]);
        expect(recordDecision(before, { id: 'plan-option', decision: 'Option A: Local' })).toBe(before);
    });
});

describe('decision text', () => {
    it('names the verb and the field first', () => {
        expect(reviewDecisionText('mustnot', 'keep', 'Deep links.')).toBe('Kept: Must not break — Deep links.');
        expect(reviewDecisionText('unknown', 'answer', 'Who owns it?', 'The person')).toBe('Answered: Biggest unknown — The person');
        expect(pickDecisionText('B', 'URL query')).toBe('Option B: URL query');
    });
});
