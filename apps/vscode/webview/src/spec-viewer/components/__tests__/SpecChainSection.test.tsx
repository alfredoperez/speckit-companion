/** @jest-environment jsdom */
import { h, render } from 'preact';
import { ActivityPanel } from '../ActivityPanel';
import { navState, viewerState } from '../../signals';
import type { NavState, ViewerState } from '../../types';

type Chain = NonNullable<ViewerState['specChain']>;

const spec = (folder: string, name: string, rest: Partial<Chain['specs'][number]> = {}) =>
    ({ folder: `specs/${folder}`, name, isSpec: true, status: 'completed', ...rest });

const chain: Chain = {
    open: 'specs/006-drafts',
    specs: [
        spec('001-queue', 'Offline favorite queue'),
        spec('004-outbox', 'Shared offline outbox', { supersedes: 'specs/001-queue' }),
        spec('005-retry', 'Outbox retry limits', { extends: 'specs/004-outbox' }),
        spec('006-drafts', 'Offline article drafts', { extends: 'specs/004-outbox' }),
    ],
};

describe('spec chain card', () => {
    const postMessage = jest.fn();

    beforeEach(() => {
        postMessage.mockClear();
        (globalThis as { vscode?: unknown }).vscode = { postMessage };
        navState.value = { installPrompt: null } as NavState;
    });
    afterEach(() => {
        delete (globalThis as { vscode?: unknown }).vscode;
    });

    const mount = (specChain: Chain | undefined, rest: Partial<ViewerState> = {}) => {
        viewerState.value = {
            status: 'tasking', activeStep: 'tasks', steps: {}, pulse: null, highlights: [], activeSubstep: null,
            footer: [], history: [], stepHistory: {}, intent: 'Write offline.', specChain, ...rest,
        };
        const host = document.createElement('div');
        render(h(ActivityPanel, {}), host);
        return host;
    };
    const card = (host: HTMLElement) => host.querySelector<HTMLElement>('section[aria-label="Spec chain"]')!;
    const rowOf = (host: HTMLElement, name: string) =>
        Array.from(card(host).querySelectorAll<HTMLElement>('.spec-chain__row')).find(r => r.textContent?.includes(name))!;

    it('sits directly below Intent and counts every spec, folded ones included', () => {
        const host = mount(chain);
        expect(card(host).previousElementSibling?.getAttribute('aria-label')).toBe('Intent');
        expect(card(host).querySelector('.dossier-kicker')?.textContent).toBe('Spec chain');
        expect(card(host).querySelector('h2')?.textContent).toBe('What came before and after');
        expect(card(host).querySelector('.dossier-count')?.textContent).toBe('4 specs');
    });

    it('is absent for a spec with no links, and shows for a spec with nothing but links', () => {
        expect(card(mount(undefined))).toBeNull();
        expect(card(mount(chain, { intent: undefined }))).not.toBeNull();
    });

    it('shows number, name, link words and status, and marks the links and the replaced spec', () => {
        const host = mount(chain);
        const outbox = rowOf(host, 'Shared offline outbox');
        expect(outbox.querySelector('.spec-chain__number')?.textContent).toBe('004');
        expect(outbox.querySelector('.spec-chain__links')?.textContent).toBe('Replaces 001');
        expect(outbox.querySelector('.spec-chain__status')?.textContent).toBe('Completed');
        expect(outbox.className).toContain('is-above-replaces');
        expect(outbox.className).toContain('is-below-extends');
        const queue = rowOf(host, 'Offline favorite queue');
        expect(queue.className).toContain('is-replaced');
        expect(queue.querySelector('.sr-only')?.textContent).toBe('Replaced by a later spec');
    });

    it('lifts the open spec without a link, and words its status like the header', () => {
        const row = rowOf(mount(chain), 'Offline article drafts');
        expect(row.className).toContain('is-open');
        expect(row.getAttribute('aria-current')).toBe('true');
        expect(row.querySelector('button')).toBeNull();
        expect(row.querySelector('.spec-chain__status')?.textContent).toBe('Creating Tasks');
    });

    it('opens another spec from the path and from a fold', () => {
        const host = mount(chain);
        rowOf(host, 'Offline favorite queue').querySelector('button')?.click();
        expect(postMessage).toHaveBeenLastCalledWith({ type: 'openSpecFolder', folder: 'specs/001-queue' });
        const fold = card(host).querySelector('details')!;
        expect(fold.open).toBe(false);
        expect(fold.querySelector('summary')?.textContent).toBe('1 more spec extends 004');
        fold.querySelector('button')?.click();
        expect(postMessage).toHaveBeenLastCalledWith({ type: 'openSpecFolder', folder: 'specs/005-retry' });
    });

    it('keeps a folder that is not a spec here as text, with no number or status', () => {
        const row = rowOf(mount({
            open: 'specs/015-search',
            specs: [{ folder: '../other/014-reading', name: '../other/014-reading' }, spec('015-search', 'Search', { extends: '../other/014-reading' })],
        }), '../other/014-reading');
        expect(row.querySelector('button')).toBeNull();
        expect(row.querySelector('.spec-chain__number, .spec-chain__status')).toBeNull();
    });

    it('shows record text as text, never markup', () => {
        const host = mount({ open: 'specs/2-b', specs: [spec('1-a', '<img src=x>'), spec('2-b', 'B', { extends: 'specs/1-a' })] });
        expect(card(host).querySelector('img')).toBeNull();
        expect(card(host).textContent).toContain('<img src=x>');
    });
});
