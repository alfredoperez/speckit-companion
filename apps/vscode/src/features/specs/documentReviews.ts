import * as fs from 'fs';
import { isStalenessRelevant } from 'speckit-viewer/core/staleness';
import { reviewedDocOf, type DocumentReview, type ReviewedDoc } from 'speckit-viewer/contract';
import type { SpecContext } from '../../core/types/specContext';
import { textHash } from '../../core/utils/textHash';

/** The stored review; one that cannot be read counts as none. */
function reviewOf(ctx: SpecContext | null | undefined, doc: ReviewedDoc | undefined): DocumentReview | undefined {
    const review = doc && ctx?.reviews?.[doc];
    return review && typeof review.fingerprint === 'string' && !Number.isNaN(Date.parse(review.at)) ? review : undefined;
}

/** Stores the text as reviewed. `first` keeps a review that is already there, because one answer or comment is not a review of the whole document. */
export function recordReview(ctx: SpecContext, doc: ReviewedDoc, text: string, mode: 'whole' | 'first', now = new Date()): SpecContext {
    if (mode === 'first' && reviewOf(ctx, doc)) return ctx;
    return { ...ctx, reviews: { ...ctx.reviews, [doc]: { fingerprint: textHash(text), at: now.toISOString() } } };
}

/** The date of the review when the file no longer holds the reviewed text. Never for a finished spec, whose documents later work may edit. */
export function changedSinceReview(ctx: SpecContext | null | undefined, name: string | undefined, filePath: string): string | undefined {
    const review = reviewOf(ctx, reviewedDocOf(name));
    if (!review || !isStalenessRelevant(ctx?.status)) return undefined;
    try {
        return textHash(fs.readFileSync(filePath, 'utf-8')) === review.fingerprint ? undefined : review.at;
    } catch {
        return undefined;
    }
}
