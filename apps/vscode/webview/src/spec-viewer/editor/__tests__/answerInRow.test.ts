/** @jest-environment jsdom */
import { renderMarkdown } from 'speckit-viewer/core/markdown/index';
import { setupDocReview } from 'speckit-viewer/view/docReview';
import { setActionHandler } from 'speckit-viewer/view/host';
import { closeInlineEditor } from '../editorHost';
import { reopenAnswer, setupAnswerActions } from '../answerEditor';
import { navState } from '../../signals';

let state: object | undefined;
const postMessage = jest.fn();
(globalThis as unknown as { vscode: unknown }).vscode = { postMessage, getState: () => state, setState: (next: object) => { state = next; } };

const SPEC = ['# Spec', '', '## Review this first', '', '- **Biggest unknown:** Who owns a filter?', '- **Check this assumption:** Nobody shares.', ''].join('\n');
const VERIFY = ['# Verify by hand: Saved filters', '', '## Steps', '', '- [ ] **Do:** reload the board', '  **See:** the filter is on', ''].join('\n');

const show = (doc: string, markdown: string): void => {
    navState.value = { currentDoc: doc } as never;
    document.body.innerHTML = `<div id="markdown-content">${renderMarkdown(markdown)}</div>`;
};
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const box = () => document.querySelector<HTMLTextAreaElement>('.editor-textarea');
const type = (text: string): void => {
    box()!.value = text;
    box()!.dispatchEvent(new Event('input', { bubbles: true }));
};
const save = () => press('.editor-add');

beforeAll(() => {
    setActionHandler(postMessage);
    setupDocReview();
    setupAnswerActions();
});
beforeEach(() => {
    closeInlineEditor();
    state = undefined;
    postMessage.mockClear();
    delete document.body.dataset.readOnly;
});

it.each([
    ['[data-rf-choice="answer"]', 'spec', SPEC, { type: 'reviewChoice', field: 'unknown', choice: 'answer', text: 'The person' }],
    ['[data-rf-choice="overrule"]', 'spec', SPEC, { type: 'reviewChoice', field: 'assumption', choice: 'overrule', text: 'The person' }],
    ['[data-vc-result="fail"]', 'verify', VERIFY, { type: 'verifyResult', step: 1, result: 'fail', note: 'The person' }],
    ['[data-vc-result="skip"]', 'verify', VERIFY, { type: 'verifyResult', step: 1, result: 'skip', note: 'The person' }],
])('%s asks in its own row, and sends the words with the choice', (selector, doc, markdown, message) => {
    show(doc, markdown);
    press(selector);
    expect(postMessage).not.toHaveBeenCalled();
    expect(box()!.closest('.sk-rf-row, .sk-vc-row')).toBe(document.querySelector(selector)!.closest('.sk-rf-row, .sk-vc-row'));
    type('The person');
    save();
    expect(postMessage.mock.calls.map(([sent]) => sent)).toEqual([expect.objectContaining(message)]);
    expect(box()).toBeNull();
});

it('puts the row back when Escape closes the box', () => {
    show('verify', VERIFY);
    press('[data-vc-result="fail"]');
    expect(document.querySelector('[data-vc-result="fail"]')!.getAttribute('aria-pressed')).toBe('true');
    type('half');
    box()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(box()).toBeNull();
    expect(document.querySelector('[data-vc-result="fail"]')!.getAttribute('aria-pressed')).toBe('false');
    expect(postMessage).not.toHaveBeenCalled();
});

it('keeps the typed words when the page is drawn again, and only on the document they belong to', () => {
    show('spec', SPEC);
    press('[data-rf-choice="answer"]');
    type('The person, bec');
    show('plan', SPEC);
    reopenAnswer();
    expect(box()).toBeNull();
    show('spec', SPEC);
    reopenAnswer();
    expect(box()!.value).toBe('The person, bec');
});

it('opens nothing on a read-only page', () => {
    show('spec', SPEC);
    document.body.dataset.readOnly = 'true';
    press('[data-rf-choice="answer"]');
    expect(box()).toBeNull();
});

it('keeps the words of each box when another one opens', () => {
    show('spec', SPEC);
    press('[data-rf-choice="answer"]');
    type('The person');
    press('[data-rf-choice="overrule"]');
    type('They do share');
    press('[data-rf-choice="answer"]');
    expect(box()!.value).toBe('The person');
    press('[data-rf-choice="overrule"]');
    expect(box()!.value).toBe('They do share');
});

it('never shows words typed for one step under the step that took its place', () => {
    show('verify', VERIFY);
    press('[data-vc-result="fail"]');
    type('The filter is off');
    show('verify', VERIFY.replace('reload the board', 'open a card'));
    reopenAnswer();
    expect(box()).toBeNull();
    press('[data-vc-result="fail"]');
    expect(box()!.value).toBe('');
});

it('still has the words after a send, in case they were refused', () => {
    show('verify', VERIFY);
    press('[data-vc-result="fail"]');
    type('The filter is off');
    save();
    show('verify', VERIFY);
    reopenAnswer();
    expect(box()).toBeNull();
    press('[data-vc-result="fail"]');
    expect(box()!.value).toBe('The filter is off');
});

it('keeps the box and its words when the same button is pressed again', () => {
    show('verify', VERIFY);
    press('[data-vc-result="fail"]');
    type('The filter is off');
    press('[data-vc-result="fail"]');
    expect(box()!.value).toBe('The filter is off');
    expect(postMessage).not.toHaveBeenCalled();
});
