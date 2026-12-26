/** The spec chain card in every approved state, drawn on the Overview. */

import type { Meta, StoryObj } from '@storybook/preact';
import { ActivityPanel } from './ActivityPanel';
import { viewerState, navState } from '../signals';
import type { NavState, ViewerState } from '../types';

type Chain = NonNullable<ViewerState['specChain']>;
type ChainSpec = Chain['specs'][number];

const meta: Meta<typeof ActivityPanel> = {
    title: 'VS Code Extension/Spec Viewer/Overview/Spec chain',
    component: ActivityPanel,
    decorators: [
        Story => (
            <div style="max-width: 720px; padding: 16px; background: var(--vscode-editor-background, #1e1e1e); color: var(--vscode-foreground, #cccccc);">
                <Story />
            </div>
        ),
    ],
};
export default meta;

type Story = StoryObj<typeof ActivityPanel>;

const spec = (folder: string, name: string, rest: Partial<ChainSpec> = {}): ChainSpec =>
    ({ folder, name, isSpec: true, status: 'completed', ...rest });

const show = (open: string, specs: ChainSpec[], rest: Partial<ViewerState> = {}) => {
    viewerState.value = {
        status: specs.find(s => s.folder === open)?.status ?? 'planned', activeStep: 'plan', steps: {}, pulse: null, highlights: [],
        activeSubstep: null, footer: [], history: [], stepHistory: {}, specChain: { open, specs }, ...rest,
    };
    navState.value = { installPrompt: null } as NavState;
    return <ActivityPanel />;
};

const queue = spec('001-queue', 'Offline favorite queue');
const nine = [
    queue,
    spec('002-follows', 'Offline follows', { extends: '001-queue' }),
    spec('003-comments', 'Offline comments', { extends: '001-queue' }),
    spec('004-outbox', 'Shared offline outbox', { supersedes: '001-queue' }),
    spec('005-retry', 'Outbox retry limits', { extends: '004-outbox' }),
    spec('006-drafts', 'Offline article drafts', { extends: '004-outbox' }),
    spec('007-autosave', 'Draft autosave', { extends: '006-drafts' }),
    spec('008-history', 'Draft history', { supersedes: '007-autosave' }),
    spec('009-banner', 'Offline banner', { extends: '004-outbox', status: 'implementing' }),
];
const openFolds = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    canvasElement.querySelectorAll<HTMLDetailsElement>('.spec-chain details').forEach(d => { d.open = true; });
};

export const TwoSpecs: Story = {
    render: () => show('002-follows', [queue, spec('002-follows', 'Offline follows', { extends: '001-queue', status: 'planned' })], {
        intent: 'Queue follow/unfollow made while offline alongside favorites, and replay all in order when back online',
    }),
};

export const NineSpecs: Story = { render: () => show('006-drafts', nine) };

export const FoldsOpened: Story = { render: () => show('006-drafts', nine), play: openFolds };

const names = ['Offline favorite queue', 'Offline follows', 'Shared offline outbox', 'Outbox retry limits', 'Outbox order', 'Outbox pause',
    'Outbox badge', 'Outbox log', 'Outbox export', 'Outbox import', 'Outbox filters', 'Outbox search'];
const numbered = (i: number) => String(i + 1).padStart(3, '0');
const twelve = names.map((name, i) => spec(numbered(i), name, { ...(i ? { extends: numbered(i - 1) } : {}), status: i === 11 ? 'planned' : 'completed' }));

export const VeryLongPath: Story = { render: () => show('007', twelve) };

export const VeryLongPathOpened: Story = { render: () => show('007', twelve), play: openFolds };

export const OpenSpecReplaced: Story = { render: () => show('001-queue', nine.filter(s => !/^00[678]/.test(s.folder)).concat(spec('006-log', 'Outbox log', { extends: '004-outbox' }))) };

export const ReplacesOneExtendsAnother: Story = {
    render: () => show('004-outbox', [queue, spec('002-follows', 'Offline follows'), spec('004-outbox', 'Shared offline outbox', { supersedes: '001-queue', extends: '002-follows' })]),
};

export const FolderNotASpecHere: Story = {
    render: () => show('015-search', [
        { folder: 'specs/014-offline-reading', name: 'specs/014-offline-reading' },
        spec('015-search', 'Offline search', { extends: 'specs/014-offline-reading', status: 'planned' }),
    ]),
};

export const PointAtEachOther: Story = {
    render: () => show('002-follows', [{ ...queue, extends: '002-follows' }, spec('002-follows', 'Offline follows', { extends: '001-queue', status: 'planned' })]),
};

export const LongName: Story = {
    render: () => show('002-follows', [queue, spec('002-follows', 'Offline follows that keep their order after a long time without a connection', { extends: '001-queue', status: 'planned' })]),
};

export const NoNumbers: Story = {
    render: () => show('offline-follows', [
        spec('offline-favorites', 'Offline favorite queue'),
        spec('offline-follows', 'Offline follows', { extends: 'offline-favorites', status: 'planned' }),
    ]),
};

export const NarrowPane: Story = { render: () => <div style="max-width: 346px;">{show('006-drafts', nine)}</div> };

export const NarrowPaneNoNumbers: Story = { render: () => <div style="max-width: 346px;">{NoNumbers.render?.({}, {} as never)}</div> };

const checkout = spec('010-checkout', 'Checkout', { status: 'draft' });
const slices = [
    spec('011-pay', 'Pay by card', { parent: '010-checkout' }),
    spec('012-refund', 'Refund a payment', { parent: '010-checkout', status: 'implementing' }),
    spec('013-invoice', 'Send the monthly invoice', { parent: '010-checkout', status: 'draft' }),
];
const roadmap = (open: string, rest: Partial<ViewerState> = {}) => show(open, [checkout, ...slices], {
    specChain: undefined, roadmap: { open, parent: checkout, slices }, intent: 'Let a customer pay, get a refund and read an invoice', ...rest,
});

export const RoadmapOnTheParent: Story = { render: () => roadmap('010-checkout') };

export const RoadmapOnASlice: Story = { render: () => roadmap('012-refund') };

export const RoadmapNarrow: Story = { render: () => <div style="max-width: 346px;">{roadmap('012-refund')}</div> };
