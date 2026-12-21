import type { DecisionEntry, ReviewComment, SpecContext } from '../../core/types/specContext';
import { extractBlock } from './extractBlock';

const STEP = /^(\s*[-*][ \t]+)\[([ xX])\]([ \t]+\*\*Do:\*\*)/;
const FAILED_HEADING = /^#{2,3}[ \t]+What did not work\b/i;
const SKIPPED_HEADING = /^#{2,3}[ \t]+Skipped[ \t]*$/i;
const ANY_HEADING = /^#{1,6}[ \t]/;
const PLACEHOLDER = /^\s*_?\(leave empty\b/i;
const FENCE = /^\s*(```|~~~)/;

const entryFor = (step: number) => new RegExp(`^\\s*[-*][ \\t]+\\*{0,2}Step\\s+${step}(?!\\d)\\*{0,2}\\s*[:.—–-]?`, 'i');

/** Ticks, unticks and notes a verify.md step: a failure under "What did not work", a skip under "Skipped". Null when the line is not that step, so nothing is written. */
export function applyVerifyResult(text: string, step: number, result: 'pass' | 'fail' | 'skip' | 'none', lineNum: number, note = ''): string | null {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/);
    const at = lineNum - 1;
    if (!STEP.test(lines[at] ?? '') || stepIndexAt(lines, at) !== step) return null;
    lines[at] = lines[at]!.replace(STEP, (_m, lead, _box, rest) => `${lead}[${result === 'pass' ? 'x' : ' '}]${rest}`);

    const own = entryFor(step);
    for (const section of [FAILED_HEADING, SKIPPED_HEADING]) {
        const h = lines.findIndex((l) => section.test(l));
        if (h >= 0) for (let i = sectionEnd(lines, h) - 1; i > h; i--) if (own.test(lines[i]!)) lines.splice(i, 1);
    }
    // An emptied Skipped section goes with its last entry; "What did not work" stays, since the template writes it.
    const skippedAt = lines.findIndex((l) => SKIPPED_HEADING.test(l));
    if (skippedAt >= 0 && result !== 'skip' && !lines.slice(skippedAt + 1, sectionEnd(lines, skippedAt)).some((l) => l.trim())) {
        lines.splice(skippedAt, sectionEnd(lines, skippedAt) - skippedAt);
        if (skippedAt > 0 && skippedAt < lines.length && !lines[skippedAt - 1]!.trim() && !lines[skippedAt]!.trim()) lines.splice(skippedAt - 1, 1);
    }
    if (result === 'fail' || result === 'skip') {
        const title = result === 'fail' ? 'What did not work' : 'Skipped';
        let heading = lines.findIndex((l) => (result === 'fail' ? FAILED_HEADING : SKIPPED_HEADING).test(l));
        if (heading < 0) {
            while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
            lines.push('', `## ${title}`, '');
            heading = lines.length - 2;
        }
        for (let i = sectionEnd(lines, heading) - 1; i > heading; i--) if (PLACEHOLDER.test(lines[i]!)) lines.splice(i, 1);
        let end = sectionEnd(lines, heading);
        while (end > heading + 1 && !lines[end - 1]!.trim()) end--;
        const entry = `- **Step ${step}:** ${note.replace(/\s+/g, ' ').trim()}`;
        const insert = end === heading + 1 ? ['', entry] : [entry];
        lines.splice(end, 0, ...insert);
        const after = end + insert.length;
        if (after < lines.length && lines[after]!.trim()) lines.splice(after, 0, '');
    }
    return lines.join(eol);
}

/** The step number (1-based) of the step line at `at`, counting steps outside code fences as the viewer does. */
function stepIndexAt(lines: string[], at: number): number {
    let n = 0;
    let inFence = false;
    for (let i = 0; i <= at; i++) {
        if (FENCE.test(lines[i]!)) { inFence = !inFence; continue; }
        if (!inFence && STEP.test(lines[i]!)) n++;
    }
    return n;
}

function sectionEnd(lines: string[], heading: number): number {
    let i = heading + 1;
    while (i < lines.length && !ANY_HEADING.test(lines[i]!)) i++;
    return i;
}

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
