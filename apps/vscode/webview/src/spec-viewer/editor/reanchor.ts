/**
 * Pure re-anchoring logic for restoring persisted review comments (R002, R003).
 *
 * Kept free of DOM / preact imports so it is unit-testable in a node
 * environment. `restoreComments.ts` adapts the live DOM into `RenderedLine[]`
 * and feeds it here.
 */
import type { ReviewComment } from '../types';

/**
 * A rendered source line: its 1-based `data-line` number, trimmed text content,
 * and `index` — its position in DOM order. The caller resolves back to the exact
 * element by `index`, not by re-querying `data-line`, because component lists
 * (scenarios, uncovered files) reuse list-local `data-line` values, so a global
 * `.line[data-line="N"]` lookup is not unique.
 */
export interface RenderedLine {
    index: number;
    line: number;
    /** Last source line of a paragraph joined from several; absent on a one-line element. */
    endLine?: number;
    content: string;
    /** The requirement, criterion or task the line draws. */
    id?: string;
}

/** Source text as it reads once rendered: emphasis and code marks gone, a link reduced to its label. */
function plainText(source: string): string {
    return source.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*_]/g, '').trim();
}

export function firstNonEmptyLine(block: string): string {
    return (block.split('\n').find(l => l.trim()) || '').trim();
}

/** The words alone: a page draws a source line without its bullet, its box and its marks. */
const wordsOf = (text: string): string => plainText(text.replace(/\[[ xX]\]/, '')).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Whether a drawn line holds the source line's text. It may lack the line's id or carry a short tag the page adds. */
function holds(content: string, source: string): boolean {
    const [drawn, written] = [wordsOf(content), wordsOf(source)];
    const [short, long] = drawn.length < written.length ? [drawn, written] : [written, drawn];
    return short !== '' && ` ${long} `.includes(` ${short} `) && short.length >= long.length * 0.6;
}

/** The id a source line opens with, as in "- **FR-003**: …" or "- [ ] **T012** …". */
const idOf = (source: string): string | undefined => /^[-*+\s]*(?:\[[ xX]\]\s*)?\**([A-Z]{1,4}-?\d+)\b/.exec(source)?.[1];

/**
 * Returns the rendered line to anchor a restored comment to, or null when
 * nothing matches (the comment stays Activity-only). Precedence: the stored
 * line while it holds the stored text → the row with the stored id → any line
 * holding the stored block's first line → the joined paragraph holding the
 * stored line → the stored line if it still exists, which is the one Refine
 * sends → the first line under the stored heading.
 */
export function resolveAnchorLine(c: ReviewComment, lines: RenderedLine[]): RenderedLine | null {
    const firstLine = firstNonEmptyLine(c.anchor.blockText);
    const block = c.anchor.blockText.split('\n').map(l => l.trim()).filter(Boolean);
    const id = idOf(firstLine);
    const stored = lines.filter(l => l.line === c.anchor.line);

    const byText = stored.find(l => block.includes(l.content))
        ?? stored.find(l => (id && l.id ? l.id === id : block.some(source => holds(l.content, source))))
        ?? (id ? lines.find(l => l.id === id) : undefined)
        ?? (firstLine ? lines.find(l => l.content === firstLine) ?? lines.find(l => holds(l.content, firstLine)) : undefined);
    if (byText) return byText;

    const joined = lines.find(l => l.endLine !== undefined && l.line <= c.anchor.line && c.anchor.line <= l.endLine);
    if (joined && (!firstLine || joined.content.includes(plainText(firstLine)))) return joined;

    if (stored[0]) return stored[0];

    if (c.anchor.heading) {
        const headingIdx = lines.findIndex(l => l.content === c.anchor.heading);
        if (headingIdx >= 0) return lines[headingIdx + 1] ?? lines[headingIdx] ?? null;
    }
    return null;
}
