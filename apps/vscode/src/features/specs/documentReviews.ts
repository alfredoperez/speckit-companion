import { createHash } from 'crypto';
import * as fs from 'fs';
import { isStalenessRelevant } from 'speckit-viewer/core/staleness';
import type { ReviewedDoc } from 'speckit-viewer/contract';
import type { SpecContext } from '../../core/types/specContext';

const REVIEWED_DOCS = new Map<string, ReviewedDoc>([['spec', 'spec'], ['specify', 'spec'], ['clarify', 'spec'], ['plan', 'plan']]);

/** The document a step or a document type stands for in a review; undefined for the ones nobody reviews as a whole. */
export function reviewedDocOf(name: string | undefined): ReviewedDoc | undefined {
    return name === undefined ? undefined : REVIEWED_DOCS.get(name);
}

function fingerprintOf(text: string): string {
    return createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
}

/** Stores the text as reviewed. `first` keeps a review that is already there, because one answer or comment is not a review of the whole document. */
export function recordReview(ctx: SpecContext, doc: ReviewedDoc, text: string, mode: 'whole' | 'first', now = new Date()): SpecContext {
    if (mode === 'first' && ctx.reviews?.[doc]) return ctx;
    return { ...ctx, reviews: { ...ctx.reviews, [doc]: { fingerprint: fingerprintOf(text), at: now.toISOString() } } };
}

/** The date of the review when the file no longer holds the reviewed text. Never for a finished spec, whose documents later work may edit. */
export function changedSinceReview(ctx: SpecContext | null | undefined, name: string | undefined, filePath: string): string | undefined {
    const doc = reviewedDocOf(name);
    const review = doc && ctx?.reviews?.[doc];
    if (!review || typeof review.fingerprint !== 'string' || Number.isNaN(Date.parse(review.at)) || !isStalenessRelevant(ctx?.status)) return undefined;
    try {
        return fingerprintOf(fs.readFileSync(filePath, 'utf-8')) === review.fingerprint ? undefined : review.at;
    } catch {
        return undefined;
    }
}
