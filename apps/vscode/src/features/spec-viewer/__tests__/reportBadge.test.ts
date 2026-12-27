import { ideaPageResults, ideaTone } from 'speckit-viewer/core/reports/pageResults';
import { bugBadge } from 'speckit-viewer/node/reports/reportPanel';

describe('the header badge of a bug page', () => {
    it('says WAITING FOR YOUR REVIEW in the review tone for a bug paused at review', () => {
        expect(bugBadge({ state: 'in-review', outcome: 'valid', freshness: {} })).toEqual({
            badge: 'waiting for your review',
            badgeTone: 'review',
        });
    });

    it('says TO FIX for a re-assessed bug even though its old test said verified', () => {
        expect(bugBadge({ state: 'to-fix', outcome: 'verified', freshness: { fix: 'stale', test: 'stale' } })).toEqual({
            badge: 'to fix',
            badgeTone: 'to-fix',
        });
    });

    it('keeps the latest outcome for every other bug', () => {
        expect(bugBadge({ state: 'verified', outcome: 'verified', freshness: { fix: 'current' } })).toEqual({ badge: 'verified' });
        expect(bugBadge({ state: 'to-fix', outcome: 'valid', freshness: {} })).toEqual({ badge: 'valid' });
    });

    it.each([
        [{ testResult: 'failed', fixStatus: 'applied' }, 'failed'],
        [{ testResult: 'partial', fixStatus: 'applied' }, 'partial'],
        [{ fixStatus: 'not-applied' }, 'partial'],
        [{ verdict: 'invalid' }, 'closed'],
        [{ verdict: 'invalid', fixStatus: 'not-applied' }, 'closed'],
        [{ testResult: 'verified', fixStatus: 'partial' }, undefined],
    ] as const)('colours %j by the result it names', (bug, badgeTone) => {
        expect(bugBadge({ state: 'to-fix', outcome: 'x', freshness: {}, ...bug }).badgeTone).toBe(badgeTone);
    });
});

describe('an idea', () => {
    it.each([
        ['go', undefined, undefined],
        ['needs-clarification', 'partial', 'partial'],
        ['kill', 'closed', undefined],
    ] as const)('decided %s', (verdict, tone, mark) => {
        expect(ideaTone(verdict)).toBe(tone);
        expect(ideaPageResults(verdict).decision).toBe(mark);
    });
});
