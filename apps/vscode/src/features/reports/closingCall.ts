import { inline } from './reportInline';

const BOLD_OPENING = /^\*\*[^*]*[^*\s](?:[.!?]\*\*|\*\*[.!?])(?=\s|$)/;
const ABBREVIATION = /(?:^|[^a-z])(?:e\.g|i\.e|vs|etc)$/i;
const SENTENCE_START = /^\s+["'(\[*_]*(?:[A-Z]|`)/;
const BLOCK_START = /^\s*(?:[-*+]\s|\d+[.)]\s|`{3,}|~{3,}|[<>|]|#{1,6}\s|-{3,}\s*(?:\n|$))/;

/** The bold sentence a paragraph opens with, such as "**Go.**", as written. */
export const boldOpening = (text: string): string => BOLD_OPENING.exec(text)?.[0] ?? '';

function sentenceEnd(paragraph: string): number {
    for (let i = 0; i < paragraph.length; i++) {
        const ch = paragraph[i];
        // Code, brackets and emphasis are read whole: a stop inside one ends no sentence.
        const open = ch === '[' ? ch : /^(?:`|\*{1,3}|__|~~)(?=\S)/.exec(paragraph.slice(i, i + 4))?.[0];
        const close = open ? paragraph.indexOf(open === '[' ? ']' : open, i + open.length) : -1;
        if (open && close > 0) {
            i = close + open.length - 1;
        } else if (ch === '.' || ch === '!' || ch === '?') {
            const abbreviated = ch === '.' && ABBREVIATION.test(paragraph.slice(Math.max(0, i - 5), i));
            if (!abbreviated && SENTENCE_START.test(paragraph.slice(i + 1, i + 40))) return i + 1;
        }
    }
    return paragraph.length;
}

/** A closing section as its first sentence and the rest, both as written. No call when it opens with a list, a quote or code. */
export function splitCall(prose: string): { call?: string; reason?: string } {
    const text = prose.trim();
    if (!text || BLOCK_START.test(text)) return { reason: text || undefined };
    const lines = text.split('\n');
    const after = lines.findIndex((line, index) => index > 0 && (!line.trim() || BLOCK_START.test(line) || line.startsWith('**') || / {2}$/.test(lines[index - 1])));
    const paragraph = after < 0 ? text : lines.slice(0, after).join('\n');
    const end = boldOpening(text).length || sentenceEnd(paragraph);
    return { call: text.slice(0, end).replace(/\s+/g, ' ').trim(), reason: text.slice(end).trim() || undefined };
}

/** A report's closing section with its call set apart from the reason. */
export function closingCallHtml(body: string): string | undefined {
    const { call, reason } = splitCall(body);
    return call && [`<p class="rp-lead">${inline(call)}</p>`, '', reason ?? ''].join('\n');
}
