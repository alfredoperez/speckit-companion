/** @jest-environment jsdom */
import { restoreDocControls, setupDocControls } from 'speckit-viewer/view/docControls';
import { restoreComments } from '../restoreComments';
import { clearAllRefinements, showInlineEditorForEdit } from '../refinements';
import { navState, pendingRefinements, viewerState } from '../../signals';
import type { ReviewComment } from '../../types';

const postMessage = jest.fn();
(globalThis as unknown as { vscode: unknown }).vscode = { postMessage };

function comment(over: Partial<ReviewComment> = {}): ReviewComment {
    return {
        id: 'c1',
        doc: 'spec',
        anchor: { heading: 'Requirements', blockText: 'the target line', line: 2 },
        comment: 'tighten wording',
        status: 'pending',
        createdAt: '2026-05-21T00:00:00.000Z',
        ...over,
    };
}

/** A rendered document: one `.line` per entry, each with the comment slot. */
function renderDocument(lines: string[]): void {
    document.body.innerHTML = `<div id="markdown-content">${lines
        .map(
            (text, i) =>
                `<div class="line" data-line="${i + 1}"><div class="line-content">${text}</div><div class="line-comment-slot"></div></div>`,
        )
        .join('')}</div>`;
}

function annotations(): HTMLElement[] {
    return Array.from(document.querySelectorAll('.inline-comment'));
}

beforeEach(() => {
    postMessage.mockClear();
    clearAllRefinements();
    document.body.innerHTML = '';
    document.body.dataset.specStatus = 'specified';
    navState.value = { currentDoc: 'spec' } as never;
    viewerState.value = null;
});

describe('restoreComments', () => {
    it('remounts a pending comment on its line and counts it as pending', () => {
        renderDocument(['intro', 'the target line', 'outro']);
        viewerState.value = { reviewComments: [comment()] } as never;

        restoreComments();

        const line = document.querySelector('.line[data-line="2"]') as HTMLElement;
        expect(line.querySelector('.inline-comment')).not.toBeNull();
        expect(line.classList.contains('has-refinement')).toBe(true);
        expect(pendingRefinements.value.map(r => r.id)).toEqual(['c1']);
    });

    it('opens the folds around a pending comment once, and leaves them as the reader set them after a live update', () => {
        setupDocControls();
        const draw = (status: ReviewComment['status']) => {
            clearAllRefinements();
            renderDocument(['intro', 'the target line', 'outro']);
            const root = document.getElementById('markdown-content')!;
            root.innerHTML = `<details><summary>Phase</summary><details><summary>Wave</summary>${root.innerHTML}</details></details>`;
            restoreDocControls(root, 'spec');
            viewerState.value = { reviewComments: [comment({ id: 'folded', status })] } as never;
            restoreComments();
            return Array.from(document.querySelectorAll('details'), fold => fold.open);
        };
        expect(draw('applied')).toEqual([false, false]);
        expect(draw('pending')).toEqual([true, true]);
        expect(draw('pending')).toEqual([true, true]);
        document.querySelector('summary')!.click();
        expect(draw('pending')).toEqual([false, true]);
    });

    it('remounts an applied comment on its line but leaves the Refine count at zero', () => {
        renderDocument(['intro', 'the target line', 'outro']);
        viewerState.value = { reviewComments: [comment({ status: 'applied' })] } as never;

        restoreComments();

        expect(annotations()).toHaveLength(1);
        expect(annotations()[0].className).toContain('inline-comment--applied');
        expect(pendingRefinements.value).toEqual([]);
    });

    it('restores pending and applied comments together, counting only the pending one', () => {
        renderDocument(['intro', 'the target line', 'another line']);
        viewerState.value = {
            reviewComments: [
                comment({ id: 'c1', status: 'pending' }),
                comment({
                    id: 'c2',
                    status: 'applied',
                    anchor: { heading: null, blockText: 'another line', line: 3 },
                }),
            ],
        } as never;

        restoreComments();

        expect(annotations()).toHaveLength(2);
        expect(pendingRefinements.value.map(r => r.id)).toEqual(['c1']);
    });

    it('re-anchors a comment whose line has drifted, rather than dropping it', () => {
        // The comment was written against line 2; the source gained a line since.
        renderDocument(['intro', 'a new paragraph', 'the target line']);
        viewerState.value = { reviewComments: [comment()] } as never;

        restoreComments();

        const line = document.querySelector('.line[data-line="3"]') as HTMLElement;
        expect(line.querySelector('.inline-comment')).not.toBeNull();
    });

    it('edits a drifted comment against the line it now sits on, not its stored line', () => {
        renderDocument(['intro', 'a new paragraph', 'the target line']);
        viewerState.value = { reviewComments: [comment()] } as never;
        restoreComments();

        showInlineEditorForEdit('c1');

        const editor = document.querySelector('.line[data-line="3"] .inline-editor');
        expect(editor?.querySelector('.editor-header-target')?.textContent).toBe('Editing comment on line 3');
    });

    it('flips a mounted comment to applied when a refine run marks it, dropping it from the Refine count', () => {
        renderDocument(['intro', 'the target line']);
        viewerState.value = { reviewComments: [comment()] } as never;
        restoreComments();
        expect(pendingRefinements.value).toHaveLength(1);

        // The Activity panel's "Run refinement" dispatches without clearing the
        // mounted cards; the refreshed context is what must correct them.
        viewerState.value = { reviewComments: [comment({ status: 'applied' })] } as never;
        restoreComments();

        expect(annotations()).toHaveLength(1);
        expect(annotations()[0].className).toContain('inline-comment--applied');
        expect(pendingRefinements.value).toEqual([]);
    });

    it('refines only the comment whose Refine was pressed and leaves the other pending', async () => {
        renderDocument(['intro', 'the target line', 'another line']);
        viewerState.value = {
            reviewComments: [comment(), comment({ id: 'c2', anchor: { heading: null, blockText: 'another line', line: 3 } })],
        } as never;
        restoreComments();

        (document.querySelector('[data-line="2"] .comment-disclosure') as HTMLElement).click();
        await new Promise(resolve => setTimeout(resolve));
        (document.querySelector('[data-line="2"] .comment-action--refine') as HTMLElement).click();

        expect(postMessage.mock.calls).toEqual([[{ type: 'runDocRefinement', doc: 'spec', ids: ['c1'] }]]);
        expect(pendingRefinements.value.map(r => r.id)).toEqual(['c2']);
        expect(annotations().map(a => a.className)).toEqual([
            expect.stringContaining('inline-comment--applied'),
            expect.stringContaining('inline-comment--pending'),
        ]);
    });

    it('picks up a comment\'s revised text on the next restore', () => {
        renderDocument(['intro', 'the target line']);
        viewerState.value = { reviewComments: [comment()] } as never;
        restoreComments();

        viewerState.value = { reviewComments: [comment({ comment: 'revised wording' })] } as never;
        restoreComments();

        expect(annotations()).toHaveLength(1);
        expect(document.querySelector('.comment-text')?.textContent).toBe('revised wording');
        expect(pendingRefinements.value.map(r => r.comment)).toEqual(['revised wording']);
    });

    it('is idempotent — a re-render does not double-mount a comment', () => {
        renderDocument(['intro', 'the target line']);
        viewerState.value = { reviewComments: [comment()] } as never;

        restoreComments();
        restoreComments();

        expect(annotations()).toHaveLength(1);
        expect(pendingRefinements.value).toHaveLength(1);
    });

    it('leaves another document\'s comments alone', () => {
        renderDocument(['intro', 'the target line']);
        viewerState.value = { reviewComments: [comment({ doc: 'plan' })] } as never;

        restoreComments();

        expect(annotations()).toHaveLength(0);
    });

    it('restores a comment whose text is markup-like as literal text', () => {
        const hostile = '"><img src=x onerror="alert(1)">';
        renderDocument(['intro', 'the target line']);
        viewerState.value = { reviewComments: [comment({ comment: hostile })] } as never;

        restoreComments();

        expect(document.querySelector('.comment-text')?.textContent).toBe(hostile);
        expect(document.querySelector('img')).toBeNull();
    });
});
