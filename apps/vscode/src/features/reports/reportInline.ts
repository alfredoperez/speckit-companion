import { escapeHtml, parseInline } from 'speckit-viewer/core/markdown/inline';
import { questionHtml } from 'speckit-viewer/core/markdown/clarifications';

const MARKER_OR_CODE = /(`[^`]*`)|\[NEEDS CLARIFICATION:?\s*([^\]]*)\]/gi;

/**
 * A report's own text as HTML. An open question keeps the exact words the file asks it with,
 * because the answer is checked against the file and this HTML is no longer it.
 * `shown` is the part of a lone question to print, when the rest is printed elsewhere.
 */
export function inline(text: string, shown?: string): string {
    const questions: string[] = [];
    const held = text.replace(MARKER_OR_CODE, (match, _code, question: string | undefined) => {
        const asked = question?.replace(/\s+/g, ' ').trim();
        return asked ? `\u0001${questions.push(questionHtml(parseInline(shown ?? asked, false), asked)) - 1}\u0001` : match;
    });
    return parseInline(held, false).replace(/\u0001(\d+)\u0001/g, (_match, index) => questions[Number(index)] ?? '');
}

/** A command as written: every code span whole, never shortened to a file chip. */
export function commandText(command: string): string {
    return command.split(/(`[^`]+`)/).map(part => (/^`[^`]+`$/.test(part) ? `<code>${escapeHtml(part.slice(1, -1))}</code>` : inline(part))).join('');
}
