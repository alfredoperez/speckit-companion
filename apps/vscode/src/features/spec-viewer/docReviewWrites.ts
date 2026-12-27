import type { DecisionEntry, ReviewComment, SpecContext } from '../../core/types/specContext';
import { extractBlock } from './extractBlock';

/** A decision with the same id is replaced and its old answer kept in `earlier`; the same answer again only takes the new date. */
export function recordDecision(ctx: SpecContext, entry: DecisionEntry): SpecContext {
    const prior = Array.isArray(ctx.decisions) ? ctx.decisions : [];
    const at = prior.findIndex((d) => typeof d === 'object' && d !== null && d.id === entry.id);
    if (at < 0) return { ...ctx, decisions: [...prior, entry] };
    const stored = prior[at] as DecisionEntry;
    const next = [...prior];
    if (stored.decision.trim() === entry.decision.trim()) {
        next[at] = { ...stored, ...entry };
        return { ...ctx, decisions: next };
    }
    const earlier = Array.isArray(stored.earlier) ? stored.earlier.filter((e) => typeof e === 'object' && e !== null) : [];
    const previous = { decision: stored.decision, ...(stored.by ? { by: stored.by } : {}), ...(stored.at ? { at: stored.at } : {}) };
    next[at] = { ...entry, earlier: [...earlier, previous] };
    return { ...ctx, decisions: next };
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The decision text for a Keep on a review row. */
export function keptDecisionText(content: string): string {
    return `Kept: ${oneLine(content)}`;
}

/** The review comment an Overrule or an Answer becomes, anchored on the row's line on disk. Null when the line is gone. */
export function reviewRowComment(
    reviewId: string,
    doc: string,
    choice: 'overrule' | 'answer',
    text: string,
    sourceLines: string[],
    lineNum: number,
    now = new Date(),
): ReviewComment | null {
    const line = sourceLines[lineNum - 1];
    if (line === undefined || !line.trim()) return null;
    return {
        id: `${reviewId}-${now.getTime().toString(36)}`,
        doc,
        anchor: { heading: extractBlock(sourceLines, lineNum)?.heading ?? null, blockText: line, line: lineNum },
        comment: `${choice === 'overrule' ? 'Overrule' : 'Answer'}: ${oneLine(text)}`,
        status: 'pending',
        createdAt: now.toISOString(),
    };
}

/** Swaps the row's pending review comment for `next`, or only drops it; applied ones stay as history. */
export function setReviewRowComment(ctx: SpecContext, reviewId: string, next: ReviewComment | null): SpecContext {
    const prior = Array.isArray(ctx.reviewComments) ? ctx.reviewComments : [];
    const kept = prior.filter((c) => !(c.status === 'pending' && c.id.startsWith(`${reviewId}-`)));
    if (!next && kept.length === prior.length) return ctx;
    return { ...ctx, reviewComments: next ? [...kept, next] : kept };
}

export function pickDecisionText(option: string, name: string): string {
    return `Option ${option}: ${name.replace(/\s+/g, ' ').trim()}`;
}
