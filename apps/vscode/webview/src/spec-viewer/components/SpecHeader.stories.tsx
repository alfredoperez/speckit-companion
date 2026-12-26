import type { Meta, StoryObj } from '@storybook/preact';
import { navState, viewerState as vs } from '../signals';
import { SpecHeader } from './SpecHeader';
import { mockNavState } from './__stories__/mockData';

const meta: Meta<typeof SpecHeader> = {
    title: 'VS Code Extension/Spec Viewer/Spec header',
    component: SpecHeader,
    // Reset body[data-spec-status] before every story so a previous status
    // variant doesn't leak into the next one. Status stories below re-apply
    // the attribute via their own decorator.
    decorators: [
        (Story) => {
            document.body.removeAttribute('data-spec-status');
            return <Story />;
        },
    ],
};
export default meta;

type Story = StoryObj<typeof SpecHeader>;

/** Per-story decorator that sets body[data-spec-status] for the duration of the story. */
const withStatus = (status: string) => (Story: any) => {
    document.body.setAttribute('data-spec-status', status);
    return <Story />;
};

export const Full: Story = {
    render: () => {
        navState.value = mockNavState({
            badgeText: 'COMPLETED',
            createdDate: 'Apr 4, 2026',
            specContextName: 'Explorer Viewer Fixes',
            branch: 'main',
            docTypeLabel: 'Tasks',
        });
        return <SpecHeader />;
    },
};

export const ActiveDraft: Story = {
    render: () => {
        navState.value = mockNavState({
            badgeText: 'DRAFT',
            createdDate: 'Apr 6, 2026',
            specContextName: 'New Feature',
            branch: 'feat/new-feature',
            docTypeLabel: 'Spec',
        });
        return <SpecHeader />;
    },
};

export const WithAssistant: Story = {
    name: 'Assistant recorded',
    render: () => {
        navState.value = mockNavState({
            badgeText: 'PLANNING',
            createdDate: 'Apr 6, 2026',
            specContextName: 'New Feature',
            branch: 'feat/new-feature',
            assistantName: 'Claude Code',
        });
        return <SpecHeader />;
    },
};

export const WithAssistantAndTerminal: Story = {
    name: 'Assistant and a live terminal',
    render: () => {
        navState.value = mockNavState({
            badgeText: 'IMPLEMENTING',
            createdDate: 'Apr 6, 2026',
            specContextName: 'New Feature',
            branch: 'feat/new-feature',
            assistantName: 'Gemini CLI',
            hasTerminal: true,
        });
        return <SpecHeader />;
    },
};

export const MinimalTitle: Story = {
    render: () => {
        navState.value = mockNavState({
            badgeText: null,
            createdDate: null,
            specContextName: 'Minimal Spec',
            branch: null,
            docTypeLabel: 'Spec',
        });
        return <SpecHeader />;
    },
};

export const Empty: Story = {
    render: () => {
        navState.value = mockNavState({
            badgeText: null,
            createdDate: null,
            specContextName: null,
            branch: null,
        });
        return <SpecHeader />;
    },
};

// ── Spec-badge variants driven by body[data-spec-status] ─────
// Each sets the attribute via the `withStatus` decorator so the
// .spec-badge overrides in _content.css (lines 275–297) render.

export const StatusActive: Story = {
    decorators: [withStatus('active')],
    render: () => {
        navState.value = mockNavState({
            badgeText: 'ACTIVE',
            specContextName: 'Active Feature',
            docTypeLabel: 'Spec',
        });
        return <SpecHeader />;
    },
};

export const StatusCompleted: Story = {
    decorators: [withStatus('completed')],
    render: () => {
        navState.value = mockNavState({
            badgeText: 'COMPLETED',
            specContextName: 'Completed Feature',
            docTypeLabel: 'Tasks',
        });
        return <SpecHeader />;
    },
};

export const StatusArchived: Story = {
    decorators: [withStatus('archived')],
    render: () => {
        navState.value = mockNavState({
            badgeText: 'ARCHIVED',
            specContextName: 'Archived Feature',
            docTypeLabel: 'Spec',
        });
        return <SpecHeader />;
    },
};

export const StatusTasksDone: Story = {
    decorators: [withStatus('tasks-done')],
    render: () => {
        navState.value = mockNavState({
            badgeText: 'TASKS DONE',
            specContextName: 'All Tasks Complete',
            docTypeLabel: 'Tasks',
        });
        return <SpecHeader />;
    },
};

// ── Renamed status labels (spec 094, second pass) ─────────
// These show the friendlier visible labels for status keys
// whose default hyphen-split capitalization isn't great.

export const StatusCreatingTasks: Story = {
    name: 'Creating Tasks',
    decorators: [withStatus('tasking')],
    render: () => {
        navState.value = mockNavState({
            specContextName: 'Tasking In Progress',
            docTypeLabel: 'Tasks',
        });
        vs.value = {
            status: 'tasking',
            activeStep: 'tasks',
            steps: {},
            pulse: null,
            highlights: [],
            activeSubstep: null,
            footer: [],
        };
        return <SpecHeader />;
    },
};

export const StatusTasksCreated: Story = {
    name: 'Tasks Created',
    decorators: [withStatus('ready-to-implement')],
    render: () => {
        navState.value = mockNavState({
            specContextName: 'Ready For Build',
            docTypeLabel: 'Tasks',
        });
        vs.value = {
            status: 'ready-to-implement',
            activeStep: 'tasks',
            steps: {},
            pulse: null,
            highlights: [],
            activeSubstep: null,
            footer: [],
        };
        return <SpecHeader />;
    },
};

export const StatusImplemented: Story = {
    name: 'Implemented',
    decorators: [withStatus('implemented')],
    render: () => {
        navState.value = mockNavState({
            specContextName: 'Build Done — Awaiting Approval',
            docTypeLabel: 'Tasks',
        });
        vs.value = {
            status: 'implemented',
            activeStep: 'implement',
            steps: {},
            pulse: null,
            highlights: [],
            activeSubstep: null,
            footer: [],
        };
        return <SpecHeader />;
    },
};

// A spec that still carries open-question markers: the count opens Clarify.
export const WithOpenQuestions: Story = {
    render: () => {
        navState.value = mockNavState({
            specContextName: 'Profile Photo Upload',
            docTypeLabel: 'Specification',
        });
        vs.value = {
            status: 'specified',
            activeStep: 'specify',
            steps: {},
            pulse: null,
            highlights: [],
            activeSubstep: null,
            footer: [],
            openQuestions: 2,
        };
        return <SpecHeader />;
    },
};

// The plan stopped at a question: the button opens the row that takes the answer.
export const PlanWaitsForAnswer: Story = {
    render: () => {
        navState.value = mockNavState({
            specContextName: 'Profile Photo Upload',
            docTypeLabel: 'Specification',
        });
        vs.value = {
            status: 'planning',
            activeStep: 'plan',
            steps: {},
            pulse: null,
            highlights: [],
            activeSubstep: null,
            footer: [],
            planQuestion: { question: 'Follow the rule or make an exception?', answers: ['Follow the rule', 'Make an exception'] },
        };
        return <SpecHeader />;
    },
};
