import type { Meta, StoryObj } from '@storybook/preact';
import { InteractiveViewer, vsFromContext, type DocSet, type SpecContextData } from './viewerHarness';

/** A spec whose text is not the one last reviewed, with the plan reviewed after it. */
const meta: Meta = {
    title: 'VS Code Extension/Spec Viewer/Changed since review',
    parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj;

const docs: DocSet = {
    spec: { label: 'Specification', md: '# Feature Specification: Saved filters\n\n## Requirements\n\n- **FR-001**: The board restores the last filters on reload.' },
    plan: { label: 'Plan', md: '# Implementation Plan: Saved filters\n\n## Summary\n\nKeep the active filters across reloads.' },
};

const ctx: SpecContextData = {
    specName: 'saved-filters',
    branch: 'feat/700-saved-filters',
    currentStep: 'plan',
    status: 'planned',
    intent: 'Keep the active filters across reloads',
    history: [{ step: 'specify', kind: 'start', at: '2026-12-18T09:00:00Z' }] as SpecContextData['history'],
};

const viewer = (doc: string, extraNav = {}) => (
    <InteractiveViewer
        ctx={ctx}
        docs={docs}
        initialDoc={doc}
        view="document"
        vs={vsFromContext(ctx, [{ id: 'approve', label: 'Next: Tasks', scope: 'step', tooltip: 'Approve the plan' }])}
        extraNav={{ reviewChanges: { spec: { reviewedAt: '2026-12-18T10:00:00Z' } }, ...extraNav }}
    />
);

export const Spec: Story = { render: () => viewer('spec') };
export const PlanIsCurrent: Story = { name: 'The plan is still current', render: () => viewer('plan') };
export const StaleToo: Story = {
    name: 'Changed and older than the spec',
    render: () => viewer('plan', {
        reviewChanges: { plan: { reviewedAt: '2026-12-18T10:00:00Z' } },
        stalenessMap: { plan: { isStale: true, staleReason: 'The spec changed after the plan.', newerUpstream: 'Specification' } },
    }),
};
