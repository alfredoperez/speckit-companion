/**
 * Storybook coverage for the spec-viewer footer.
 *
 * The footer is a pure function of one `viewerState` snapshot (single-source
 * model). Every story drives `viewerState.footer`. `navState` only supplies the
 * workflow-derived `enhancementButtons`. There is a single render shape now:
 * `CatalogFooter`. The in-flight "Generating…" pill was removed (#277 Child 4) —
 * the spinning step tab carries the in-flight signal — and while the current
 * step is in flight the footer suppresses the forward-motion button.
 *
 * Story names use the visible status label only; no parens, no extra
 * annotations.
 */

import { useLayoutEffect } from 'preact/hooks';
import type { Meta, StoryObj } from '@storybook/preact';
import type { WorkflowRunView } from 'speckit-viewer/contract';
import { navState, pendingRefinements, viewerState } from '../signals';
import type { Refinement, ViewerState } from '../types';
import { FooterActions } from './FooterActions';
import { mockNavState } from './__stories__/mockData';

const meta: Meta<typeof FooterActions> = {
    title: 'VS Code Extension/Spec Viewer/Footer actions',
    component: FooterActions,
};
export default meta;

type Story = StoryObj<typeof FooterActions>;

interface FooterEntry {
    id: string;
    label: string;
    scope: 'spec' | 'step';
    tooltip: string;
    words?: 'optional' | 'required';
    parts?: Array<{ id: string; label: string }>;
}

// Single-source viewerState factory. The footer reads everything here; defaults
// represent a paused (not-generating) step.
const baseViewerState = (
    status: string,
    activeStep: string,
    footer: FooterEntry[],
    extra: Partial<ViewerState> = {},
): ViewerState =>
    ({
        status,
        activeStep,
        steps: {},
        pulse: null,
        highlights: [],
        activeSubstep: null,
        footer,
        history: [],
        stepHistory: {},
        ...extra,
    }) as ViewerState;

// In-flight factory: an in-flight status (specifying / planning / tasking /
// implementing) makes the footer drop the forward-motion button — the spinning
// step tab carries the in-flight signal instead. Only Regenerate (+ closure /
// refine actions) remain.
const inFlightViewerState = (
    status: string,
    activeStep: string,
    footer: FooterEntry[],
): ViewerState => {
    const startedAt = new Date().toISOString();
    return baseViewerState(status, activeStep, footer, {
        stepHistory: { [activeStep]: { startedAt, completedAt: null } },
    });
};

const pauseFooter = (forwardLabel: string): FooterEntry[] => [
    { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 'Re-run only the current step' },
    { id: 'approve', label: forwardLabel, scope: 'step', tooltip: 'Approve this step and continue' },
];

const finalApprovalFooter: FooterEntry[] = [
    { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
    { id: 'complete', label: 'Mark complete', scope: 'spec', tooltip: 'Mark this spec as completed' },
    { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 'Re-run only the current step' },
];

// `✨ Refine (n)` is not a catalogue action: it shows while comments are pending.
const pendingComment = (lineNum: number): Refinement => ({
    id: `r${lineNum}`,
    lineNum,
    lineContent: `Line ${lineNum}`,
    comment: 'Tighten this up',
    lineType: 'paragraph',
    status: 'pending',
});

function FooterWithRefine({ status }: { status: string }) {
    useLayoutEffect(() => {
        pendingRefinements.value = [pendingComment(12), pendingComment(28)];
        return () => {
            pendingRefinements.value = [];
        };
    }, []);
    return <FooterActions initialSpecStatus={status} />;
}

// ── Pause-stage catalog stories (one per canonical pause status) ────────────

export const Specified: Story = {
    name: 'Specified',
    render: () => {
        navState.value = mockNavState({ specStatus: 'specified' });
        viewerState.value = baseViewerState('specified', 'specify', pauseFooter('Run plan'));
        return <FooterActions initialSpecStatus="specified" />;
    },
};

export const SpecifiedWithRefine: Story = {
    name: 'Specified With Refine',
    render: () => {
        navState.value = mockNavState({ specStatus: 'specified' });
        viewerState.value = baseViewerState('specified', 'specify', pauseFooter('Run plan'));
        return <FooterWithRefine status="specified" />;
    },
};

export const Planned: Story = {
    name: 'Planned',
    render: () => {
        navState.value = mockNavState({ specStatus: 'planned' });
        viewerState.value = baseViewerState('planned', 'plan', pauseFooter('Run tasks'));
        return <FooterActions initialSpecStatus="planned" />;
    },
};

export const PlannedWithRefine: Story = {
    name: 'Planned With Refine',
    render: () => {
        navState.value = mockNavState({ specStatus: 'planned' });
        viewerState.value = baseViewerState('planned', 'plan', pauseFooter('Run tasks'));
        return <FooterWithRefine status="planned" />;
    },
};

export const TasksCreated: Story = {
    name: 'Tasks Created',
    render: () => {
        navState.value = mockNavState({ specStatus: 'ready-to-implement' });
        viewerState.value = baseViewerState('ready-to-implement', 'tasks', pauseFooter('Run implement'));
        return <FooterActions initialSpecStatus="ready-to-implement" />;
    },
};

export const TasksCreatedWithRefine: Story = {
    name: 'Tasks Created With Refine',
    render: () => {
        navState.value = mockNavState({ specStatus: 'ready-to-implement' });
        viewerState.value = baseViewerState('ready-to-implement', 'tasks', pauseFooter('Run implement'));
        return <FooterWithRefine status="ready-to-implement" />;
    },
};

export const Implemented: Story = {
    name: 'Implemented',
    render: () => {
        navState.value = mockNavState({ specStatus: 'implemented' });
        viewerState.value = baseViewerState('implemented', 'implement', finalApprovalFooter);
        return <FooterActions initialSpecStatus="implemented" />;
    },
};

export const ImplementedOptionalCommandsHidden: Story = {
    name: 'Implemented — optional commands suppressed',
    render: () => {
        // Optional refinement commands are defined, but the spec is at the
        // closure gate (footer has `complete`), so Clarify/Checklist/Analyze
        // must NOT render — there's nothing left to refine.
        navState.value = mockNavState({
            specStatus: 'implemented',
            enhancementButtons: [
                { label: 'Checklist', command: '/speckit.checklist', icon: '⚡', tooltip: 'Generate a checklist' },
                { label: 'Analyze', command: '/speckit.analyze', icon: '⚡', tooltip: 'Analyze the spec' },
            ],
        });
        viewerState.value = baseViewerState('implemented', 'implement', finalApprovalFooter);
        return <FooterActions initialSpecStatus="implemented" />;
    },
};

export const Completed: Story = {
    name: 'Completed',
    render: () => {
        navState.value = mockNavState({ specStatus: 'completed' });
        viewerState.value = baseViewerState('completed', 'implement', [
            { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
            { id: 'reactivate', label: 'Reactivate', scope: 'spec', tooltip: 'Reactivate archived spec' },
        ]);
        return <FooterActions initialSpecStatus="completed" />;
    },
};

export const SplitIntoSlices: Story = {
    name: 'Split into slices',
    render: () => {
        navState.value = mockNavState({ specStatus: 'draft' });
        viewerState.value = baseViewerState('draft', 'specify', [
            { id: 'open-slice', label: 'Open the next slice', scope: 'spec', tooltip: 'This spec is split into slices, and each one runs its own steps' },
        ]);
        return <FooterActions initialSpecStatus="draft" />;
    },
};

export const Archived: Story = {
    name: 'Archived',
    render: () => {
        navState.value = mockNavState({ specStatus: 'archived' });
        viewerState.value = baseViewerState('archived', 'implement', [
            { id: 'reactivate', label: 'Reactivate', scope: 'spec', tooltip: 'Reactivate archived spec' },
        ]);
        return <FooterActions initialSpecStatus="archived" />;
    },
};

// ── In-flight state ────────────────────────────────────────────────────────
// While the current step is in flight the footer suppresses its forward-motion
// button (Approve / next-step start) — only Regenerate remains. The spinning
// step tab (StepTab stories) carries the "actively working" signal now; the old
// "Generating…" footer pill was removed (#277 Child 4).

export const InFlightPlanning: Story = {
    name: 'In-flight — Planning',
    render: () => {
        navState.value = mockNavState({ specStatus: 'planning' });
        viewerState.value = inFlightViewerState('planning', 'plan', pauseFooter('Run tasks'));
        return <FooterActions initialSpecStatus="planning" />;
    },
};

export const InFlightTasking: Story = {
    name: 'In-flight — Tasking',
    render: () => {
        navState.value = mockNavState({ specStatus: 'tasking' });
        viewerState.value = inFlightViewerState('tasking', 'tasks', pauseFooter('Run implement'));
        return <FooterActions initialSpecStatus="tasking" />;
    },
};

export const InFlightImplementing: Story = {
    name: 'In-flight — Implementing',
    render: () => {
        navState.value = mockNavState({ specStatus: 'implementing' });
        viewerState.value = inFlightViewerState('implementing', 'implement', pauseFooter('Mark complete'));
        return <FooterActions initialSpecStatus="implementing" />;
    },
};

export const RunningNarrowMenu: Story = {
    name: 'In-flight — narrow menu open',
    render: () => {
        navState.value = mockNavState({ specStatus: 'planning' });
        viewerState.value = inFlightViewerState('planning', 'plan', pauseFooter('Run tasks'));
        useLayoutEffect(() => {
            document.querySelector<HTMLButtonElement>('.action-wrap > button')?.click();
        }, []);
        return (
            <div class="viewer-container" style={{ width: '380px', height: '220px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                <FooterActions initialSpecStatus="planning" />
            </div>
        );
    },
};

export const ConvergeFoundGaps: Story = {
    name: 'Converge found gaps',
    render: () => {
        navState.value = mockNavState({ specStatus: 'implemented' });
        viewerState.value = baseViewerState('implemented', 'converge', [
            { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
            { id: 'converge', label: 'Converge', scope: 'spec', tooltip: 'Check the code against this spec' },
            { id: 'implement-gaps', label: 'Implement 3 new tasks', scope: 'spec', tooltip: 'Build the tasks converge added to tasks.md' },
            { id: 'open-tasks', label: 'Open tasks', scope: 'spec', tooltip: 'Read the tasks converge added' },
        ], {
            converge: { outcome: 'gaps', passCount: 1, passes: [{ index: 1, outcome: 'gaps', addedIds: ['T013', 'T014', 'T015'] }], addedTasks: [], openAdded: 3 },
        });
        return <FooterActions initialSpecStatus="implemented" />;
    },
};

export const CompletedByCleanConverge: Story = {
    name: 'Completed by a clean converge',
    render: () => {
        navState.value = mockNavState({ specStatus: 'completed' });
        viewerState.value = baseViewerState('completed', 'converge', [
            { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
            { id: 'reactivate', label: 'Reactivate', scope: 'spec', tooltip: 'Reactivate archived spec' },
            { id: 'converge', label: 'Converge again', scope: 'spec', tooltip: 'Check the code against this spec' },
        ], {
            converge: { outcome: 'clean', passCount: 2, passes: [], addedTasks: [], openAdded: 0 },
        });
        return <FooterActions initialSpecStatus="completed" />;
    },
};

export const NarrowMenu: Story = {
    name: 'Narrow pane, menu open',
    render: () => {
        navState.value = mockNavState({ specStatus: 'implemented' });
        viewerState.value = baseViewerState('implemented', 'implement', [
            { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 'Run this step again' },
            { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
            { id: 'complete', label: 'Mark complete', scope: 'spec', tooltip: 'Close this spec' },
        ]);
        useLayoutEffect(() => {
            document.querySelector<HTMLButtonElement>('.action-wrap > button')?.click();
        }, []);
        return (
            <div class="viewer-container" style={{ width: '380px', height: '320px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                <FooterActions initialSpecStatus="implemented" />
            </div>
        );
    },
};

const sayMoreFooter: FooterEntry[] = [
    { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 'Re-run only the current step', words: 'optional' },
    {
        id: 'approve', label: 'Run implement', scope: 'step', tooltip: 'Approve this step and continue', words: 'optional',
        parts: [
            { id: 'Phase 2: Foundational', label: 'Phase 2: Foundational, 2 open' },
            { id: 'Phase 3: User Story 1 - Pay by card (Priority: P1)', label: 'User Story 1 - Pay by card, 5 open' },
            { id: 'Phase 4: User Story 2 - Refund a payment (Priority: P2)', label: 'User Story 2 - Refund a payment, 4 open' },
        ],
    },
    { id: 'amend', label: 'Change this spec', scope: 'spec', tooltip: 'Edit the spec in place, and plan again only when a requirement changed', words: 'required' },
];

function SayMoreFooter({ press, width = '760px', footer = sayMoreFooter, status = 'ready-to-implement', step = 'tasks' }: {
    press: string[]; width?: string; footer?: FooterEntry[]; status?: string; step?: string;
}) {
    navState.value = mockNavState({ specStatus: status });
    // Every story here shows a step whose last run has ended.
    viewerState.value = baseViewerState(status, step, footer, {
        stepHistory: { [step]: { startedAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-01T00:05:00Z' } },
    });
    useLayoutEffect(() => {
        const timers = press.map((selector, i) => setTimeout(() => document.querySelector<HTMLElement>(selector)?.click(), 50 * (i + 1)));
        return () => timers.forEach(clearTimeout);
    }, []);
    return (
        <div class="viewer-container" style={{ width, height: '360px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
            <FooterActions initialSpecStatus={status} />
        </div>
    );
}

export const SayMoreToImplement: Story = {
    name: 'Say more · build one part',
    render: () => <SayMoreFooter press={['.actions-right .action-split__more']} />,
};

export const SayMoreNarrow: Story = {
    name: 'Say more · narrow pane',
    render: () => <SayMoreFooter width="380px" press={['.actions-right .action-split__more']} />,
};

export const ChangeThisSpecInTheMenu: Story = {
    name: 'Say more · Change this spec in the menu',
    render: () => <SayMoreFooter press={['.action-wrap > button']} />,
};

export const ChangeThisSpec: Story = {
    name: 'Say more · Change this spec',
    render: () => <SayMoreFooter press={['.action-wrap > button', '.action-menu button:not(.action-menu__narrow)']} />,
};

export const AfterOnePart: Story = {
    name: 'Say more · after a build of one part',
    render: () => (
        <SayMoreFooter press={[]} status="implementing" step="implement" footer={[
            sayMoreFooter[0]!,
            { ...sayMoreFooter[1]!, id: 'implement-gaps', label: 'Implement 9 open tasks', scope: 'spec', tooltip: 'Build the tasks that are still open in tasks.md' },
        ]} />
    ),
};

const runStory = (run: Partial<WorkflowRunView>): Story => ({
    render: () => {
        viewerState.value = baseViewerState('specified', 'specify', []);
        navState.value = {
            ...mockNavState(), workflowRun: {
                runId: '18f0bf55', workflow: 'SpecKit Companion', step: 'review-spec', state: 'review',
                message: 'Review the spec before planning.', choices: ['approve', 'reject'], ...run,
            },
        };
        return <FooterActions initialSpecStatus="specified" />;
    },
});
export const RunWaitsForReview = runStory({});
export const RunReviewTurnedDown = runStory({ rejected: true });
export const RunFailed = runStory({ state: 'failed', step: 'plan', message: 'Command exited with code 1.', choices: [] });
export const RunWaitsInAnotherTerminal = runStory({ elsewhere: true });

/** The words beside the buttons show whole, or not at all when the pane has no room for them. */
export const NoRoomForTheWords: Story = {
    render: () => {
        viewerState.value = baseViewerState('completed', 'implement', [
            { id: 'converge', label: 'Converge', scope: 'spec', tooltip: 'Check the code against the spec' },
            { id: 'open-tasks', label: 'Open tasks', scope: 'spec', tooltip: 'Open tasks.md' },
            { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
            { id: 'reactivate', label: 'Reactivate', scope: 'spec', tooltip: 'Open it again' },
        ]);
        navState.value = mockNavState({ specStatus: 'completed' });
        return <FooterActions initialSpecStatus="completed" />;
    },
};
