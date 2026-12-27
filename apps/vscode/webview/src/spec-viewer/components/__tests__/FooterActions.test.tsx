/**
 * @jest-environment jsdom
 *
 * FooterActions single-source test.
 *
 * The footer is a pure function of one `viewerState` snapshot. The in-flight
 * "Generating…" pill was removed (#277 Child 4) — the only render shape is now
 * `CatalogFooter`, and the single source of in-flight motion is the spinning
 * step tab. This test pins the remaining contract: the button catalog derives
 * from `viewerState.footer`, a stale/partial `navState` can never hide a valid
 * button, and while the current step is in flight the forward-motion lifecycle
 * button (Approve / next-step `start`) is suppressed (but Regenerate and
 * closure actions remain).
 */

import { render } from 'preact';
import { FooterActions } from '../FooterActions';
import { StaleBanner } from '../StaleBanner';
import { navState, pendingRefinements, viewerState } from '../../signals';
import type { WorkflowRunView } from 'speckit-viewer/contract';
import { mockNavState } from '../__stories__/mockData';
import type { ViewerState } from '../../types';

// `<Toast>` reaches for a `vscode.postMessage` global at mount.
(globalThis as { vscode?: { postMessage: (m: unknown) => void } }).vscode = {
    postMessage: () => undefined,
};

function vs(overrides: Partial<ViewerState>): ViewerState {
    return {
        status: 'specified',
        activeStep: 'specify',
        steps: {},
        pulse: null,
        highlights: [],
        activeSubstep: null,
        footer: [],
        history: [],
        stepHistory: {},
        ...overrides,
    };
}

function renderInto(): HTMLDivElement {
    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<FooterActions initialSpecStatus="active" />, container);
    return container;
}

function cleanup(container: HTMLDivElement) {
    render(null, container);
    container.remove();
}

const labels = (c: HTMLElement) =>
    Array.from(c.querySelectorAll('button')).map((b) => b.textContent?.trim());

describe('FooterActions — single source (viewerState)', () => {
    afterEach(() => {
        navState.value = null;
        viewerState.value = null;
    });

    it("shows a waiting run's own answers instead of its buttons, and sends the one pressed", () => {
        const sent: unknown[] = [];
        const post = jest.spyOn((globalThis as unknown as { vscode: { postMessage: (m: unknown) => void } }).vscode, 'postMessage')
            .mockImplementation(message => { sent.push(message); });
        viewerState.value = vs({ footer: [{ id: 'approve', label: 'Plan', scope: 'step', tooltip: 'continue' }] });
        const run = { runId: 'a1', workflow: 'Mini', step: 'review-spec', state: 'review' as const, message: 'Look.', choices: ['approve', 'reject'] };
        navState.value = { ...mockNavState(), workflowRun: run };
        const c = renderInto();
        expect(labels(c)).toEqual(['Leave this run', 'Reject', 'Approve']);
        Array.from(c.querySelectorAll('button')).at(-1)!.click();
        expect(sent).toEqual([{ type: 'workflowRunAction', runId: 'a1', step: 'review-spec', choice: 'approve' }]);
        cleanup(c);
        navState.value = { ...mockNavState(), otherWorktree: 'feat', workflowRun: run };
        const worktree = renderInto();
        expect(labels(worktree)).toEqual(['Leave this run', 'Reject', 'Approve']);
        cleanup(worktree);
        navState.value = { ...mockNavState(), workflowRun: { ...run, elsewhere: true } };
        const away = renderInto();
        expect(labels(away)).toEqual(['Leave this run']);
        cleanup(away);
        post.mockRestore();
    });

    it('never renders a Generating footer pill (consolidated onto the step tab)', () => {
        viewerState.value = vs({
            status: 'planning',
            activeStep: 'plan',
            footer: [{ id: 'approve', label: 'Tasks', scope: 'step', tooltip: 'continue' }],
        });

        const container = renderInto();
        try {
            expect(container.querySelector('.footer-generating-chip')).toBeNull();
        } finally {
            cleanup(container);
        }
    });

    it('suppresses the forward-motion button while the current step is in flight', () => {
        viewerState.value = vs({
            status: 'planning', // step in flight
            activeStep: 'plan',
            footer: [
                { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 're-run' },
                { id: 'approve', label: 'Tasks', scope: 'step', tooltip: 'continue' },
            ],
        });

        const container = renderInto();
        try {
            // Regenerate stays; the forward-motion Approve/Tasks button is hidden.
            expect(labels(container)).toContain('Regenerate');
            expect(labels(container)).not.toContain('Tasks');
        } finally {
            cleanup(container);
        }
    });

    it('renders CatalogFooter from viewerState.footer for a settled step', () => {
        viewerState.value = vs({
            status: 'specified', // settled — forward motion allowed
            footer: [
                { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 're-run' },
                { id: 'approve', label: 'Plan', scope: 'step', tooltip: 'continue' },
            ],
        });

        const container = renderInto();
        try {
            expect(container.querySelector('.footer-generating-chip')).toBeNull();
            expect(labels(container)).toEqual(expect.arrayContaining(['Regenerate', 'Plan']));
        } finally {
            cleanup(container);
        }
    });

    it('a stale/partial navState cannot hide a still-valid viewerState button', () => {
        navState.value = {
            activeStep: 'plan',
            stepHistory: { plan: { startedAt: new Date().toISOString(), completedAt: null } },
            enhancementButtons: [],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any;
        viewerState.value = vs({
            status: 'specified', // settled per viewerState (the source of truth)
            footer: [
                { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 're-run' },
                { id: 'approve', label: 'Plan', scope: 'step', tooltip: 'continue' },
            ],
        });

        const container = renderInto();
        try {
            expect(container.querySelector('.footer-generating-chip')).toBeNull();
            expect(labels(container)).toEqual(expect.arrayContaining(['Regenerate', 'Plan']));
        } finally {
            cleanup(container);
        }
    });

    it('shows the forward-motion button once the step settles (implementing → implemented offers closure)', () => {
        viewerState.value = vs({
            status: 'ready-to-implement', // settled tasks step
            activeStep: 'tasks',
            footer: [
                { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 're-run' },
                { id: 'approve', label: 'Implement', scope: 'step', tooltip: 'continue' },
            ],
        });

        const container = renderInto();
        try {
            expect(container.querySelector('.footer-generating-chip')).toBeNull();
            expect(labels(container)).toEqual(expect.arrayContaining(['Regenerate', 'Implement']));
        } finally {
            cleanup(container);
        }
    });

    it('says the checks still run after the last task, and Mark complete is not the main button then', () => {
        const footer = [
            { id: 'regenerate', label: 'Regenerate', scope: 'step' as const, tooltip: 'again' },
            { id: 'complete', label: 'Mark complete', scope: 'spec' as const, tooltip: 'done' },
        ];
        viewerState.value = vs({ status: 'implemented', activeStep: 'implement', footer, checksRunning: true });
        navState.value = mockNavState();
        const c = renderInto();
        expect(c.querySelector('.footer-context')!.textContent).toBe('All tasks done. Checks and review still running');
        const complete = Array.from(c.querySelectorAll('.actions-right button')).find(b => b.textContent === 'Mark complete')!;
        expect(complete.classList.contains('primary')).toBe(false);
        expect(c.querySelector<HTMLButtonElement>('.actions-left button')!.disabled).toBe(true);
        cleanup(c);
    });

    it('renders nothing until viewerState arrives (no contradictory buttons)', () => {
        viewerState.value = null;
        navState.value = { enhancementButtons: [] } as any; // eslint-disable-line @typescript-eslint/no-explicit-any

        const container = renderInto();
        try {
            expect(container.querySelector('footer')).toBeNull();
            expect(container.querySelector('button')).toBeNull();
        } finally {
            cleanup(container);
        }
    });
});

describe('FooterActions — narrow menu', () => {
    const posted: unknown[] = [];
    const global = globalThis as unknown as { vscode: { postMessage: (m: unknown) => void } };
    const original = global.vscode;
    beforeEach(() => {
        posted.length = 0;
        global.vscode = { postMessage: (m) => posted.push(m) };
        viewerState.value = vs({
            status: 'implemented',
            footer: [
                { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 'Run again' },
                { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
                { id: 'complete', label: 'Mark complete', scope: 'spec', tooltip: 'Close this spec' },
            ],
        });
    });
    afterEach(() => {
        global.vscode = original;
        viewerState.value = null;
        navState.value = null;
    });

    it('repeats the secondary actions as menu items, and a pick sends it and closes the menu', async () => {
        const container = renderInto();
        try {
            const toggle = container.querySelector('.action-wrap--narrow > button') as HTMLButtonElement;
            toggle.click();
            await new Promise((resolve) => setTimeout(resolve));
            const items = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
            expect(items.map((b) => b.firstChild?.textContent)).toEqual(['Regenerate', 'Archive']);

            items[1].click();
            await new Promise((resolve) => setTimeout(resolve));
            expect(posted).toEqual([{ type: 'footerAction', id: 'archive' }]);
            expect(container.querySelector('[role="menu"]')).toBeNull();
        } finally {
            cleanup(container);
        }
    });
});

describe('Regenerate', () => {
    const regenerate = { id: 'regenerate', label: 'Regenerate', scope: 'step' as const, tooltip: 'Run again', words: 'optional' as const };
    const show = (status: string, quiet = false) => {
        viewerState.value = vs({ status, activeStep: 'plan', footer: [regenerate, { id: 'approve', label: 'Tasks', scope: 'step', tooltip: 'continue' }],
            stepHistory: { plan: { startedAt: '2026-01-01T00:00:00Z', completedAt: status === 'planned' ? '2026-01-01T00:05:00Z' : null } } });
        navState.value = mockNavState({ currentDoc: 'plan', stalenessMap: { plan: { isStale: true, staleReason: 'spec.md changed', newerUpstream: 'spec' } }, runRecovery: { show: quiet, mode: 'stalled', message: '', minutesQuiet: 40 } });
        return renderInto();
    };
    const button = (c: HTMLElement) => Array.from(c.querySelectorAll('button')).find(b => b.textContent === 'Regenerate')!;
    afterEach(() => { navState.value = null; viewerState.value = null; });

    it('waits while the step runs, and works again once it is done or went quiet', () => {
        for (const [status, quiet, waits] of [['planning', false, true], ['planned', false, false], ['planning', true, false]] as const) {
            const container = show(status, quiet);
            expect(button(container).disabled).toBe(waits);
            if (!quiet && waits) expect(container.querySelector('.footer-context')?.textContent).toContain('Step running');
            if (!waits) expect(container.querySelector('.footer-context')).toBeNull();
            const banner = document.createElement('div');
            render(<StaleBanner />, banner);
            expect(button(banner).disabled).toBe(waits);
            cleanup(container);
        }
    });

    it('opens the same form from the menu of a narrow pane as from its arrow', async () => {
        const container = show('planned');
        (container.querySelector('.action-wrap--narrow > button') as HTMLButtonElement).click();
        await new Promise(resolve => setTimeout(resolve));
        (container.querySelector('.action-menu__narrow') as HTMLButtonElement).click();
        await new Promise(resolve => setTimeout(resolve));
        expect(container.querySelector('.say-more')?.getAttribute('aria-label')).toBe('Regenerate');
        cleanup(container);
    });
});

describe('FooterActions — bug and idea report pages', () => {
    const host = globalThis as unknown as { vscode: { postMessage: (m: unknown) => void } };
    const original = host.vscode.postMessage;
    const report = (reportActions: { id: string; label: string; primary: boolean }[]) =>
        ({ enhancementButtons: [], reportActions }) as any; // eslint-disable-line @typescript-eslint/no-explicit-any

    afterEach(() => {
        host.vscode.postMessage = original;
        navState.value = null;
        viewerState.value = null;
    });

    it('puts the secondary button first and the main button last', () => {
        navState.value = report([
            { id: 'bug.test', label: 'Test fix', primary: true },
            { id: 'bug.fix', label: 'Fix again', primary: false },
        ]);

        const container = renderInto();
        try {
            expect(labels(container)).toEqual(['Fix again', 'Test fix']);
            expect(Array.from(container.querySelectorAll('button')).map((b) => b.className)).toEqual(['secondary', 'primary']);
        } finally {
            cleanup(container);
        }
    });

    it('posts only the id of the button clicked', () => {
        const posted: unknown[] = [];
        host.vscode.postMessage = (m) => posted.push(m);
        navState.value = report([{ id: 'bug.fix', label: 'Fix bug', primary: true }]);

        const container = renderInto();
        try {
            container.querySelector('button')!.click();
            expect(posted).toEqual([{ type: 'reportAction', id: 'bug.fix' }]);
        } finally {
            cleanup(container);
        }
    });

    it('renders a label as text, never as markup', () => {
        navState.value = report([{ id: 'bug.fix', label: '<img src=x>', primary: true }]);

        const container = renderInto();
        try {
            expect(container.querySelector('img')).toBeNull();
            expect(labels(container)).toEqual(['<img src=x>']);
        } finally {
            cleanup(container);
        }
    });

    it('renders no footer for an empty list', () => {
        navState.value = report([]);

        const container = renderInto();
        try {
            expect(container.querySelector('footer')).toBeNull();
        } finally {
            cleanup(container);
        }
    });

    it('leaves a spec with its own footer when it carries no report actions', () => {
        viewerState.value = vs({ footer: [{ id: 'approve', label: 'Plan', scope: 'step', tooltip: 'continue' }] });
        navState.value = { enhancementButtons: [] } as any; // eslint-disable-line @typescript-eslint/no-explicit-any

        const container = renderInto();
        try {
            expect(labels(container)).toEqual(['Plan']);
        } finally {
            cleanup(container);
        }
    });
});

describe('FooterActions with pending comments', () => {
    afterEach(() => {
        navState.value = null;
        viewerState.value = null;
        pendingRefinements.value = [];
    });

    const refineIn = (otherWorktree?: string, workflowRun?: WorkflowRunView) => {
        viewerState.value = vs({ footer: [{ id: 'approve', label: 'Plan', scope: 'step', tooltip: 'continue' }] });
        navState.value = mockNavState({ otherWorktree, workflowRun });
        pendingRefinements.value = [{ id: 'a', lineNum: 1, lineContent: 'x', comment: 'c', lineType: 'paragraph', status: 'pending' }];
        const container = renderInto();
        const found = labels(container);
        cleanup(container);
        return found;
    };

    it('offers Refine before the main button, which stays last', () => {
        expect(refineIn()).toEqual(['✨ Refine (1)', 'Plan']);
    });

    it('offers nothing on a spec from another worktree', () => {
        expect(refineIn('feat/700-x')).toEqual([]);
    });

    it('leaves Refine off that spec when its run waits for an answer', () => {
        document.body.dataset.readOnly = 'true';
        const shown = refineIn('feat/700-x', { runId: 'a1', workflow: 'Mini', step: 'plan', state: 'failed', message: '', choices: [] });
        delete document.body.dataset.readOnly;
        expect(shown).toEqual(['Leave this run', 'Resume']);
    });
});

describe('saying more with a step button', () => {
    const posted: unknown[] = [];
    let container: HTMLDivElement;
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));
    const approve = {
        id: 'approve', label: 'Implement', scope: 'step' as const, tooltip: '', words: 'optional' as const,
        parts: [{ id: 'Phase 1', label: 'Phase 1, 2 open' }, { id: 'Phase 2', label: 'Phase 2, 1 open' }],
    };
    const amend = { id: 'amend', label: 'Change this spec', scope: 'spec' as const, tooltip: '', words: 'required' as const };

    beforeEach(() => {
        posted.length = 0;
        (globalThis as { vscode?: unknown }).vscode = { postMessage: (m: unknown) => posted.push(m) };
        navState.value = mockNavState({});
        viewerState.value = vs({ status: 'ready-to-implement', activeStep: 'tasks', footer: [approve, amend] });
        container = renderInto();
    });
    afterEach(() => cleanup(container));

    const press = async (text: string) => {
        Array.from(container.querySelectorAll('button')).filter(b => b.textContent?.trim().startsWith(text)).pop()!.click();
        await flush();
    };
    const type = async (text: string) => {
        const input = container.querySelector<HTMLInputElement>('.say-more input')!;
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
    };

    it('sends only the step when the button is pressed', async () => {
        await press('Implement');
        expect(posted).toEqual([{ type: 'footerAction', id: 'approve' }]);
    });

    it('sends the part and the guidance from the form', async () => {
        container.querySelector<HTMLButtonElement>('.action-split__more')!.click();
        await flush();
        const select = container.querySelector<HTMLSelectElement>('.say-more select')!;
        select.value = 'Phase 2';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await type('use Postgres');
        container.querySelector<HTMLButtonElement>('.say-more button[type="submit"]')!.click();
        expect(posted).toEqual([{ type: 'footerAction', id: 'approve', guidance: 'use Postgres', part: 'Phase 2' }]);
    });

    it('asks what should change before it runs Change this spec', async () => {
        await press('Other actions');
        await press('Change this spec');
        const run = container.querySelector<HTMLButtonElement>('.say-more button[type="submit"]')!;
        expect(run.disabled).toBe(true);
        await type('drop the export');
        run.click();
        expect(posted).toEqual([{ type: 'footerAction', id: 'amend', guidance: 'drop the export' }]);
    });
});
