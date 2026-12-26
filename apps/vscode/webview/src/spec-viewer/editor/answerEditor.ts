import { render, h } from 'preact';
import type { VSCodeApi } from '../types';
import { InlineEditor } from '../components/InlineEditor';
import { navState } from '../signals';
import { sentHtml, writtenQuestion } from 'speckit-viewer/core/markdown/clarifications';
import { questionKey } from '../../../../src/features/reports/asking';
import { closeInlineEditor, openInlineEditor } from './editorHost';

declare const vscode: VSCodeApi;

const HOLDS_ITS_OWN_SLOT = 'li, td, th, dd';
const SLOT_GOES_AFTER = 'p, blockquote, h1, h2, h3, h4, h5, h6, div';

function mountPoint(question: HTMLElement): HTMLElement {
    const container = document.createElement('div');
    const lineSlot = question.closest('.line')?.querySelector('.line-comment-slot');
    if (lineSlot) {
        lineSlot.appendChild(container);
        return container;
    }
    container.className = 'rp-answer-slot';
    const holder = question.closest(HOLDS_ITS_OWN_SLOT);
    if (holder) {
        holder.appendChild(container);
    } else {
        (question.closest(SLOT_GOES_AFTER) ?? question).after(container);
    }
    return container;
}

/** The question as the report file writes it. */
function askedBy(question: HTMLElement): string {
    return question.dataset.asked
        ?? writtenQuestion(parseInt(question.dataset.question ?? '', 10))
        ?? question.querySelector('.rp-question__text')?.textContent?.trim()
        ?? '';
}

/** The answer in the button's place, everywhere the page asks the same question. */
function markSent(key: string, answer: string): void {
    document.querySelectorAll<HTMLElement>('.rp-question').forEach(question => {
        const button = question.querySelector('.rp-question__act');
        if (!button || questionKey(askedBy(question)) !== key) return;
        button.remove();
        question.insertAdjacentHTML('beforeend', ` ${sentHtml(answer)}`);
    });
}

/** Show the answers already sent on a page just drawn. */
export function showSentAnswers(): void {
    for (const [key, answer] of Object.entries(navState.value?.report?.sent ?? {})) markSent(key, answer);
}

/** Open the answer box under an open question. A report is read-only, and this is the one thing it lets a reader send. */
export function showAnswerEditor(button: HTMLElement): void {
    const question = button.closest<HTMLElement>('.rp-question');
    const shown = navState.value?.currentDoc;
    // The Story draws the Test's checks, so a question there is the Test's.
    const reportDocument = shown === 'story' ? 'test' : shown;
    if (!question || !reportDocument) return;
    const asked = askedBy(question);
    if (!asked) return;

    closeInlineEditor();
    const container = mountPoint(question);

    render(h(InlineEditor, {
        mode: 'answer',
        lineNum: 0,
        lineType: 'paragraph',
        submitLabel: 'Send',
        onSubmit: (answer: string) => {
            vscode.postMessage({ type: 'reportAnswer', question: asked, answer, document: reportDocument });
            closeInlineEditor();
            markSent(questionKey(asked), answer);
        },
        onCancel: () => closeInlineEditor(),
        onContextAction: () => undefined,
    }), container);

    openInlineEditor(container, question);
}

let listening = false;

export function setupAnswerActions(): void {
    if (listening) return;
    listening = true;
    document.addEventListener('click', (e) => {
        if (!(e.target instanceof Element)) return;
        const button = e.target.closest<HTMLElement>('.rp-question__answer');
        if (button) showAnswerEditor(button);
    });
}
