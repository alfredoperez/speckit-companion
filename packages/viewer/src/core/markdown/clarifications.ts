import { clarificationsIn } from '../clarificationsIn';
import { escapeHtml } from './inline';

const TAG_OR_MARKER = /<pre\b[\s\S]*?<\/pre>|<code\b[^>]*>[^<]*<\/code>|<[^>]+>|\[NEEDS CLARIFICATION:?\s*([^\]]*)\]/gi;

/** A marker that runs across a block boundary is not one question: leaving it as written keeps the markup whole. */
const BLOCK_TAG = /<\/?(?:p|div|li|ul|ol|h[1-6]|table|tr|td|th|pre|blockquote|button|section)\b/i;

let asked: string[] = [];
let marked = 0;

/** What stands in the Answer button's place once an answer is sent, until the document is rewritten. */
export const sentHtml = (answer: string): string =>
    `<span class="rp-question__sent" role="status">Sent. Waiting for the document to be updated.</span>` +
    `<span class="rp-question__reply">${escapeHtml(answer)}</span>`;

/** An open question: its text and an Answer button. `asked` is the question as the report file writes it, when the caller knows it. */
export function questionHtml(textHtml: string, asked?: string, index?: number): string {
    const known = asked === undefined ? `data-question="${index}"` : `data-asked="${escapeHtml(asked)}"`;
    return `<span class="rp-question" ${known}><span class="rp-question__text">${textHtml}</span>` +
        // The no-break space inside an unbroken span keeps the button on the line of the question's last word.
        `<span class="rp-question__act"><span class="rp-question__join">&nbsp;</span><button type="button" class="rp-question__answer" ${known}>Answer</button></span></span>`;
}

/** Turn each open question in rendered report HTML into the question and an Answer button. */
export function markClarifications(html: string): string {
    let index = 0;
    const out = html.replace(TAG_OR_MARKER, (match: string, question: string | undefined) => {
        if (question === undefined || question.trim() === '' || BLOCK_TAG.test(question)) return match;
        return questionHtml(question.trim(), undefined, index++);
    });
    marked = index;
    return out;
}

/** Remember the questions as the report file writes them, which is what the extension checks an answer against. */
export function rememberClarifications(markdown: string): void {
    asked = clarificationsIn(markdown);
}

/** The question as written in the file, when the file and the page agree on how many there are. */
export function writtenQuestion(index: number): string | undefined {
    return asked.length === marked ? asked[index] : undefined;
}
