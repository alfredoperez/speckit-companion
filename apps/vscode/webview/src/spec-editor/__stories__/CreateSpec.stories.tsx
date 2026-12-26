/**
 * Storybook stories for the Create New Spec form.
 *
 * The mock component lives in `../CreateSpecMock.tsx` so it can be
 * reused by the Viewer/Transitions/CreateSpec lifecycle entry.
 */

import type { Meta, StoryObj } from '@storybook/preact';
import { CreateSpecMock } from '../CreateSpecMock';
import '../../../styles/spec-editor.css';

const meta: Meta = {
    title: 'VS Code Extension/Create Spec',
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'The Create New Spec form (a separate webview) is what the user sees before any spec exists. ' +
                    'The Auto button (hands-off pipeline) is invoked here — the spec viewer never opens at status=draft. ' +
                    'Auto shows only when a workflow with a hands-off orchestrator (SpecKit Companion) is selected; ' +
                    'with stock SpecKit only Create Spec appears. ' +
                    'The title and subtitle explain the task, the workflow picker is a native select on its own row above the field, ' +
                    'a banner under it carries whatever the dropdown row cannot (the Companion pitch while Companion is missing, which workflow the project is on, or a custom workflow’s description), ' +
                    'with several projects open a Project select comes before it, ' +
                    'and the empty field carries all the guidance in its placeholder — including that a Jira or GitHub link on its own is enough.',
            },
        },
    },
};
export default meta;

type Story = StoryObj;

export const Empty: Story = {
    name: 'Empty (right-aligned selector, guidance placeholder)',
    render: () => <CreateSpecMock />,
};

export const OverLimit: Story = {
    name: 'Over Limit (submission blocked)',
    render: () => (
        <CreateSpecMock
            initialContent={'A very long specification that exceeds the character limit…'}
            overLimit
        />
    ),
};

export const WithDraft: Story = {
    name: 'With Draft',
    render: () => (
        <CreateSpecMock
            initialContent={
                'Add a quiet-footer mode to the spec viewer.\n\n' +
                'Goal: hide premature lifecycle actions while a step is mid-generation, ' +
                'and rename the generic Approve button to the next workflow step’s label.\n\n' +
                'Constraint: extension code only — user .vscode/settings.json should not need ' +
                'to change. Verify by reproducing the screenshot from ngx-dev-toolbar.'
            }
        />
    ),
};

export const Submitting: Story = {
    name: 'Submitting',
    render: () => (
        <CreateSpecMock
            initialContent={
                'Add a quiet-footer mode to the spec viewer.\n\n' +
                'Goal: hide premature lifecycle actions while a step is mid-generation.'
            }
            submitting
        />
    ),
};

export const StockWorkflow: Story = {
    name: 'Stock SpecKit (no Auto button)',
    render: () => (
        <CreateSpecMock
            initialContent={'Add a quiet-footer mode to the spec viewer.'}
            showAuto={false}
        />
    ),
};

export const MultiWorkflowChoice: Story = {
    name: 'Multi-Workflow Choice (custom description in the banner)',
    render: () => (
        <CreateSpecMock
            initialContent="Add a quiet-footer mode to the spec viewer."
            workflows={[
                { name: 'speckit', displayName: 'SpecKit', description: 'Standard SpecKit workflow', installed: true },
                { name: 'companion', displayName: 'SpecKit Companion', description: 'specs 60–68% leaner, same correctness', installed: true },
                { name: 'discuss-first', displayName: 'Discuss First', description: 'Talk the shape through before any document is written.', installed: true },
            ]}
            selectedWorkflow="discuss-first"
        />
    ),
};

export const CompanionOnASavedWorkflow: Story = {
    name: 'Companion on a Saved Workflow (names it, and where to change it)',
    render: () => (
        <CreateSpecMock
            initialContent="Add a quiet-footer mode to the spec viewer."
            workflows={[
                { name: 'speckit', displayName: 'SpecKit', description: 'Standard SpecKit workflow', installed: true },
                { name: 'companion', displayName: 'SpecKit Companion · turbo', description: 'specs 60–68% leaner, same correctness', installed: true, projectWorkflow: { name: 'turbo', built: true } },
            ]}
            selectedWorkflow="companion"
        />
    ),
};

export const CompanionNotInstalled: Story = {
    name: 'Companion Not Installed (install to enable)',
    render: () => (
        <CreateSpecMock
            initialContent="Add a quiet-footer mode to the spec viewer."
            showAuto={false}
            workflows={[
                { name: 'speckit', displayName: 'SpecKit', description: 'Standard SpecKit workflow', installed: true },
                { name: 'companion', displayName: 'SpecKit Companion', description: 'specs 60–68% leaner, same correctness', installed: false },
            ]}
        />
    ),
};

export const CompanionSelectedNotInstalled: Story = {
    name: 'Companion Selected but Missing (primary becomes Install)',
    render: () => (
        <CreateSpecMock
            initialContent="Add a quiet-footer mode to the spec viewer."
            workflows={[
                { name: 'speckit', displayName: 'SpecKit', description: 'Standard SpecKit workflow', installed: true },
                { name: 'companion', displayName: 'SpecKit Companion', description: 'specs 60–68% leaner, same correctness', installed: false },
            ]}
            selectedWorkflow="companion"
        />
    ),
};

export const WithAttachments: Story = {
    name: 'Attachments',
    render: () => (
        <CreateSpecMock
            initialContent="Use the attached reference states for the refreshed viewer."
            attachments={['viewer-wide.png', 'viewer-narrow.png']}
        />
    ),
};

export const Narrow: Story = {
    name: 'Narrow',
    render: () => <CreateSpecMock initialContent="Make the viewer usable in a narrow split pane." narrow />,
};

export const SeveralProjects: Story = {
    name: 'Several Projects (Project before Workflow)',
    render: () => (
        <CreateSpecMock
            initialContent="Add a checkout form with saved cards."
            projects={['architecture', 'platform-web', 'skills']}
            selectedProject="platform-web"
            selectedWorkflow="companion"
        />
    ),
};
