import type { Meta, StoryObj } from '@storybook/preact';
import { useEffect } from 'preact/hooks';
import type { WorkflowRunView } from 'speckit-viewer/contract';
import { InteractiveViewer, vsFromContext, type DocSet, type SpecContextData } from './viewerHarness';
import { setupDocReview } from 'speckit-viewer/view/docReview';
import type { SerializedFooterAction, ViewerState } from '../types';

/** A spec with comments, a quiet run and every review part, opened from its own worktree and from another one. */
const meta: Meta = {
    title: 'VS Code Extension/Spec Viewer/Spec from another worktree',
    parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj;

const docs: DocSet = {
    spec: {
        label: 'Specification',
        md: [
            '# Feature Specification: Saved filters',
            '',
            '## Decisions needed',
            '',
            '- **Problem:** People rebuild the same three filters every morning.',
            '- **Check this assumption:** Nobody shares filters today.',
            '',
            '## Requirements',
            '',
            '- **FR-001**: The board restores the last filters on reload.',
        ].join('\n'),
    },
    plan: {
        label: 'Plan',
        md: [
            '# Implementation Plan: Saved filters',
            '',
            '## Summary',
            '',
            'Keep the active filters across reloads.',
            '',
            '- **Option A (recommended):** Local storage. One key per board. Costs: filters stay on one machine.',
            '- **Option B:** URL query. Filters ride in the link. Costs: long links.',
        ].join('\n'),
    },
    tasks: { label: 'Tasks', md: '# Tasks\n\n## Phase 1: Store\n\n- [x] **T001** Save the filters `src/filters.ts`\n- [ ] **T002** Read them back `src/board.ts`' },
    verify: {
        label: 'Verify',
        parentStep: 'tasks',
        md: '# Verify by hand\n\n## Steps\n\n- [x] **Do:** Pick the "Mine" filter.\n  **See:** Only your cards show.\n- [ ] **Do:** Reload the page.\n  **See:** The filter is still on.',
    },
};

const ctx: SpecContextData = {
    specName: 'saved-filters',
    branch: 'feat/700-saved-filters',
    currentStep: 'implement',
    status: 'implementing',
    intent: 'Keep the active filters across reloads',
    history: [{ step: 'specify', kind: 'start', at: '2026-12-18T09:00:00Z' }] as SpecContextData['history'],
};

const footer: SerializedFooterAction[] = [
    { id: 'regenerate', label: 'Regenerate', scope: 'step', tooltip: 'Run this step again' },
    { id: 'archive', label: 'Archive', scope: 'spec', tooltip: 'Archive this spec' },
];

const comment = (id: string, doc: string, line: number, blockText: string, text: string) => ({
    id, doc, anchor: { heading: null, blockText, line }, comment: text, status: 'pending', createdAt: '2026-12-18T10:00:00Z',
});

const review = {
    openQuestions: 1,
    decisions: [
        { id: 'plan-option', decision: 'Option A: Local storage' },
        { id: 'review-spec-check-this-assumption', decision: 'Kept: Nobody shares filters today.' },
    ],
    reviewComments: [
        comment('c1', 'spec', 5, '- **Problem:** People rebuild the same three filters every morning.', 'Say how many people.'),
        comment('c2', 'spec', 6, '- **Check this assumption:** Nobody shares filters today.', 'Ask support.'),
    ],
} as unknown as Partial<ViewerState>;

function Viewer({ otherWorktree, doc = 'spec', view = 'document', workflowRun }: { otherWorktree?: string; doc?: string; view?: 'overview' | 'document'; workflowRun?: WorkflowRunView }) {
    if (otherWorktree) document.body.dataset.readOnly = 'true';
    else delete document.body.dataset.readOnly;
    useEffect(() => {
        setupDocReview();
        return () => {
            delete document.body.dataset.readOnly;
        };
    }, []);
    return (
        <InteractiveViewer
            ctx={ctx}
            docs={docs}
            initialDoc={doc}
            view={view}
            vs={vsFromContext(ctx, otherWorktree ? [] : footer, review)}
            extraNav={{
                otherWorktree,
                workflowRun,
                runRecovery: { show: true, mode: 'stalled', message: 'Quiet for 40 minutes', minutesQuiet: 40 },
                stalenessMap: { plan: { isStale: true, staleReason: 'The spec changed after the plan.', newerUpstream: 'Specification' } },
            }}
        />
    );
}

const OTHER = 'feat/700-saved-filters';

export const Spec: Story = { render: () => <Viewer otherWorktree={OTHER} /> };
export const Plan: Story = { render: () => <Viewer otherWorktree={OTHER} doc="plan" /> };
export const Verify: Story = { render: () => <Viewer otherWorktree={OTHER} doc="verify" /> };
export const Overview: Story = { render: () => <Viewer otherWorktree={OTHER} view="overview" /> };
export const RunWaits: Story = {
    name: 'Its run waits for a review',
    render: () => <Viewer otherWorktree={OTHER} workflowRun={{ runId: '18f0bf55', workflow: 'SpecKit Companion', step: 'review-spec', state: 'review', message: 'Review the spec before planning.', choices: ['approve', 'reject'] }} />,
};
export const OwnWorktree: Story = { name: 'The same spec in its own worktree', render: () => <Viewer /> };
