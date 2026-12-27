/**
 * Ledger refs: turns ids in rendered prose into chips. The DOM pass that points
 * each at its document, or makes it plain text, lives with the view.
 */

import { idChip } from './primitives';

const ID_IN_PROSE = /(?<![\w./#-])(\(?)(?:(spec|plan|tasks|research|data-model|quickstart)\.md\s+)?\b(FR-\d{3}|SC-\d{3}|US-?\d{1,3}|T\d{3,4}|R\d{1,3}|D\d{1,3})\b(?![\w-])([).,;:]*)/g;
const PROTECTED = /(<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>|\x00CODE\d+\x00)/;

/** Chips for every id in already-escaped inline HTML; tags, links and stashed code are left alone. */
export function linkifyIds(html: string): string {
    return html
        .split(PROTECTED)
        .map((part, i) => (i % 2 === 1 ? part : part.replace(ID_IN_PROSE, (_m, before: string, doc: string | undefined, id: string, after: string) => {
            const chip = idChip(id, { doc });
            // A chip is a box, so the line could break between it and its bracket or full stop.
            return before || after ? `<span class="lg-keep">${before}${chip}${after}</span>` : chip;
        })))
        .join('');
}

/** The row anchors a drawn document holds. */
export function anchorsIn(html: string): string[] {
    return [...html.matchAll(/\bid="(ref-[a-z0-9-]+)"/g)].map((m) => m[1]!);
}

/** The document that defines an id, or undefined for a decision, which research or the plan may hold. */
export function homeOf(id: string): 'spec' | 'tasks' | undefined {
    if (/^(FR|SC|US)/i.test(id)) return 'spec';
    return /^T\d/i.test(id) ? 'tasks' : undefined;
}
