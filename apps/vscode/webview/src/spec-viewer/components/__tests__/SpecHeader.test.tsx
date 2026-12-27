/**
 * @jest-environment jsdom
 */

import { render } from 'preact';
import { SpecHeader } from '../SpecHeader';
import { markdownHtml, navState, viewerState } from '../../signals';
import { mockNavState } from '../__stories__/mockData';
import type { NavState, ViewerState } from '../../types';

function renderInto(): HTMLDivElement {
    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<SpecHeader />, container);
    return container;
}

function cleanup(container: HTMLDivElement) {
    render(null, container);
    container.remove();
}

beforeEach(() => {
    viewerState.value = null;
});

describe('the status badge tooltip', () => {
    it('says nothing when there is no created date to add', () => {
        navState.value = mockNavState({
            badgeText: 'DRAFT',
            createdDate: null,
            branch: null,
            specContextName: 'Payments Core',
        });
        const container = renderInto();
        const badge = container.querySelector('.spec-badge');

        expect(badge?.textContent).toBe('DRAFT');
        expect(badge?.hasAttribute('title')).toBe(false);

        cleanup(container);
    });

    it('still names the created date when there is one', () => {
        navState.value = mockNavState({
            badgeText: 'COMPLETED',
            createdDate: 'Apr 4, 2026',
        });
        const container = renderInto();

        expect(container.querySelector('.spec-badge')?.getAttribute('title'))
            .toBe('COMPLETED · Apr 4, 2026');

        cleanup(container);
    });
});

describe('the pulse of the status badge', () => {
    const state = (completedAt: string | null) => ({ status: 'implementing', stepHistory: { implement: { startedAt: '2026-12-01T10:00:00Z', completedAt } } }) as unknown as ViewerState;
    const pulses = (vs: ViewerState, nav: Partial<NavState> = {}) => {
        viewerState.value = vs;
        navState.value = mockNavState(nav);
        const container = renderInto();
        const on = container.querySelector('.spec-badge')!.classList.contains('is-working');
        cleanup(container);
        return on;
    };

    it('runs only while a run is going', () => {
        expect(pulses(state(null))).toBe(true);
        expect(pulses(state('2026-12-01T10:05:00Z'))).toBe(false);
        expect(pulses(state(null), { live: false })).toBe(false);
        expect(pulses(state(null), { runRecovery: { show: true, mode: 'stalled', message: '', minutesQuiet: 40 } })).toBe(false);
        expect(pulses({ ...state(null), planQuestion: { question: 'Which?', answers: [] } } as unknown as ViewerState)).toBe(false);
        expect(pulses({ ...state(null), status: 'implemented' } as unknown as ViewerState)).toBe(false);
    });

    it('marks a wait as waiting and running checks as running, never as the other', () => {
        const badge = (over: object): string => {
            navState.value = mockNavState({});
            viewerState.value = { ...state(null), ...over } as unknown as ViewerState;
            return renderInto().querySelector('.spec-badge')!.className;
        };
        expect(badge({ planQuestion: { question: 'Which?', answers: [] } })).toContain('spec-badge--waiting');
        expect(badge({ status: 'implemented', checksRunning: true })).toContain('spec-badge--implementing');
    });
});

describe('the title from the document', () => {
    afterEach(() => { markdownHtml.value = ''; });

    it('leads with the document heading and keeps the folder slug as an id chip', () => {
        navState.value = mockNavState({ specContextName: 'iris-history-monitor-002-new-ui' });
        markdownHtml.value = '<h1 class="lg-sp-title" id="x">Feature Specification: IRIS New UI</h1>';
        const container = renderInto();

        expect(container.querySelector('.spec-header-title')?.textContent).toBe('IRIS New UI');
        expect(container.querySelector('.spec-header-id')?.textContent).toBe('iris-history-monitor-002-new-ui');

        cleanup(container);
    });

    it('drops a short "Spec:" prefix the same way', () => {
        navState.value = mockNavState({ specContextName: 'Demo — Specified' });
        markdownHtml.value = '<h1>Spec: Demo — Dark Mode Toggle</h1>';
        const container = renderInto();

        expect(container.querySelector('.spec-header-title')?.textContent).toBe('Demo — Dark Mode Toggle');

        cleanup(container);
    });

    it('falls back to the folder name when the document has no heading', () => {
        navState.value = mockNavState({ specContextName: 'Some Spec' });
        markdownHtml.value = '<p>no heading</p>';
        const container = renderInto();

        expect(container.querySelector('.spec-header-title')?.textContent).toBe('Some Spec');
        expect(container.querySelector('.spec-header-id')).toBeNull();

        cleanup(container);
    });
});

describe('the title', () => {
    it('renders an authored heading verbatim, preserving deliberate internal casing', () => {
        navState.value = mockNavState({
            specContextName: 'SpecKit Extension Capture',
            titleFromHeading: true,
        });
        const container = renderInto();

        expect(container.querySelector('.spec-header-title')?.textContent)
            .toBe('SpecKit Extension Capture');

        cleanup(container);
    });

    it('renders an acronym-cased feature name unchanged, never re-mangling it', () => {
        navState.value = mockNavState({ specContextName: 'CLI Install Nudge' });
        const container = renderInto();

        expect(container.querySelector('.spec-header-title')?.textContent)
            .toBe('CLI Install Nudge');

        cleanup(container);
    });
});

describe('the assistant a spec was sent to', () => {
    it('shows the name it was given', () => {
        navState.value = mockNavState({ specContextName: 'Payments Core', assistantName: 'Claude Code' });
        const container = renderInto();

        expect(container.querySelector('.spec-header-assistant')?.textContent).toBe('Claude Code');

        cleanup(container);
    });

    it('is absent when none was recorded', () => {
        navState.value = mockNavState({ specContextName: 'Payments Core', branch: 'main' });
        const container = renderInto();

        expect(container.querySelector('.spec-header-assistant')).toBeNull();
        expect(container.querySelector('.spec-header-terminal-btn')).toBeNull();

        cleanup(container);
    });

    it('still renders when the name is the only header fact', () => {
        navState.value = mockNavState({
            specContextName: 'Payments Core',
            badgeText: null,
            branch: null,
            createdDate: null,
            assistantName: 'Codex CLI',
        });
        const container = renderInto();

        expect(container.querySelector('.spec-header-assistant')).not.toBeNull();

        cleanup(container);
    });
});

describe('the Show terminal button', () => {
    it('asks the extension to reveal the terminal', () => {
        const postMessage = jest.fn();
        (globalThis as unknown as { vscode: unknown }).vscode = { postMessage };
        navState.value = mockNavState({ specContextName: 'Payments Core', hasTerminal: true });
        const container = renderInto();

        container.querySelector<HTMLButtonElement>('.spec-header-terminal-btn')?.click();

        expect(postMessage).toHaveBeenCalledWith({ type: 'showTerminal' });

        cleanup(container);
    });

    it('is absent without a live terminal', () => {
        navState.value = mockNavState({ specContextName: 'Payments Core', assistantName: 'Claude Code' });
        const container = renderInto();

        expect(container.querySelector('.spec-header-terminal-btn')).toBeNull();

        cleanup(container);
    });
});

describe('the badge of a bug page', () => {
    it.each([
        ['review', 'WAITING FOR YOUR REVIEW', 'spec-badge--report-review'],
        ['to-fix', 'TO FIX', 'spec-badge--report-to-fix'],
    ] as const)('takes the %s tone', (badgeTone, badgeText, tone) => {
        navState.value = mockNavState({ badgeText, specStatus: 'active', report: { kind: 'bug', badgeTone } });
        const container = renderInto();
        const badge = container.querySelector('.spec-badge');
        expect(badge?.textContent).toBe(badgeText);
        expect(badge?.classList.contains(tone)).toBe(true);
        expect(badge?.classList.contains('spec-badge--active')).toBe(false);
        cleanup(container);
    });
});

describe('the header title', () => {
    afterEach(() => { markdownHtml.value = ''; });

    it("keeps the spec's own title on every tab, with the id chip beside it", () => {
        for (const html of ['<h1>Feature Specification: Starred todos</h1>', '<blockquote>See the spec</blockquote>', '<h1>Tasks</h1>']) {
            navState.value = mockNavState({ specTitle: 'Starred todos', specContextName: '001 Starred Todos Filter', titleFromHeading: false });
            markdownHtml.value = html;
            const container = renderInto();

            expect(container.querySelector('.spec-header-title')?.textContent).toBe('Starred todos');
            expect(container.textContent).toContain('001 Starred Todos Filter');

            cleanup(container);
        }
    });

    it('drops the id chip when it only differs from the title by case', () => {
        navState.value = mockNavState({ specTitle: 'Starred todos and filter', specContextName: 'Starred Todos And Filter', titleFromHeading: false });
        const container = renderInto();

        expect(container.textContent?.match(/starred todos and filter/gi)).toHaveLength(1);

        cleanup(container);
    });
});

describe('the open questions button', () => {
    const withQuestions = (n: number | undefined) => {
        viewerState.value = {
            status: 'specifying', activeStep: 'specify', steps: {}, pulse: null, highlights: [],
            activeSubstep: null, footer: [], history: [], stepHistory: {}, openQuestions: n,
        } as never;
    };
    afterEach(() => { viewerState.value = null; });

    it('names the count and asks the extension to clarify', () => {
        const postMessage = jest.fn();
        (globalThis as unknown as { vscode: unknown }).vscode = { postMessage };
        navState.value = mockNavState({ specContextName: 'Payments Core' });
        withQuestions(3);
        const container = renderInto();
        const button = container.querySelector<HTMLButtonElement>('.spec-header-questions-btn');

        expect(button?.textContent).toContain('3 open questions');
        button?.click();
        expect(postMessage).toHaveBeenCalledWith({ type: 'clarify', command: 'speckit.clarify' });

        cleanup(container);
    });

    it('uses the singular for one question', () => {
        navState.value = mockNavState({ specContextName: 'Payments Core' });
        withQuestions(1);
        const container = renderInto();

        expect(container.querySelector('.spec-header-questions-btn')?.textContent).toContain('1 open question');
        expect(container.querySelector('.spec-header-questions-btn')?.textContent).not.toContain('questions');

        cleanup(container);
    });

    it('shows nothing without markers', () => {
        navState.value = mockNavState({ specContextName: 'Payments Core' });
        withQuestions(undefined);
        const container = renderInto();

        expect(container.querySelector('.spec-header-questions-btn')).toBeNull();

        cleanup(container);
    });
});
