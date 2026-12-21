import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { SpecContext } from '../../../core/types/specContext';
import { reviewedDocOf } from 'speckit-viewer/contract';
import { changedSinceReview, recordReview } from '../documentReviews';

const AT = new Date('2026-12-21T10:00:00Z');
const LATER = new Date('2026-12-22T10:00:00Z');
const base = { workflow: 'speckit', specName: 'x', branch: 'main', currentStep: 'plan', status: 'planned', history: [] } as unknown as SpecContext;

describe('the review of a spec or a plan', () => {
    let dir: string;
    let spec: string;
    let plan: string;

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-reviews-'));
        spec = path.join(dir, 'spec.md');
        plan = path.join(dir, 'plan.md');
        fs.writeFileSync(spec, '# Spec\n\nOne line.\n');
        fs.writeFileSync(plan, '# Plan\n');
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    const reviewed = () => recordReview(recordReview(base, 'spec', fs.readFileSync(spec, 'utf-8'), 'whole', AT), 'plan', '# Plan\n', 'whole', AT);

    it('knows the steps that write the spec and the plan, and no other', () => {
        expect(['spec', 'specify', 'plan', 'tasks', 'verify', undefined].map(reviewedDocOf)).toEqual(['spec', 'spec', 'plan', undefined, undefined, undefined]);
    });

    it('is current while the file holds the reviewed text', () => {
        expect(changedSinceReview(reviewed(), 'spec', spec)).toBeUndefined();
    });

    it('gives the date of the review once the text differs, and clears when the text comes back', () => {
        const ctx = reviewed();
        fs.writeFileSync(spec, '# Spec\n\nAnother line.\n');
        expect(changedSinceReview(ctx, 'specify', spec)).toBe(AT.toISOString());
        fs.writeFileSync(spec, '# Spec\n\nOne line.\n');
        expect(changedSinceReview(ctx, 'specify', spec)).toBeUndefined();
    });

    it('leaves the review of the spec current when only the plan changes', () => {
        fs.writeFileSync(plan, '# Another plan\n');
        expect(changedSinceReview(reviewed(), 'plan', plan)).toBe(AT.toISOString());
        expect(changedSinceReview(reviewed(), 'spec', spec)).toBeUndefined();
    });

    it('reads a file with Windows line endings as the same text', () => {
        const ctx = reviewed();
        fs.writeFileSync(spec, '# Spec\r\n\r\nOne line.\r\n');
        expect(changedSinceReview(ctx, 'spec', spec)).toBeUndefined();
    });

    it('replaces an earlier review with a whole one, and keeps it when the new one is only a first answer', () => {
        const first = reviewed();
        expect(recordReview(first, 'spec', 'new text', 'first', LATER)).toBe(first);
        const second = recordReview(first, 'spec', 'new text', 'whole', LATER);
        expect(second.reviews?.spec?.at).toBe(LATER.toISOString());
        expect(second.reviews?.plan).toEqual(first.reviews?.plan);
    });

    it.each(['completed', 'archived'])('never marks a spec that is %s', (status) => {
        const ctx = reviewed();
        fs.writeFileSync(spec, 'changed');
        expect(changedSinceReview({ ...ctx, status: 'implemented' } as SpecContext, 'spec', spec)).toBeDefined();
        expect(changedSinceReview({ ...ctx, status } as SpecContext, 'spec', spec)).toBeUndefined();
    });

    it('says nothing without a review, without the file, or with a record it cannot read', () => {
        fs.writeFileSync(spec, 'changed');
        const at = AT.toISOString();
        expect(changedSinceReview(null, 'spec', spec)).toBeUndefined();
        expect(changedSinceReview(base, 'spec', spec)).toBeUndefined();
        expect(changedSinceReview(reviewed(), 'spec', path.join(dir, 'gone.md'))).toBeUndefined();
        for (const review of [{ at }, { fingerprint: 'x' }, { fingerprint: 'x', at: 'soon' }, 'x', null]) {
            const ctx = { ...base, reviews: { spec: review } } as unknown as SpecContext;
            expect(changedSinceReview(ctx, 'spec', spec)).toBeUndefined();
            expect(recordReview(ctx, 'spec', 'text', 'first', AT).reviews?.spec?.at).toBe(at);
        }
    });
});
