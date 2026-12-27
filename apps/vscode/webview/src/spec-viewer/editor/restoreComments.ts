/**
 * SpecKit Companion — Restore persisted review comments on open.
 *
 * Re-renders the current document's comments inline — pending ones live, applied
 * ones as a quiet record of what was already asked — by re-anchoring each to the
 * freshly rendered DOM. Anchoring is best-effort and never drops a comment:
 *   1. the stored line, while it holds the stored text;
 *   2. else the row with the stored id, such as FR-003;
 *   3. else any line holding the stored block's first line (handles drift);
 *   4. else the joined paragraph whose source lines hold the stored line;
 *   5. else the stored line element if it still exists;
 *   6. else the first line under the stored nearest-heading.
 * A comment that matches nothing inline stays available in the Activity list.
 */

import type { ReviewComment } from '../types';
import { viewerState } from '../signals';
import { addRestoredRefinement } from './refinements';
import { currentDoc } from './currentDoc';
import { resolveAnchorLine, type RenderedLine } from './reanchor';
import { markStruckRows } from './callsStrike';

/** A drawn row, such as a requirement, has no `.line-content`: its text is all it holds but the comment parts. */
function contentText(el: Element): string {
    const parts = Array.from(el.children).filter(child => !child.matches('.line-add-btn, .line-comment-slot'));
    return (el.querySelector('.line-content') ?? { textContent: parts.map(part => part.textContent).join(' ') }).textContent?.trim() || '';
}

/** The id of the row itself, never of a row nested in it. */
function idOf(el: Element): string | undefined {
    const row = el.matches('[data-ref-target]') ? el as HTMLElement : el.querySelector<HTMLElement>('[data-ref-target]');
    return row?.closest('.line') === el ? row.dataset.refTarget : undefined;
}

/** Snapshot the rendered line elements once so anchoring is O(lines), not O(lines·comments). */
function renderedElements(): HTMLElement[] {
    return Array.from(document.querySelectorAll('.line')) as HTMLElement[];
}

export function toRenderedLines(els: HTMLElement[]): RenderedLine[] {
    return els.map((el, index) => ({
        index,
        line: Number(el.getAttribute('data-line')),
        endLine: el.hasAttribute('data-line-end') ? Number(el.getAttribute('data-line-end')) : undefined,
        content: contentText(el),
        id: idOf(el),
    }));
}

/**
 * Best-effort element to anchor a restored comment to, given the element
 * snapshot. Mounts by the resolved line's DOM `index`, not by re-querying
 * `data-line` — component lists reuse list-local `data-line` values, so a global
 * `.line[data-line="N"]` lookup could mount onto the wrong element.
 */
function anchorElement(c: ReviewComment, els: HTMLElement[], rendered: RenderedLine[]): HTMLElement | null {
    const target = resolveAnchorLine(c, rendered);
    if (target === null) return null;
    return els[target.index] ?? null;
}

/**
 * Restore the current document's comments inline. Safe to call after every
 * markdown render and on document switch — `addRestoredRefinement` is idempotent
 * per comment id.
 */
export function restoreComments(): void {
    mountComments();
    markStruckRows();
}

function mountComments(): void {
    const comments = viewerState.value?.reviewComments;
    if (!comments || comments.length === 0) return;
    const doc = currentDoc();
    if (!doc) return;

    const els = renderedElements();
    const rendered = toRenderedLines(els);
    for (const c of comments) {
        if (c.doc !== doc) continue;
        const el = anchorElement(c, els, rendered);
        if (el) addRestoredRefinement(c, el);
    }
}
