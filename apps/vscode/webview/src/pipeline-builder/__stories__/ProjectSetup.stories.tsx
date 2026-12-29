/**
 * Project setup, in each state it can be found in. The data is a real project's:
 * the git and Companion extensions, one workflow, the bug-fix bundle.
 */
import type { Meta, StoryObj } from '@storybook/preact';
import type { ProjectSetup as Setup, SetupChange, SetupItem, SetupTab, SetupVerb, SpecKeeping } from '../../../../src/protocol/setup';
import { ProjectSetup, ProjectSetupProps } from '../ProjectSetup';
import { IgnoreDialog } from '../KeepingSpecs';
import { RunDialog } from '../RunDialog';
import { SetupDialog } from '../SetupDialog';
import { SETUP } from './fixtures';

const meta: Meta = { title: 'VS Code Extension/Pipeline Builder/Project setup' };
export default meta;
type Story = StoryObj;

const noop = () => undefined;

const EMPTY: Setup = {
    ...SETUP, registry: false, installed: { extension: [], bundle: [], workflow: [], preset: [], assistant: [] },
};
const changing = (over: Partial<SetupChange>): Setup => ({
    ...SETUP, change: { kind: 'preset', id: 'lean', name: 'Lean Workflow', verb: 'update', state: 'running', ...over },
});
const catalog = (over: Partial<Setup['catalogs']['preset']>): Setup => ({
    ...SETUP, catalogs: { ...SETUP.catalogs, preset: { ...SETUP.catalogs.preset, available: [], listed: [], ...over } },
});

function show(tab: SetupTab, over: Partial<ProjectSetupProps> = {}, width?: string) {
    return (
        <div class="builder" style={{ minHeight: '640px', width }}>
            <ProjectSetup setup={SETUP} tab={tab} onTab={noop}
                onChange={noop} onShowTerminal={noop} onClearChange={noop} onReadCatalogs={noop} onIgnoreSpecs={noop} onRunWorkflow={noop} onOpenLink={noop}
                onOpenFile={noop} onOpenRegistry={noop} onInstallSpecKit={noop} onUpgradeSpecKit={noop} onClose={noop} {...over} />
        </div>
    );
}

export const SetupExtensions: Story = { name: '1 · Extensions', render: () => show('extension') };
export const SetupBundles: Story = { name: '2 · Bundles', render: () => show('bundle') };
export const SetupWorkflowsStock: Story = {
    name: '3 · Workflows, on a stock board',
    render: () => show('workflow', { board: { drawn: 'speckit', drawable: ['speckit', 'bugfix'], onDraw: noop } }),
};
export const SetupWorkflowsCompanion: Story = { name: '4 · Workflows, on a Companion board', render: () => show('workflow') };
export const SetupPresets: Story = { name: '5 · Presets', render: () => show('preset') };
export const SetupSeveralProjects: Story = {
    name: '6 · Several projects open', render: () => show('extension', { project: 'payments-api' }),
};
export const SetupFirstLoad: Story = { name: '7 · Still reading the project', render: () => show('extension', { setup: null }) };
export const SetupNothing: Story = { name: '8 · Nothing installed', render: () => show('bundle', { setup: EMPTY }) };
export const SetupNoSpecKit: Story = {
    name: '9 · No Spec Kit on this machine', render: () => show('extension', { setup: { ...EMPTY, cli: false } }),
};
export const SetupNarrow: Story = { name: '10 · A narrow panel', render: () => show('extension', { narrow: true }) };
export const SetupRunning: Story = { name: '11 · A change running', render: () => show('preset', { setup: changing({}) }) };
export const SetupSlow: Story = { name: '12 · Still running after 2 minutes', render: () => show('preset', { setup: changing({ state: 'slow', blind: true }) }) };
export const SetupFailed: Story = { name: '13 · A change that failed', render: () => show('preset', { setup: changing({ state: 'failed' }) }) };
export const SetupCatalogLoading: Story = {
    name: '14 · Reading the catalogs', render: () => show('preset', { setup: catalog({ state: 'loading' }) }),
};
export const SetupCatalogFailed: Story = {
    name: '15 · A catalog out of reach', render: () => show('preset', { setup: catalog({ failed: true }) }),
};
const EXT = SETUP.catalogs.extension;
export const SetupAddFromUrl: Story = {
    name: '19 · Adds an extension from a URL',
    render: () => (
        <>
            {show('extension')}
            <div class="builder pb-su-over">
                <SetupDialog item={EXT.listed[0]} onRun={noop} onCancel={noop}
                    request={{ kind: 'extension', id: 'ado', verb: 'add', url: EXT.listed[0].archive ?? '' }} />
            </div>
        </>
    ),
};
export const SetupRemoveGit: Story = {
    name: '20 · Removing an extension Spec Kit leans on',
    render: () => (
        <>
            {show('extension')}
            <div class="builder pb-su-over">
                <SetupDialog item={SETUP.installed.extension[0]} onRun={noop} onCancel={noop}
                    request={{ kind: 'extension', id: 'git', verb: 'remove' }} />
            </div>
        </>
    ),
};
export const SetupOldSpecKit: Story = {
    name: '21 · A Spec Kit too old for a tab', render: () => show('extension', { setup: { ...SETUP, unsupported: ['extension'] } }),
};
export const SetupAddBundle: Story = {
    name: '22 · Adding a bundle names its parts',
    render: () => (
        <>
            {show('bundle')}
            <div class="builder pb-su-over">
                <SetupDialog item={SETUP.catalogs.bundle.available[0]} onRun={noop} onCancel={noop}
                    request={{ kind: 'bundle', id: 'assess', verb: 'add' }} />
            </div>
        </>
    ),
};
export const SetupTurnOffWorkflow: Story = {
    name: '23 · Turning a workflow off',
    render: () => (
        <>
            {show('workflow')}
            <div class="builder pb-su-over">
                <SetupDialog item={SETUP.installed.workflow[0]} onRun={noop} onCancel={noop}
                    request={{ kind: 'workflow', id: 'speckit', verb: 'disable' }} />
            </div>
        </>
    ),
};
const ask = (verb: 'update' | 'remove', width?: string) => (
    <>
        {show('preset', { narrow: Boolean(width) }, width)}
        <div class="builder pb-su-over">
            <SetupDialog request={{ kind: 'preset', id: 'lean', verb }} item={SETUP.installed.preset[0]} onRun={noop} onCancel={noop} />
        </div>
    </>
);
export const SetupAskUpdate: Story = { name: '16 · Asks before an update', render: () => ask('update') };
export const SetupAskRemove: Story = { name: '17 · Asks before a removal', render: () => ask('remove') };
export const SetupPresetsNarrow: Story = { name: '18 · Presets in a narrow panel', render: () => show('preset', { narrow: true }) };

export const SetupAssistants: Story = { name: '24 · Assistants', render: () => show('assistant') };
export const SetupAssistantsNarrow: Story = { name: '25 · Assistants in a narrow panel', render: () => show('assistant', { narrow: true }) };
export const SetupNoAssistant: Story = { name: '26 · No assistant set up', render: () => show('assistant', { setup: EMPTY }) };
const askAssistant = (item: SetupItem, verb: SetupVerb) => (
    <>
        {show('assistant')}
        <div class="builder pb-su-over">
            <SetupDialog item={item} active={SETUP.installed.assistant[0]} request={{ kind: 'assistant', id: item.id, verb }}
                onRun={noop} onCancel={noop} />
        </div>
    </>
);
export const SetupAddAssistant: Story = {
    name: '27 · Adding an assistant beside another', render: () => askAssistant(SETUP.catalogs.assistant.available[0], 'add'),
};
export const SetupRefreshAssistant: Story = {
    name: '28 · Refreshing one with edited files', render: () => askAssistant(SETUP.installed.assistant[1], 'update'),
};
export const SetupDefaultAssistant: Story = {
    name: '29 · Making one the default', render: () => askAssistant(SETUP.installed.assistant[2], 'default'),
};

const keeping = (over: Partial<SpecKeeping>, item?: SetupItem): Setup => ({
    ...SETUP, keeping: { ...SETUP.keeping, ...over },
    ...(item && { installed: { ...SETUP.installed, extension: [...SETUP.installed.extension, item] } }),
});
export const SetupKeeping: Story = { name: '30 · Keeping specs: forward', render: () => show('keeping') };
export const SetupKeepingBack: Story = {
    name: '31 · Keeping specs: back into the spec',
    render: () => show('keeping', { setup: keeping({ way: 'back' }, { ...SETUP.installed.extension[0], id: 'reconcile', name: 'Reconcile' }) }),
};
export const SetupKeepingIgnored: Story = {
    name: '32 · Keeping specs: constitution only, some still committed',
    render: () => show('keeping', { setup: keeping({ way: 'constitution', kept: [], ignored: ['specs'] }), narrow: true }),
};
export const SetupKeepingFailed: Story = {
    name: '35 · Keeping specs: adding reconcile failed',
    render: () => show('keeping', { setup: changing({ kind: 'extension', id: 'reconcile', name: 'Reconcile Extension', verb: 'add', state: 'failed' }) }),
};
export const SetupKeepingOff: Story = {
    name: '36 · Keeping specs: reconcile turned off',
    render: () => show('keeping', { setup: keeping({}, { ...SETUP.installed.extension[0], id: 'reconcile', name: 'Reconcile', enabled: false }) }),
};
export const SetupOpenedRow: Story = {
    name: '37 · An opened row, over Community opened',
    render: () => show('extension'),
    play: async ({ canvasElement }) => {
        canvasElement.querySelector<HTMLElement>('.pb-su-text')!.click();
        Array.from(canvasElement.querySelectorAll<HTMLElement>('.pb-su-fold')).at(-1)!.click();
    },
};
export const SetupNoMatch: Story = {
    name: '38 · A search with no match here',
    render: () => show('extension'),
    play: async ({ canvasElement }) => {
        const search = canvasElement.querySelector<HTMLInputElement>('.pb-su-search')!;
        search.value = 'bugfix';
        search.dispatchEvent(new Event('input', { bubbles: true }));
    },
};
export const SetupKeepingAsk: Story = {
    name: '33 · Asks before it ignores the specs folder',
    render: () => (
        <>
            {show('keeping')}
            <div class="builder pb-su-over"><IgnoreDialog keeping={SETUP.keeping} onRun={noop} onCancel={noop} /></div>
        </>
    ),
};
export const SetupRunWorkflow: Story = {
    name: '34 · Runs a workflow with what it asks for',
    render: () => (
        <>
            {show('workflow')}
            <div class="builder pb-su-over"><RunDialog item={SETUP.installed.workflow[0]} onRun={noop} onCancel={noop} /></div>
        </>
    ),
};
