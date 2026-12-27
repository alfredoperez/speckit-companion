import type { HandoffField } from './reportPageModel';
import { sentenceEnd } from './sentence';

/** Both labels, each where a line or a sentence starts. */
const SCOPE = /^(?:[-*]\s+)?\**in scope:?\**:?\s+(\S[\s\S]*?(?:[.;]\s|\n))[^\S\n]*(?:[-*]\s+)?\**out of scope\**:\**\s*(\S[\s\S]*)$/i;
const LISTED = /^\s*(?:[-*]|\d+[.)])\s|\n\s*(?:[-*]\s|\d+[.)]\s|\n)/;
const MARKER = /\[NEEDS CLARIFICATION:?\s*([^\]]*)\]/gi;

/** Questions written in one run, one a paragraph. What follows a question stays with it. */
function onePerLine(text: string): string {
    const lines: string[] = [];
    let rest = text.trim();
    while (rest) {
        const end = sentenceEnd(rest);
        const sentence = rest.slice(0, end).trim();
        rest = rest.slice(end).trim();
        if (lines.length && !sentence.endsWith('?')) lines[lines.length - 1] += ` ${sentence}`;
        else lines.push(sentence);
    }
    return lines.join('\n\n');
}

/** A handoff as its page shows it: what is in and out of scope as two rows, and carried questions one a line. */
export function handoffRows(fields: HandoffField[]): HandoffField[] {
    return fields.flatMap(({ term, text }) => {
        const scope = /\bscope\b/i.test(term) ? SCOPE.exec(text.trim()) : null;
        if (scope) return [{ term: 'In scope', text: scope[1]!.trim() }, { term: 'Out of scope', text: scope[2]! }];
        if (!/\bquestions?\b/i.test(term)) return [{ term, text }];
        // Carried forward on purpose, so a marker here reads as its question and offers no answer.
        const plain = text.replace(MARKER, '$1');
        return [{ term, text: LISTED.test(plain) ? plain : onePerLine(plain.replace(/\s+/g, ' ')) }];
    });
}
