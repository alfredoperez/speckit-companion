/** What a person's result on a verify.md step changes: the document, the record, and the request that sends the failed ones. */
import type { SpecContext } from '../contract/specContext';
import type { VerifyStep } from './markdown/ledger/reviewDocs';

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

/** The record's side of verify.md: one check per passed step, and how many steps still wait for a person. */
export function recordHandChecks(ctx: SpecContext, steps: VerifyStep[]): SpecContext {
    const prior = Array.isArray(ctx.verified) ? ctx.verified : [];
    const kept = prior.filter((v) => typeof v === 'string' || v.result !== HAND_RESULT);
    const passed = steps.filter((s) => s.state === 'pass');
    const open = steps.filter((s) => s.state === '' || s.state === 'fail').length;
    return {
        ...ctx,
        verified: [...kept, ...passed.map((s) => ({ what: s.doText, result: HAND_RESULT }))],
        last_action: open
            ? `Waits for a person's check: ${open} of ${steps.length} steps in verify.md are open`
            : `Checked by hand: ${passed.length} of ${steps.length} steps passed`,
    };
}

/** What "Fix failed steps" sends, or null when no step failed. */
export function failedStepsPrompt(target: string, steps: VerifyStep[]): string | null {
    const failed = steps.filter((s) => s.state === 'fail');
    if (!failed.length) return null;
    const rows = failed.map((s) => `- Step ${s.n}: ${s.doText}${s.see ? ` Expected: ${s.see}` : ''} What happened: ${s.note}`);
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
