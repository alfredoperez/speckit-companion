import { render, h } from 'preact';
import type { VSCodeApi } from '../types';
import { InlineEditor } from '../components/InlineEditor';
import { navState } from '../signals';
import { sentHtml, writtenQuestion } from 'speckit-viewer/core/markdown/clarifications';
import { questionKey } from '../../../../src/features/reports/asking';
import { isReviewField } from 'speckit-viewer/contract/viewer';
import { isReadOnly } from './readOnly';
import { closeInlineEditor, isInlineEditorGone, isInlineEditorOpen, openInlineEditor } from './editorHost';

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

/** The answer in the button's place, everywhere the page asks the same question. `again` leaves a way to answer once more. */
function markSent(key: string, answer: string, again = false): void {
    document.querySelectorAll<HTMLElement>('.rp-question').forEach(question => {
        const button = question.querySelector('.rp-question__answer');
        if (!button || questionKey(askedBy(question)) !== key) return;
        question.querySelectorAll('.rp-question__act, .rp-question__sent, .rp-question__reply').forEach(part => part.remove());
        question.insertAdjacentHTML('beforeend', ` ${sentHtml(answer)}`);
        if (!again) return;
        button.textContent = 'Answer again';
        question.querySelector('.rp-question__reply')?.append(' ', button);
    });
}

/** Show the answers already sent on a page just drawn. The assistant may have stopped before it wrote one down. */
export function showSentAnswers(): void {
    for (const [key, answer] of Object.entries(navState.value?.report?.sent ?? {})) markSent(key, answer, true);
}

/** One thing a person answers in words: where the box opens, what it asks and what happens with the answer. */
interface Asking {
    key: string;
    target: HTMLElement;
    mount: () => HTMLElement;
    placeholder?: string;
    submitLabel: string;
    send: (answer: string) => void;
}

/** Every button that needs the person's words. Fail and Skip clear a step already saved that way. */
const ASKS = '.rp-question__answer, [data-rf-choice="overrule"], [data-rf-choice="answer"], [data-rf-answer="own"], .sk-vc-row:not([data-state="fail"]) [data-vc-result="fail"], .sk-vc-row:not([data-state="skip"]) [data-vc-result="skip"]';

const inRow = (row: HTMLElement) => (): HTMLElement => {
    const container = document.createElement('div');
    container.className = 'sk-answer-slot';
    row.appendChild(container);
    return container;
};

const textOf = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function reportQuestion(button: HTMLElement): Asking | undefined {
    const question = button.closest<HTMLElement>('.rp-question');
    const shown = navState.value?.currentDoc;
    // The Story draws the Test's checks, so a question there is the Test's.
    const reportDocument = shown === 'story' ? 'test' : shown;
    const asked = question && askedBy(question);
    if (!question || !reportDocument || !asked) return undefined;
    return {
        key: `question ${questionKey(asked)}`,
        target: question,
        mount: () => mountPoint(question),
        submitLabel: 'Send',
        send: answer => {
            vscode.postMessage({ type: 'reportAnswer', question: asked, answer, document: reportDocument });
            markSent(questionKey(asked), answer);
        },
    };
}

function reviewRow(button: HTMLElement, row: HTMLElement): Asking | undefined {
    const asked = textOf(row.querySelector('.sk-rf-text'));
    if (button.dataset.rfAnswer === 'own') {
        return {
            key: `plan ${asked}`, target: row, mount: inRow(row), submitLabel: 'Send',
            send: answer => {
                row.querySelectorAll<HTMLButtonElement>('[data-rf-answer]:not([data-rf-answer="own"])').forEach(b => { b.disabled = true; });
                const sent = row.querySelector('.sk-rf-sent');
                if (sent) sent.textContent = `Sent: ${answer}. The plan step goes on from here.`;
                vscode.postMessage({ type: 'answerPlan', answer });
            },
        };
    }
    const { field } = row.dataset;
    const overrule = button.dataset.rfChoice === 'overrule';
    if (!isReviewField(field)) return undefined;
    return {
        key: `${field} ${button.dataset.rfChoice} ${asked}`, target: row, mount: inRow(row), submitLabel: 'Save',
        placeholder: overrule ? 'Why overrule this?' : undefined,
        send: text => vscode.postMessage({
            type: 'reviewChoice', field, choice: overrule ? 'overrule' : 'answer', text,
            lineNum: Number(row.dataset.line) || 0, lineContent: asked,
        }),
    };
}

function verifyRow(button: HTMLElement, row: HTMLElement): Asking {
    const step = Number(row.dataset.step) || 0;
    const result = button.dataset.vcResult === 'fail' ? 'fail' : 'skip';
    return {
        key: `step ${step} ${result} ${textOf(row.querySelector('.sk-vc-do'))}`, target: row, mount: inRow(row), submitLabel: 'Save',
        placeholder: result === 'fail' ? 'What did not work?' : 'Why skip this step?',
        send: note => vscode.postMessage({ type: 'verifyResult', step, result, note, lineNum: Number(row.dataset.line) || 0 }),
    };
}

function askingOf(button: HTMLElement): Asking | undefined {
    if (button.matches('.rp-question__answer')) return reportQuestion(button);
    const row = button.closest<HTMLElement>('.sk-rf-row, .sk-vc-row');
    if (!row) return undefined;
    return row.matches('.sk-vc-row') ? verifyRow(button, row) : reviewRow(button, row);
}

/** What a person typed, by the document and the thing it answers, and which box is open. Kept with the panel: a page loads again when its files change. */
interface Drafts { answerDrafts?: Record<string, string>; openAnswer?: string }

const readDrafts = (): Drafts => vscode.getState?.<Drafts>() ?? {};
const keepDrafts = (next: Drafts): void => vscode.setState?.({ ...readDrafts(), ...next });
const keepDraft = (id: string, text: string): void =>
    keepDrafts({ answerDrafts: { ...readDrafts().answerDrafts, [id]: text } });
const draftId = (key: string): string => `${navState.value?.currentDoc ?? ''}: ${key}`;

/** Open the box under what the button belongs to. A report is read-only, and its questions are the one thing it lets a reader send. */
export function showAnswerEditor(button: HTMLElement): void {
    const asking = askingOf(button);
    if (!asking) return;
    closeInlineEditor();

    const { target } = asking;
    const id = draftId(asking.key);
    keepDrafts({ openAnswer: id });

    const pressed = Array.from(target.querySelectorAll('[aria-pressed]')).map(b => [b, b.getAttribute('aria-pressed')!] as const);
    if (button.hasAttribute('aria-pressed')) pressed.forEach(([b]) => b.setAttribute('aria-pressed', String(b === button)));
    let sent = false;

    const container = asking.mount();
    render(h(InlineEditor, {
        mode: 'answer',
        lineNum: 0,
        lineType: 'paragraph',
        initialValue: readDrafts().answerDrafts?.[id] ?? '',
        placeholder: asking.placeholder,
        submitLabel: asking.submitLabel,
        onDraft: (typed: string) => keepDraft(id, typed),
        onSubmit: (answer: string) => {
            sent = true;
            closeInlineEditor();
            // The words stay as a draft, because the host can still refuse them.
            asking.send(answer);
            if (button.isConnected) button.focus();
        },
        onCancel: () => {
            closeInlineEditor();
            keepDraft(id, '');
            button.focus();
        },
        onContextAction: () => undefined,
    }), container);

    openInlineEditor(container, target, () => {
        if (!sent) pressed.forEach(([b, was]) => b.setAttribute('aria-pressed', was));
        // Closed by a click elsewhere: the words wait for the next press of the same button.
        keepDrafts({ openAnswer: undefined });
    });
}

/** Open the box again with its words after the page under it was drawn anew. */
export function reopenAnswer(): void {
    const { openAnswer } = readDrafts();
    if (!openAnswer || (isInlineEditorOpen() && !isInlineEditorGone())) return;
    const button = Array.from(document.querySelectorAll<HTMLElement>(ASKS)).find(b => {
        const asking = askingOf(b);
        return asking && draftId(asking.key) === openAnswer;
    });
    if (button) showAnswerEditor(button);
}

let listening = false;

export function setupAnswerActions(): void {
    if (listening) return;
    listening = true;
    // Before the page's own click handlers, which would record the choice without its words.
    document.addEventListener('click', (e) => {
        if (!(e.target instanceof Element)) return;
        const button = e.target.closest<HTMLElement>(ASKS);
        if (!button || (isReadOnly() && !button.matches('.rp-question__answer'))) return;
        e.stopPropagation();
        showAnswerEditor(button);
    }, true);
}
