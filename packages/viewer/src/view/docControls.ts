/**
 * What a reader changed on a rendered document: the folds they opened or closed, the story filter and
 * Hide done. It lives here, is never sent to the host or written to disk, and is put back after a live
 * update replaces the document's HTML. Plain DOM only: the Copilot board bundles this file on its own.
 */

interface Filters {
    story: string;
    hideDone: boolean;
}

const filters: Filters = { story: '', hideDone: false };
let filtered = '';
const folds = new Map<string, boolean>();

export function applyTaskFilters(root: ParentNode, { story, hideDone }: Filters): void {
    const active = !!story || hideDone;
    root.querySelectorAll<HTMLElement>('li.task-item').forEach((row) => {
        const hide = (!!story && row.dataset.story !== story) || (hideDone && row.dataset.state === 'done');
        row.classList.toggle('lg-hidden', hide);
    });
    root.querySelectorAll<HTMLElement>('.lg-wave, .lg-phase').forEach((box) => {
        const empty = active && !box.querySelector('li.task-item:not(.lg-hidden)') && !!box.querySelector('li.task-item');
        box.classList.toggle('lg-hidden', empty);
    });
    root.querySelectorAll<HTMLElement>('.lg-filter').forEach((btn) => {
        btn.setAttribute('aria-pressed', String((btn.dataset.lgStory ?? '') === story));
    });
    root.querySelectorAll<HTMLElement>('.lg-toggle').forEach((btn) => btn.setAttribute('aria-checked', String(hideDone)));
    const none = root.querySelector<HTMLElement>('.lg-tasks-none');
    if (none) none.hidden = !active || !!root.querySelector('li.task-item:not(.lg-hidden)');
}

/** Names a fold by what it holds, not by its place, so a phase added above it does not move the name. */
function foldKeys(root: HTMLElement): Map<HTMLDetailsElement, string> {
    const seen = new Map<string, number>();
    const keys = new Map<HTMLDetailsElement, string>();
    root.querySelectorAll<HTMLDetailsElement>('details').forEach((fold) => {
        const phase = fold.closest<HTMLElement>('[data-phase]')?.dataset.phase;
        const owner = fold.parentElement?.closest<HTMLElement>('[id]')?.id;
        const base = [root.dataset.docKey, phase === undefined ? owner : `phase ${phase}`, fold.dataset.wave, fold.classList[0]].join('|');
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        keys.set(fold, `${base}|${n}`);
    });
    return keys;
}

/** Call when a document was drawn, before it is painted. `docKey` names the spec and the document. */
export function restoreDocControls(root: HTMLElement, docKey: string): void {
    root.dataset.docKey = docKey;
    foldKeys(root).forEach((key, fold) => {
        const open = folds.get(key);
        if (open !== undefined) fold.open = open;
    });
    const storyGone = !Array.from(root.querySelectorAll<HTMLElement>('.lg-filter')).some((btn) => btn.dataset.lgStory === filters.story);
    if (docKey !== filtered || storyGone) filters.story = '';
    // The switch goes away with the last open task, so nothing could turn it off again.
    if (docKey !== filtered || !root.querySelector('.lg-toggle')) filters.hideDone = false;
    filtered = docKey;
    if (filters.story || filters.hideDone) applyTaskFilters(root, filters);
}

/** Opens what hides a row, so a link to it lands on something the reader can see. */
export function reveal(row: Element): void {
    const root = row.closest<HTMLElement>('#markdown-content');
    if (!root) return;
    if (row.closest('.lg-hidden')) {
        Object.assign(filters, { story: '', hideDone: false });
        applyTaskFilters(root, filters);
    }
    openFolds(row);
}

/** Opens every fold around a row, and keeps them open after a live update until the reader closes one. */
export function openFolds(row: Element): void {
    const root = row.closest<HTMLElement>('#markdown-content');
    if (!root) return;
    foldKeys(root).forEach((key, fold) => {
        if (fold.open || !fold.contains(row)) return;
        fold.open = true;
        folds.set(key, true);
    });
}

let installed = false;

export function setupDocControls(): void {
    if (installed) return;
    installed = true;
    document.addEventListener('click', (e) => {
        const target = e.target instanceof Element ? e.target : null;
        const root = target?.closest<HTMLElement>('#markdown-content');
        if (!target || !root) return;

        if (target.closest('.lg-open-all')) {
            foldKeys(root).forEach((key, fold) => {
                if (!fold.matches('.lg-phase, .lg-wave')) return;
                fold.open = true;
                folds.set(key, true);
            });
            return;
        }

        const filter = target.closest<HTMLElement>('.lg-filter');
        const toggle = target.closest('.lg-toggle');
        if (filter) filters.story = filter.dataset.lgStory ?? '';
        if (toggle) filters.hideDone = !filters.hideDone;
        if (filter || toggle) applyTaskFilters(root, filters);

        // The browser flips the fold once this event is over; a button or link keeps the press to itself.
        const pressed = target.closest('summary, a, button');
        const fold = pressed?.matches('summary') ? pressed.parentElement : null;
        const key = fold instanceof HTMLDetailsElement && !e.defaultPrevented ? foldKeys(root).get(fold) : undefined;
        if (key) folds.set(key, !(fold as HTMLDetailsElement).open);
    });
}
