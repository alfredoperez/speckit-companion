/** Clicks on a document's review parts: the page shows the choice at once, the host hears it through onAction and writes it down. */

import { effect } from '@preact/signals';
import type { ReviewComment, ViewerDecision } from '../contract/specContext';
import { isReviewField, reviewDecisionId, reviewedDocOf } from '../contract/viewer';
import { onAction } from './host';
import { markdownHtml, navState, viewerState } from './signals';

let wired = false;

/** A page the host marked read-only: it shows the saved choices, and nothing on it may write. */
export const isReadOnlyPage = (): boolean => document.body.dataset.readOnly === 'true';

const lineOf = (el: HTMLElement | null): number => Number(el?.dataset.line) || 0;
const textOf = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

const byData = (root: Element, key: string, value: string): HTMLElement | null =>
    Array.from(root.querySelectorAll<HTMLElement>(`[data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}]`)).find((el) => el.dataset[key] === value) ?? null;

function pressOnly(group: Element, pressed: HTMLElement | null): void {
    group.querySelectorAll<HTMLElement>('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', String(b === pressed)));
}

function onReviewChoice(button: HTMLElement): void {
    const row = button.closest<HTMLElement>('.sk-rf-row');
    const choice = button.dataset.rfChoice;
    const field = row?.dataset.field;
    if (!row || !isReviewField(field) || (choice !== 'keep' && choice !== 'overrule' && choice !== 'answer')) return;
    pressOnly(row, button);
    onAction({
        type: 'reviewChoice',
        field,
        choice,
        lineNum: lineOf(row),
        lineContent: textOf(row.querySelector('.sk-rf-text')),
    });
}

function onAnswerPlan(button: HTMLElement): void {
    if (button.dataset.rfAnswer === 'own') return onAction({ type: 'answerPlan' });
    const answer = textOf(button);
    const row = button.closest<HTMLElement>('.sk-rf-row');
    button.classList.add('is-sent');
    // Own words stay open, for an answer that never reached the plan step.
    row?.querySelectorAll<HTMLButtonElement>('[data-rf-answer]:not([data-rf-answer="own"])').forEach((b) => { b.disabled = true; });
    const sent = row?.querySelector('.sk-rf-sent');
    if (sent) sent.textContent = `Sent: ${answer}. The plan step goes on from here.`;
    onAction({ type: 'answerPlan', answer });
}

function closePicture(card: HTMLElement): void {
    const open = card.dataset.dcOpen;
    if (!open) return;
    const picture = card.querySelector<HTMLElement>('[data-dc-body] [data-dc-picture]');
    const thumb = byData(card, 'dcThumb', open);
    if (picture && thumb) thumb.prepend(picture);
    delete card.dataset.dcOpen;
}

function openPicture(card: HTMLElement, letter: string): void {
    const wasOpen = card.dataset.dcOpen;
    closePicture(card);
    if (wasOpen === letter) return;
    const picture = byData(card, 'dcThumb', letter)?.querySelector<HTMLElement>('[data-dc-picture]') ?? null;
    const body = card.querySelector<HTMLElement>('[data-dc-body]');
    const title = card.querySelector<HTMLElement>('[data-dc-title]');
    if (!picture || !body) return;
    const options = Array.from(card.querySelectorAll<HTMLElement>('.sk-dc-card'));
    options.forEach((o, i) => o.style.setProperty('--dc-order', String(i * 2)));
    const at = options.findIndex((o) => o.dataset.option === letter);
    card.style.setProperty('--dc-open-order', String(at * 2 + 1));
    body.append(picture);
    if (title) title.textContent = `Option ${letter} · ${textOf(options[at]?.querySelector('.sk-dc-name') ?? null)}`;
    card.dataset.dcOpen = letter;
}

function markPicked(card: Element, option: Element | null): void {
    card.querySelectorAll<HTMLElement>('.sk-dc-card').forEach((o) => {
        const picked = o === option;
        o.toggleAttribute('data-picked', picked);
        const radio = o.querySelector<HTMLInputElement>('input[data-dc-pick]');
        if (radio) radio.checked = picked;
        const label = o.querySelector('.sk-dc-pick-text');
        if (label) label.textContent = picked ? 'Picked' : `Pick option ${o.dataset.option ?? ''}`;
    });
}

function onPick(input: HTMLInputElement): void {
    const card = input.closest<HTMLElement>('.sk-dc');
    const option = input.closest<HTMLElement>('.sk-dc-card');
    if (!card || !option) return;
    markPicked(card, option);
    onAction({
        type: 'pickOption',
        option: input.value,
        lineNum: lineOf(option),
        lineContent: textOf(option.querySelector('.sk-dc-name')),
    });
}

function count(kind: string, label: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'sk-vc-count';
    span.dataset.kind = kind;
    span.textContent = label;
    return span;
}

function refreshCounts(list: HTMLElement): void {
    const page = list.closest<HTMLElement>('#markdown-content') ?? list.parentElement!;
    const rows = Array.from(page.querySelectorAll<HTMLElement>('.sk-vc-row'));
    const pass = rows.filter((r) => r.dataset.state === 'pass').length;
    const fail = rows.filter((r) => r.dataset.state === 'fail').length;
    const skip = rows.filter((r) => r.dataset.state === 'skip').length;
    const open = rows.length - pass - fail - skip;
    const started = pass + fail + skip > 0;
    page.querySelectorAll<HTMLElement>('.sk-vc').forEach((l) => { l.dataset.started = String(started); });
    const counts = page.querySelector<HTMLElement>('[data-vc-counts]');
    if (!counts) return;
    if (!started) {
        counts.textContent = `${rows.length} steps · 0 checked`;
        return;
    }
    const parts = [count('pass', `${pass} passed`), count('fail', `${fail} failed`)];
    if (skip) parts.push(count('skip', `${skip} skipped`));
    if (open) parts.push(count('open', `${open} not run`));
    counts.replaceChildren(...parts);
}

function markStep(row: HTMLElement, state: string): void {
    row.dataset.state = state;
    row.querySelectorAll<HTMLElement>('[data-vc-result]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vcResult === state)));
    const list = row.closest<HTMLElement>('.sk-vc');
    if (list) refreshCounts(list);
}

function onVerifyResult(button: HTMLElement): void {
    const row = button.closest<HTMLElement>('.sk-vc-row');
    const result = button.dataset.vcResult;
    if (!row || (result !== 'pass' && result !== 'fail' && result !== 'skip')) return;
    const next = row.dataset.state === result ? '' : result;
    markStep(row, next);
    onAction({ type: 'verifyResult', step: Number(row.dataset.step) || 0, result: next || 'none', lineNum: lineOf(row) });
}

const COMMENT_CHOICE = new Map([['Overrule', 'overrule'], ['Answer', 'answer']]);

/** What the record holds for the open document's review parts. */
export interface SavedChoices {
    decisions?: readonly ViewerDecision[];
    reviewComments?: readonly ReviewComment[];
}

/** The row's latest choice: a Keep decision or an Overrule or Answer comment, whichever came last. */
function rowChoice(saved: SavedChoices, doc: string, reviewId: string): string | undefined {
    const kept = saved.decisions?.find((d) => d.id === reviewId && /^Kept:/.test(d.decision));
    const comment = (saved.reviewComments ?? [])
        .filter((c) => c.doc === doc && c.id.startsWith(`${reviewId}-`))
        .reduce<ReviewComment | undefined>((last, c) => (!last || c.createdAt >= last.createdAt ? c : last), undefined);
    const commented = COMMENT_CHOICE.get(comment?.comment.match(/^(\w+):/)?.[1] ?? '');
    if (commented && (!kept || (comment!.createdAt >= (kept.at ?? '')))) return commented;
    return kept ? 'keep' : undefined;
}

/** Shows the choices the record holds for the open document: the picked option and each review row's Keep, Overrule or Answer. */
export function applySavedChoices(root: ParentNode, saved: SavedChoices | null | undefined, doc: string | undefined): void {
    const record = saved ?? {};
    const reviewed = reviewedDocOf(doc);
    const pick = record.decisions?.find((d) => d.id === 'plan-option')?.decision.match(/^Option ([A-F])\b/)?.[1];
    root.querySelectorAll('.sk-dc').forEach((card) => {
        markPicked(card, pick ? byData(card, 'option', pick) : null);
    });
    root.querySelectorAll<HTMLElement>('.sk-rf-row').forEach((row) => {
        const field = row.dataset.field;
        const choice = doc && reviewed && isReviewField(field) ? rowChoice(record, doc, reviewDecisionId(reviewed, field)) : undefined;
        pressOnly(row, choice ? byData(row, 'rfChoice', choice) : null);
    });
    // A cancelled Fail leaves the document's HTML unchanged, so the page never redraws the row by itself.
    root.querySelectorAll<HTMLElement>('.sk-vc-row').forEach((row) => {
        if (row.dataset.state !== row.dataset.saved) markStep(row, row.dataset.saved ?? '');
    });
}

/** Wires the review parts once per page; safe to call again. */
export function setupDocReview(): void {
    if (wired) return;
    wired = true;
    effect(() => {
        const state = viewerState.value;
        const saved = { decisions: state?.decisions, reviewComments: state?.reviewComments };
        const doc = navState.value?.currentDoc;
        if (!markdownHtml.value) return;
        requestAnimationFrame(() => {
            const root = document.getElementById('markdown-content');
            if (root) applySavedChoices(root, saved, doc);
        });
    });
    document.addEventListener('click', (e) => {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('#markdown-content')) return;

        const choice = target.closest<HTMLElement>('[data-rf-choice]');
        if (choice) return isReadOnlyPage() ? undefined : onReviewChoice(choice);

        const answer = target.closest<HTMLElement>('[data-rf-answer]');
        if (answer) return isReadOnlyPage() ? undefined : onAnswerPlan(answer);

        const compare = target.closest<HTMLElement>('[data-rf-compare]');
        if (compare) {
            document.getElementById(compare.dataset.rfCompare ?? '')?.scrollIntoView({ block: 'start' });
            return;
        }

        const card = target.closest<HTMLElement>('.sk-dc');
        if (card && target.closest('[data-dc-close]')) return closePicture(card);
        const thumb = target.closest<HTMLElement>('[data-dc-thumb]');
        if (card && thumb?.dataset.dcThumb) return openPicture(card, thumb.dataset.dcThumb);

        const result = target.closest<HTMLElement>('[data-vc-result]');
        if (result) return isReadOnlyPage() ? undefined : onVerifyResult(result);

        if (target.closest('[data-vc-fix]')) return isReadOnlyPage() ? undefined : onAction({ type: 'fixFailedSteps' });

        if (target.closest('[data-vc-showall]')) {
            document.querySelectorAll<HTMLElement>('#markdown-content .sk-vc').forEach((list) => { list.dataset.all = 'true'; });
        }
    });
    document.addEventListener('change', (e) => {
        const input = e.target as HTMLInputElement | null;
        if (input?.matches('#markdown-content input[data-dc-pick]')) onPick(input);
    });
}
