import { escapeHtml, parseInline } from 'speckit-viewer/core/markdown/inline';
import { levelBars, statusDot, type Status } from 'speckit-viewer/core/markdown/ledger/primitives';
import { BUG_CHECK_RESULTS, BUG_FIX_STATUSES, BUG_SEVERITIES, BUG_TEST_RESULTS, BUG_VERDICTS } from '../bugs/bugValues';
import { IDEA_RATINGS, IDEA_VERDICTS } from '../ideas/ideaValues';
import { statedValue } from './reportValues';

const LEVELS = ['low', 'medium', 'high'] as const;
const APPETITES = ['small', 'medium', 'large'] as const;

interface Scale<T extends string> {
    values: readonly T[];
    mark: (value: T) => string;
}

const dots = <T extends string>(values: readonly T[], marks: Record<T, Status>): Scale<T> => ({ values, mark: value => statusDot(marks[value]) });
const bars = <T extends string>(values: readonly T[], smallestFirst: readonly T[], alarm?: T): Scale<T> => ({
    values,
    mark: value => levelBars(smallestFirst.indexOf(value) + 1, values.length, value === alarm),
});

/** The fixed lists the reports draw from. A size is level bars, an outcome is a dot; green only for a good outcome. */
export const SCALES = {
    bugVerdict: dots(BUG_VERDICTS, { valid: 'neutral', 'likely valid, needs reproduction': 'warn', invalid: 'todo' }),
    severity: bars(BUG_SEVERITIES, [...BUG_SEVERITIES].reverse(), 'critical'),
    fixStatus: dots(BUG_FIX_STATUSES, { applied: 'done', partial: 'warn', 'not-applied': 'todo' }),
    testResult: dots(BUG_TEST_RESULTS, { verified: 'done', partial: 'warn', failed: 'fail' }),
    check: dots(BUG_CHECK_RESULTS, { pass: 'done', fail: 'fail', skipped: 'todo', 'not-run': 'todo' }),
    ideaVerdict: dots(IDEA_VERDICTS, { go: 'done', 'needs-clarification': 'warn', kill: 'neutral' }),
    rating: dots(IDEA_RATINGS, { strong: 'done', adequate: 'neutral', weak: 'warn', unknown: 'todo' }),
    confidence: bars(LEVELS, LEVELS),
    appetite: bars(APPETITES, APPETITES),
} as const;

export type ScaleName = keyof typeof SCALES;

const capitalised = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

/** A value from a fixed list as its mark and word, with whatever the document wrote after it. A value not on the list keeps the document's words and has no mark. */
export function scaleWord(name: ScaleName, raw: string, noun = ''): { html: string; rest: string } {
    const scale = SCALES[name] as Scale<string>;
    const stated = statedValue(scale.values, raw);
    const word = stated ? escapeHtml(capitalised(stated.value).replace(/-/g, ' ') + noun) : parseInline(capitalised(raw), false);
    return { html: `<span class="rp-scale">${stated ? scale.mark(stated.value) : ''}<span>${word}</span></span>`, rest: stated?.rest ?? '' };
}

export const plainWord = (raw: string): string => `<span class="rp-scale"><span>${parseInline(capitalised(raw), false)}</span></span>`;
