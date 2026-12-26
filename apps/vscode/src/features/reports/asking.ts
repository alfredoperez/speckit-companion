import { clarificationsIn } from 'speckit-viewer/core/clarificationsIn';
import { sentenceEnd } from './sentence';

/** The questions the item's other documents still ask. */
export type AskedElsewhere = Array<{ label: string; questions: string[] }>;

/** Two documents ask the same question when its first sentence has the same words. */
export function questionKey(question: string): string {
    return question.slice(0, sentenceEnd(question)).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export const askedElsewhere = (kind: string, reports: Array<{ kind: string; label: string; text: string }>): AskedElsewhere =>
    reports.filter(report => report.kind !== kind).map(({ label, text }) => ({ label, questions: clarificationsIn(text) }));

/** "Also asked in Intake and Research", or nothing when no other document asks it. */
export function alsoAsked(question: string, elsewhere: AskedElsewhere): string {
    const key = questionKey(question);
    const labels = elsewhere.filter(({ questions }) => questions.some(other => questionKey(other) === key)).map(({ label }) => label);
    const last = labels.pop();
    if (!last) return '';
    return `Also asked in ${labels.length ? `${labels.join(', ')} and ${last}` : last}`;
}
