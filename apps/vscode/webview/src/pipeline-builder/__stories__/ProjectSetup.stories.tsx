/**
 * Project setup, in each state it can be found in. The data is a real project's:
 * the git and Companion extensions, one workflow, the bug-fix bundle.
 */
import type { Meta, StoryObj } from '@storybook/preact';
import type { ProjectSetup as Setup, SetupKind } from '../../../../src/protocol/setup';
import { ProjectSetup, ProjectSetupProps } from '../ProjectSetup';
import { SETUP, SPEC_PRESETS } from './fixtures';

const meta: Meta = { title: 'VS Code Extension/Pipeline Builder/Project setup' };
export default meta;
type Story = StoryObj;

const noop = () => undefined;

const EMPTY: Setup = { cli: true, registry: false, installed: { extension: [], bundle: [], workflow: [], preset: [] } };

function show(tab: SetupKind, over: Partial<ProjectSetupProps> = {}, width?: string) {
    return (
        <div class="builder" style={{ minHeight: '640px', width }}>
            <ProjectSetup setup={SETUP} tab={tab} onTab={noop} presets={SPEC_PRESETS}
                presetActions={{ onSearch: noop, onAdd: noop, onUpdate: noop, onRemove: noop }}
                onOpenFile={noop} onOpenRegistry={noop} onInstallSpecKit={noop} onClose={noop} {...over} />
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
