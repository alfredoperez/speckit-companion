/**
 * What the review parts' choices write: a Pass or Fail into verify.md, and a pick or a
 * review choice as a decision in `.spec-context.json`. Pure, so the handlers only read and write.
 */

import type { DecisionEntry, SpecContext } from '../../core/types/specContext';

const STEP = /^(\s*[-*][ \t]+)\[([ xX])\]([ \t]+\*\*Do:\*\*)/;
const FAILED_HEADING = /^#{2,3}[ \t]+What did not work\b/i;
const ANY_HEADING = /^#{1,6}[ \t]/;
const PLACEHOLDER = /^\s*_?\(leave empty\b/i;
const FENCE = /^\s*(```|~~~)/;

const entryFor = (step: number) => new RegExp(`^\\s*[-*][ \\t]+\\*{0,2}Step\\s+${step}\\*{0,2}\\s*[:.—–-]?`, 'i');

/** Ticks, unticks and notes a verify.md step. Null when the line is not that step, so nothing is written. */
export function applyVerifyResult(text: string, step: number, result: 'pass' | 'fail' | 'none', lineNum: number, note = ''): string | null {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/);
    const at = lineNum - 1;
    if (!STEP.test(lines[at] ?? '') || stepIndexAt(lines, at) !== step) return null;
    lines[at] = lines[at]!.replace(STEP, (_m, lead, _box, rest) => `${lead}[${result === 'pass' ? 'x' : ' '}]${rest}`);

    let heading = lines.findIndex((l) => FAILED_HEADING.test(l));
    if (heading >= 0) {
        const own = entryFor(step);
        for (let i = sectionEnd(lines, heading) - 1; i > heading; i--) if (own.test(lines[i]!)) lines.splice(i, 1);
    }
    if (result === 'fail') {
        if (heading < 0) {
            while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
            lines.push('', '## What did not work', '');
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

/** Stores a decision the way the capture script does: one with the same id takes its place and keeps the old answer in `earlier`. */
export function recordDecision(ctx: SpecContext, entry: DecisionEntry): SpecContext {
    const prior = Array.isArray(ctx.decisions) ? ctx.decisions : [];
    const at = prior.findIndex((d) => typeof d === 'object' && d !== null && d.id === entry.id);
    if (at < 0) return { ...ctx, decisions: [...prior, entry] };
    const stored = prior[at] as DecisionEntry;
    if (stored.decision.trim() === entry.decision.trim()) return ctx;
    const earlier = Array.isArray(stored.earlier) ? stored.earlier.filter((e) => typeof e === 'object' && e !== null) : [];
    const previous = { decision: stored.decision, ...(stored.by ? { by: stored.by } : {}), ...(stored.at ? { at: stored.at } : {}) };
    const next = [...prior];
    next[at] = { ...entry, earlier: [...earlier, previous] };
    return { ...ctx, decisions: next };
}

const FIELD_LABEL: Record<string, string> = {
    problem: 'Problem',
    unknown: 'Biggest unknown',
    assumption: 'Check this assumption',
    decide: 'Decide',
    risky: 'Riskiest file',
    mustnot: 'Must not break',
};

const VERB: Record<string, string> = { keep: 'Kept', overrule: 'Overruled', answer: 'Answered' };

/** The decision text for a review choice: the verb and field first, so the viewer can read it back. */
export function reviewDecisionText(field: string, choice: string, content: string, answer?: string): string {
    const said = choice === 'answer' ? (answer ?? '') : content;
    return `${VERB[choice] ?? choice}: ${FIELD_LABEL[field] ?? field} — ${said.replace(/\s+/g, ' ').trim()}`;
}

export function pickDecisionText(option: string, name: string): string {
    return `Option ${option}: ${name.replace(/\s+/g, ' ').trim()}`;
}
