/** @jest-environment jsdom */
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ActivityPanel } from '../ActivityPanel';
import { viewerState } from '../../signals';
import type { ViewerState } from '../../types';

const mount = (earlierDecisions: ViewerState['earlierDecisions']) => {
    viewerState.value = {
        status: 'planned', activeStep: 'plan', steps: {}, pulse: null, highlights: [], activeSubstep: null,
        footer: [], history: [], stepHistory: {}, intent: 'Follow offline', decisions: [{ decision: 'Its own' }], earlierDecisions,
    } as ViewerState;
    const host = document.createElement('div');
    act(() => render(h(ActivityPanel, {}), host));
    return host;
};
const section = (host: HTMLElement, name: string) => host.querySelector<HTMLElement>(`[aria-label="Earlier decisions from ${name}"]`);

describe('earlier decisions on the Overview', () => {
    afterEach(() => {
        delete (globalThis as { vscode?: unknown }).vscode;
    });

    it('lists all ten under the earlier spec, apart from its own', () => {
        const decisions = Array.from({ length: 10 }, (_, i) => ({ decision: `Choice ${i + 1}`, why: 'because' }));
        const host = mount([{ folder: 'specs/001-a', name: 'Offline favorites', relation: 'extends', decisions }]);
        const earlier = section(host, 'Offline favorites');
        expect(Array.from(earlier!.querySelectorAll('h3')).map(e => e.textContent)).toEqual(decisions.map(d => d.decision));
        expect(earlier!.textContent).toContain('from the spec this one extends');
        expect(host.querySelector('[aria-label="Decisions"]')?.querySelectorAll('h3')).toHaveLength(1);
    });

    it('opens the earlier spec from its name', () => {
        const postMessage = jest.fn();
        (globalThis as { vscode?: unknown }).vscode = { postMessage };
        const host = mount([{ folder: 'specs/001-a', name: 'Old', relation: 'supersedes', decisions: [{ decision: '<img src=x>' }] }]);
        const earlier = section(host, 'Old')!;
        expect(earlier.textContent).toContain('from the spec this one replaces');
        expect(earlier.querySelector('img')).toBeNull();
        earlier.querySelector('button')!.click();
        expect(postMessage).toHaveBeenCalledWith({ type: 'openSpecFolder', folder: 'specs/001-a' });
    });

    it('draws no section without any', () => {
        expect(mount(undefined).textContent).not.toContain('Earlier decisions');
    });
});
