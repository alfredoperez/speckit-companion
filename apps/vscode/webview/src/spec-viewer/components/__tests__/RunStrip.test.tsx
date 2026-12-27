/**
 * @jest-environment jsdom
 */

import { render } from 'preact';
import { App, setActionHandler } from 'speckit-viewer/view';
import { RunStrip } from '../RunStrip';
import { navState, viewerMode, viewerState } from '../../signals';
import { mockNavState } from '../__stories__/mockData';
import { StepTab } from '../StepTab';
import { FooterActions } from '../FooterActions';
import type { ViewerState, ConvergeResult, SpecDocument } from '../../types';

(globalThis as { vscode?: { postMessage: (m: unknown) => void } }).vscode = {
    postMessage: () => undefined,
};

function tasksFact(): string | undefined {
    const container = document.createElement('div');
    render(<RunStrip />, container);
    const text = container.querySelector('[data-fact="tasks"]')?.textContent ?? undefined;
    render(null, container);
    return text;
}

const journaled = (ids: string[]): ViewerState => ({
    status: 'implementing',
    activeStep: 'implement',
    steps: [],
    pulse: null,
    highlights: [],
    activeSubstep: null,
    footer: [],
    history: [],
    stepHistory: {},
    taskSummaries: Object.fromEntries(ids.map(id => [id, { status: 'DONE', did: 'x', files: [] }])),
} as unknown as ViewerState);

describe('the header facts', () => {
    const fact = (key: string) => {
        const container = document.createElement('div');
        render(<RunStrip />, container);
        const text = container.querySelector(`[data-fact="${key}"]`)?.textContent ?? undefined;
        render(null, container);
        return text;
    };
    const finished = {
        ...journaled([]), intent: 'x', verified: [{ what: 'tests' }],
        timing: { measuredPhases: 4, expectedPhases: 4, complete: true, elapsedMs: 16 * 60_000 },
    } as unknown as ViewerState;

    it('says the time on a document and leaves it to the Overview there', () => {
        viewerState.value = finished;
        navState.value = mockNavState({ landing: 'document' });
        expect(fact('timing')).toBe('16m active');
        navState.value = mockNavState({ landing: 'overview' });
        expect(fact('timing')).toBeUndefined();
    });

    it.each([
        ['a claim is not a check that ran', [{ what: 'a' }], '1 check reported'],
        ['a failure leads', [{ what: 'a', source: 'derived', exitCode: 1 }, { what: 'b', source: 'derived', exitCode: 0 }, { what: 'c' }], '1 of 2 checks failed'],
        ['a pass whose code moved on says so', [{ what: 'b', source: 'derived', exitCode: 0, changedSince: 2 }], '1 check passed, 1 out of date'],
        ['a claim adds nothing to the passes', [{ what: 'b', source: 'derived', exitCode: 0 }, { what: 'c' }], '1 check passed'],
    ])('counts the checks: %s', (_name, verified, text) => {
        viewerState.value = { ...finished, verified } as unknown as ViewerState;
        expect(fact('checks')).toBe(text);
    });
});

describe('the concerns fact', () => {
    const drawn = (concerns: unknown[]) => {
        viewerState.value = { ...journaled(['T001']), concerns } as unknown as ViewerState;
        navState.value = mockNavState({ landing: 'document', activityPanelEnabled: true });
        const container = document.createElement('div');
        render(<RunStrip />, container);
        return container.querySelector<HTMLElement>('[data-fact="concerns"]');
    };
    const solved = { note: 'b', resolved: { how: 'fixed' } };

    it('counts only open concerns, and none when all are solved', () => {
        expect(drawn([{ note: 'a' }, solved])?.textContent).toBe('1 concern');
        expect(drawn([solved])).toBeNull();
    });

    it('opens the Overview at the concerns on the first press, and tells the host', async () => {
        const sent: unknown[] = [];
        setActionHandler(action => sent.push(action));
        Element.prototype.scrollIntoView = jest.fn();
        window.matchMedia = jest.fn().mockReturnValue({ matches: true });
        viewerMode.value = 'document';
        viewerState.value = { ...journaled(['T001']), concerns: [{ note: 'a' }] } as unknown as ViewerState;
        const container = document.body.appendChild(document.createElement('div'));
        render(<App />, container);
        container.querySelector<HTMLElement>('[data-fact="concerns"] button')!.click();
        await new Promise(done => requestAnimationFrame(done));
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Concerns');
        expect(sent).toContainEqual({ type: 'overviewChosen' });
        render(null, container);
        container.remove();
        viewerMode.value = null;
    });
});

describe('the header task count', () => {
    it('reads ticked boxes out of every task, not out of the tasks journaled so far', () => {
        navState.value = mockNavState({ taskCompletionPercent: 50, taskCounts: { checked: 3, total: 6 } });
        viewerState.value = journaled(['T001', 'T002', 'T003']);

        expect(tasksFact()).toBe('50% tasks');
    });

    it('uses the same percentage format when every task is done, with or without counts', () => {
        navState.value = mockNavState({ taskCompletionPercent: 100, taskCounts: { checked: 62, total: 62 } });
        viewerState.value = journaled(['T001']);
        expect(tasksFact()).toBe('100% tasks');

        navState.value = mockNavState({ taskCompletionPercent: 100 });
        expect(tasksFact()).toBe('100% tasks');
    });

    it('falls back to the percentage the rail shows when no counts were sent', () => {
        navState.value = mockNavState({ taskCompletionPercent: 50 });
        viewerState.value = journaled(['T001', 'T002', 'T003']);

        expect(tasksFact()).toBe('50% tasks');
    });

    it('says nothing about tasks before any exist', () => {
        navState.value = mockNavState({ taskCompletionPercent: 0, taskCounts: { checked: 0, total: 0 } });
        viewerState.value = journaled([]);

        expect(tasksFact()).toBeUndefined();
    });
});

describe('the converge fact', () => {
    const withConverge = (converge: ConvergeResult | undefined): ViewerState =>
        ({ ...journaled([]), status: 'implemented', converge } as ViewerState);
    const result = (over: Partial<ConvergeResult>): ConvergeResult =>
        ({ outcome: 'gaps', passCount: 1, passes: [], addedTasks: [], openAdded: 3, ...over });
    const convergeFact = () => {
        const container = document.createElement('div');
        render(<RunStrip />, container);
        const el = container.querySelector('[data-fact="converge"]');
        const out = { text: el?.textContent ?? null, warning: el?.classList.contains('run-strip__fact--warning') ?? false };
        render(null, container);
        return out;
    };

    it('says how many tasks converge added, as a warning', () => {
        navState.value = mockNavState({});
        viewerState.value = withConverge(result({ openAdded: 3 }));
        expect(convergeFact()).toEqual({ text: '3 added by converge', warning: true });
    });

    it('says nothing is missing after a clean pass', () => {
        navState.value = mockNavState({});
        viewerState.value = withConverge(result({ outcome: 'clean', openAdded: 0 }));
        expect(convergeFact()).toEqual({ text: 'converge found nothing missing', warning: false });
    });

    it('says nothing when converge never ran', () => {
        navState.value = mockNavState({});
        viewerState.value = withConverge(undefined);
        expect(convergeFact().text).toBeNull();
    });

    it('shows the same count in the fact, the Tasks badge and the footer', () => {
        const converge = result({ openAdded: 3 });
        navState.value = mockNavState({});
        viewerState.value = {
            ...withConverge(converge),
            footer: [{ id: 'implement-gaps', label: 'Implement 3 new tasks', scope: 'spec', tooltip: 't' }],
        } as ViewerState;
        const tasksDoc: SpecDocument = {
            type: 'tasks', label: 'Tasks', fileName: 'tasks.md', filePath: '/x/tasks.md',
            exists: true, isCore: true, category: 'core',
        };
        const strip = document.createElement('div');
        const tab = document.createElement('div');
        const footer = document.createElement('div');
        render(<RunStrip />, strip);
        render(
            <StepTab
                doc={tasksDoc} index={2} currentDoc="tasks" taskCompletionPercent={0}
                isViewingRelatedDoc={false} parentPhaseForRelated="tasks"
                convergeAdded={viewerState.value?.converge?.openAdded} onClick={() => undefined}
            />,
            tab,
        );
        render(<FooterActions initialSpecStatus="implemented" />, footer);
        try {
            expect(strip.querySelector('[data-fact="converge"]')?.textContent).toBe('3 added by converge');
            expect(tab.querySelector('.step-tab__converge')?.textContent).toBe('+3');
            expect(footer.textContent).toContain('Implement 3 new tasks');
            expect(footer.querySelector('.footer-context')?.textContent).toBe('Converge added 3 tasks');
        } finally {
            render(null, strip);
            render(null, tab);
            render(null, footer);
        }
    });
});
