import { inline } from './reportInline';
import { sentenceEnd } from './sentence';

const BOLD_OPENING = /^\*\*[^*]*[^*\s](?:[.!?]\*\*|\*\*[.!?])(?=\s|$)/;
const BLOCK_START = /^\s*(?:[-*+]\s|\d+[.)]\s|`{3,}|~{3,}|[<>|]|#{1,6}\s|-{3,}\s*(?:\n|$))/;

/** The bold sentence a paragraph opens with, such as "**Go.**", as written. */
export const boldOpening = (text: string): string => BOLD_OPENING.exec(text)?.[0] ?? '';

/** A closing section as its first sentence and the rest, both as written. No call when it opens with a list, a quote or code. */
export function splitCall(prose: string): { call?: string; reason?: string } {
    const text = prose.trim();
    if (!text || BLOCK_START.test(text)) return { reason: text || undefined };
    const lines = text.split('\n');
    const after = lines.findIndex((line, index) => index > 0 && (!line.trim() || BLOCK_START.test(line) || line.startsWith('**') || / {2}$/.test(lines[index - 1]!)));
    const paragraph = after < 0 ? text : lines.slice(0, after).join('\n');
    const end = boldOpening(text).length || sentenceEnd(paragraph);
    return { call: text.slice(0, end).replace(/\s+/g, ' ').trim(), reason: text.slice(end).trim() || undefined };
}

/** A report's closing section with its call set apart from the reason. */
export function closingCallHtml(body: string): string | undefined {
    const { call, reason } = splitCall(body);
    return call && [`<p class="rp-lead">${inline(call)}</p>`, '', reason ?? ''].join('\n');
}
