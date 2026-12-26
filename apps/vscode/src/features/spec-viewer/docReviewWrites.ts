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

const HAND_RESULT = 'passed by hand';

interface HandStep { n: number; what: string; see: string; passed: boolean; failure: string; skipped: boolean }

/** Each step of verify.md with what a person marked it. */
export function readHandSteps(text: string): HandStep[] {
    const lines = text.split(/\r?\n/);
    const steps: HandStep[] = [];
    let inFence = false;
    lines.forEach((line, i) => {
        if (FENCE.test(line)) { inFence = !inFence; return; }
        const m = inFence ? null : line.match(STEP);
        if (!m) return;
        const [what = '', inline] = line.slice(m[0].length).split('**See:**');
        const see = inline ?? lines[i + 1]?.match(/^\s+\*\*See:\*\*(.+)$/)?.[1] ?? '';
        steps.push({ n: steps.length + 1, what: oneLine(what), see: oneLine(see), passed: m[2] !== ' ', failure: '', skipped: false });
    });
    for (const [heading, key] of [[FAILED_HEADING, 'failure'], [SKIPPED_HEADING, 'skipped']] as const) {
        const at = lines.findIndex((l) => heading.test(l));
        if (at < 0) continue;
        const section = lines.slice(at + 1, sectionEnd(lines, at));
        for (const step of steps) {
            const own = entryFor(step.n);
            const entry = section.find((l) => own.test(l));
            if (!entry) continue;
            if (key === 'failure') step.failure = oneLine(entry.replace(own, '').replace(/^\*+/, '')) || 'No note';
            else step.skipped = true;
        }
    }
    return steps;
}

/** The record's side of verify.md: one check per passed step, and how many steps still wait for a person. */
export function recordHandChecks(ctx: SpecContext, steps: HandStep[]): SpecContext {
    const whats = new Set(steps.map((s) => s.what));
    const prior = Array.isArray(ctx.verified) ? ctx.verified : [];
    const kept = prior.filter((v) => typeof v === 'string' || v.result !== HAND_RESULT || !whats.has(v.what));
    const passed = steps.filter((s) => s.passed && !s.failure);
    const open = steps.filter((s) => s.failure || (!s.passed && !s.skipped)).length;
    return {
        ...ctx,
        verified: [...kept, ...passed.map((s) => ({ what: s.what, result: HAND_RESULT }))],
        last_action: open
            ? `Waits for a person's check: ${open} of ${steps.length} steps in verify.md are open`
            : `Checked by hand: ${passed.length} of ${steps.length} steps passed`,
    };
}

/** What "Fix failed steps" sends, or null when no step failed. */
export function failedStepsPrompt(target: string, steps: HandStep[]): string | null {
    const failed = steps.filter((s) => s.failure);
    if (!failed.length) return null;
    const rows = failed.map((s) => `- Step ${s.n}: ${s.what}${s.see ? ` Expected: ${s.see}` : ''} What happened: ${s.failure}`);
    return `A person checked this spec by hand, and these steps of ${target} failed. Find the cause of each in the code and fix it, with a test where one can catch it. Leave ${target} as it is: the person checks each step again and marks it.\n\n${rows.join('\n')}`;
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
