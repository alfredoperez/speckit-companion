const ABBREVIATION = /(?:^|[^a-z])(?:e\.g|i\.e|vs|etc)$/i;
const SENTENCE_START = /^\s+["'(\[*_]*(?:[A-Z]|`)/;

/** Where the first sentence of a paragraph ends. */
export function sentenceEnd(paragraph: string): number {
    let lettered = false;
    for (let i = 0; i < paragraph.length; i++) {
        const ch = paragraph[i];
        // Code, brackets and emphasis are read whole: a stop inside one ends no sentence.
        const open = ch === '[' ? ch : /^(?:`|\*{1,3}|__|~~)(?=\S)/.exec(paragraph.slice(i, i + 4))?.[0];
        const close = open ? paragraph.indexOf(open === '[' ? ']' : open, i + open.length) : -1;
        if (open && close > 0) {
            i = close + open.length - 1;
        } else if (ch === '.' || ch === '!' || ch === '?') {
            const before = paragraph.slice(Math.max(0, i - 5), i);
            // "Which store: A. Redis B. Postgres?" lists choices, it does not end at each letter.
            lettered ||= ch === '.' && /[:;]\s+[A-Z\d]$/.test(before);
            const abbreviated = ch === '.' && (ABBREVIATION.test(before) || (lettered && /\s[A-Z\d]$/.test(before)));
            if (!abbreviated && SENTENCE_START.test(paragraph.slice(i + 1, i + 40))) return i + 1;
        }
    }
    return paragraph.length;
}
