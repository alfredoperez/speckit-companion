import type { ViewerVerification } from '../contract';
import { formatElapsed } from './relativeTime';

/** `ran` is a check that was run with no pass or fail recorded; `reported` is the assistant's own account. */
export type CheckOutcome = 'failed' | 'passed' | 'ran' | 'reported';

export function checkOutcome(check: Pick<ViewerVerification, 'source' | 'exitCode'>): CheckOutcome {
    if (check.source !== 'derived') return 'reported';
    if (check.exitCode === undefined) return 'ran';
    return check.exitCode === 0 ? 'passed' : 'failed';
}

const ORDER: readonly CheckOutcome[] = ['failed', 'passed', 'ran', 'reported'];

export function checkCounts(checks: readonly ViewerVerification[]): Record<CheckOutcome, number> {
    const counts = { failed: 0, passed: 0, ran: 0, reported: 0 };
    for (const check of checks) counts[checkOutcome(check)]++;
    return counts;
}

/** "1 failed · 3 passed · 3 reported"; an outcome nothing has is left out. */
export function checksSummary(checks: readonly ViewerVerification[]): string {
    const counts = checkCounts(checks);
    return ORDER.filter(o => counts[o] > 0).map(o => `${counts[o]} ${o}`).join(' · ');
}

/** The lines a check printed, as the recorder kept them. */
export const outputLines = (result: string): string[] => result.split(' · ');

/** The test a failed check names in its output: a suite path, or a line its runner marked as failed. */
function failedTest(result: string | undefined): string | undefined {
    const marked = /^\s*(?:[●✕✗×]|FAIL(?:ED)?:?)\s+/;
    const line = outputLines(result ?? '').find(text => marked.test(text) || text.includes(' › '));
    return line?.replace(marked, '').trim();
}

/** The first thing a row says about a check that was run; undefined for a reported one. */
export function checkResultLine(check: ViewerVerification): { word: string; rest: string } | undefined {
    const seconds = check.durationSeconds;
    const took = seconds === undefined ? '' : formatElapsed(seconds * 1000);
    const test = failedTest(check.result);
    switch (checkOutcome(check)) {
        case 'failed': return { word: 'Failed', rest: `${took && ` after ${took}`}${test ? ` · ${test}` : ''}` };
        case 'passed': return { word: 'Passed', rest: took && ` in ${took}` };
        case 'ran': return { word: 'Ran', rest: check.result ? '' : ', result not recorded' };
        default: return undefined;
    }
}

// `/home/<word>` alone is as likely a web address as a folder, so it needs a path after it.
const HOME = /(?<![\w.-])(?:(?:[A-Za-z]:|\/[a-z])?\/Users\/[^/\\\s:'"]+|\/home\/[^/\\\s:'"]+(?=\/)|[A-Za-z]:\\Users\\(?:[^\\/:&'"\n]+(?=\\)|[^\\/\s:'"]+))/g;

/** A run record is committed and shared, so a path under someone's home folder starts at `~`. */
export function withoutHomeFolder(text: string): string {
    return text.replace(HOME, '~');
}
