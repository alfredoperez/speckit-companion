/** @jest-environment jsdom */
import { NewWorkflowModal } from '../NewWorkflowModal';
import { ProjectSetup, ProjectSetupProps } from '../ProjectSetup';
import { SetupDialog } from '../SetupDialog';
import { SETUP } from '../__stories__/fixtures';
import { flush, mount } from './support';

const noop = () => undefined;

function show(over: Partial<ProjectSetupProps> = {}) {
    return mount(
        <ProjectSetup setup={SETUP} tab="extension" onTab={noop}
            onChange={noop} onShowTerminal={noop} onClearChange={noop} onReadCatalogs={noop} onIgnoreSpecs={noop} onRunWorkflow={noop} onOpenLink={noop}
            onOpenFile={noop} onOpenRegistry={noop} onInstallSpecKit={noop} onUpgradeSpecKit={noop} onClose={noop} {...over} />);
}
const tabs = (host: HTMLElement) => Array.from(host.querySelectorAll('[role="tab"]')).map(tab => tab.textContent);
const button = (host: ParentNode, label: string) => Array.from(host.querySelectorAll('button'))
    .find(el => el.textContent === label || el.getAttribute('aria-label') === label);

describe('Project setup', () => {
    afterEach(() => { document.body.innerHTML = ''; });

    it('counts what is installed on each tab, and leaves the counts out while it reads', () => {
        expect(tabs(show())).toEqual(['Extensions3', 'Bundles1', 'Workflows2', 'Presets2', 'Assistants3', 'Keeping specs']);
        const reading = show({ setup: null });
        expect(tabs(reading)).toEqual(['Extensions', 'Bundles', 'Workflows', 'Presets', 'Assistants', 'Keeping specs']);
        expect(reading.textContent).toContain('Reading the project');
    });

    it('draws a workflow from a stock board only', () => {
        const drawn: string[] = [];
        const setup = { ...SETUP, installed: { ...SETUP.installed, workflow: SETUP.installed.workflow.map(item => ({ ...item, enabled: true })) } };
        const stock = show({ setup, tab: 'workflow', board: { drawn: 'speckit', drawable: ['speckit', 'bugfix'], onDraw: id => drawn.push(id) } });
        button(stock, 'Draw Guided Bug Fix on the board')!.click();
        expect(drawn).toEqual(['bugfix']);
        expect(stock.textContent).toContain('On the board');
        const unreadable = show({ setup, tab: 'workflow', board: { drawn: 'speckit', drawable: ['speckit'], onDraw: noop } });
        expect(button(unreadable, 'Draw Guided Bug Fix on the board')).toBeUndefined();
        expect(button(show({ setup, tab: 'workflow' }), 'Draw Guided Bug Fix on the board')).toBeUndefined();
    });

    it('has no change for a workflow Spec Kit never added', () => {
        const byHand = { ...SETUP.installed.workflow[1], byHand: true, file: undefined };
        const host = show({ tab: 'workflow', setup: { ...SETUP, installed: { ...SETUP.installed, workflow: [byHand] } } });
        expect(button(host, 'Turn on Guided Bug Fix')).toBeUndefined();
        expect(button(host, 'More for Guided Bug Fix')).toBeUndefined();
    });

    it('is one message with one install button when Spec Kit is missing', () => {
        let installs = 0;
        const host = show({ setup: { ...SETUP, cli: false }, onInstallSpecKit: () => { installs += 1; } });
        expect(tabs(host)).toEqual([]);
        button(host, 'Install the Spec Kit CLI')!.click();
        expect(installs).toBe(1);
    });

    it('filters the rows, and gives the words back when nothing matches', async () => {
        const host = show();
        const all = host.querySelectorAll('.pb-su-row').length;
        const search = host.querySelector<HTMLInputElement>('.pb-su-search')!;
        const type = async (value: string) => {
            search.value = value;
            search.dispatchEvent(new Event('input', { bubbles: true }));
            await flush();
        };
        await type('git numbering');
        expect(host.querySelectorAll('.pb-su-row')).toHaveLength(1);
        await type('kubernetes');
        expect(host.textContent).toContain('Nothing matches "kubernetes"');
        button(host, 'Clear search')!.click();
        await flush();
        expect(host.querySelectorAll('.pb-su-row')).toHaveLength(all);
    });

    it('takes Escape for itself, so a form under it keeps what was typed', () => {
        const closed: string[] = [];
        mount(<NewWorkflowModal taken={[]} hasProject active="shipped" presets={[]}
            onCancel={() => closed.push('form')} onCreate={noop} />);
        show({ onClose: () => closed.push('setup') });
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(closed).toEqual(['setup']);
    });

    it('names the project when several are open', () => {
        expect(show({ project: 'payments-api' }).textContent).toContain('What payments-api has installed');
    });
});

describe('a change in Project setup', () => {
    afterEach(() => { document.body.innerHTML = ''; });
    const lean = { kind: 'preset' as const, id: 'lean', name: 'Lean Workflow', verb: 'update' as const };

    it('asks in its own dialog, shows the command, and Escape leaves the window open', async () => {
        const seen: string[] = [];
        const host = show({
            tab: 'preset', onClose: () => seen.push('closed'),
            onChange: ({ kind, id, verb }) => seen.push(`${verb} ${kind} ${id}`),
        });
        button(host, 'Update Lean Workflow')!.click();
        await flush();
        expect(host.querySelector('code')!.textContent).toBe('specify preset update lean --priority 10');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await flush();
        expect(host.querySelector('.pb-su-ask')).toBeNull();
        expect(seen).toEqual([]);
        button(host, 'Update Lean Workflow')!.click();
        await flush();
        Array.from(host.querySelectorAll<HTMLElement>('.pb-su-ask button')).at(-1)!.click();
        expect(seen).toEqual(['update preset lean']);
    });

    it('holds every other row while one runs, and says what for', async () => {
        const host = show({ tab: 'preset', setup: { ...SETUP, change: { ...lean, state: 'running' } } });
        const add = button(host, 'Add Constitution Sync. Wait for Lean Workflow to finish')!;
        add.click();
        await flush();
        expect(host.querySelector('.pb-su-ask')).toBeNull();
        expect(button(host, 'Show terminal')).toBeDefined();
    });

    it('asks to add again, with its old priority, when a failed update left nothing installed', async () => {
        const { installed, catalogs } = SETUP;
        const host = show({
            tab: 'preset',
            setup: {
                ...SETUP, installed: { ...installed, preset: [] },
                catalogs: { ...catalogs, preset: { ...catalogs.preset, available: [installed.preset[0]] } },
                change: { ...lean, state: 'failed', priority: 3 },
            },
        });
        button(host, 'Retry Lean Workflow')!.click();
        await flush();
        expect(host.querySelector('code')!.textContent).toBe('specify preset add lean --priority 3');
    });

    it('offers only the repository for something a catalog lists but does not install', () => {
        const host = show({ tab: 'preset' });
        expect(button(host, 'Open the repository of Pirate Speak')).toBeDefined();
        expect(button(host, 'Add Pirate Speak')).toBeUndefined();
    });
});

describe('an extension from a URL', () => {
    afterEach(() => { document.body.innerHTML = ''; });

    it('runs only once the address is one Spec Kit can take, and shows it in full', async () => {
        const seen: unknown[] = [];
        const ado = SETUP.catalogs.extension.listed[0];
        const host = mount(<SetupDialog item={ado} request={{ kind: 'extension', id: 'ado', verb: 'add', url: '' }}
            onRun={request => seen.push(request)} onCancel={noop} />);
        const run = Array.from(host.querySelectorAll('button')).at(-1)!;
        expect(run.disabled).toBe(true);
        const input = host.querySelector<HTMLInputElement>('input[type="url"]')!;
        input.value = ' https://a.test/x.zip ';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
        expect(host.querySelector('code')!.textContent).toBe('specify extension add ado --from "https://a.test/x.zip"');
        run.click();
        expect(seen).toEqual([{
            kind: 'extension', id: 'ado', verb: 'add', url: 'https://a.test/x.zip',
            shown: 'specify extension add ado --from "https://a.test/x.zip"',
        }]);
    });
});

it('is one banner on a tab this Spec Kit has no command for', () => {
    const host = show({ setup: { ...SETUP, unsupported: ['extension'] } });
    expect(button(host, 'Upgrade Spec Kit')).toBeDefined();
    expect(host.querySelectorAll('.pb-su-row')).toHaveLength(0);
    expect(tabs(host)).toHaveLength(6);
});
