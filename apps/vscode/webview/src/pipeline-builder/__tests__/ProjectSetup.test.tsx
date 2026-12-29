/** @jest-environment jsdom */
import * as fs from 'fs';
import * as path from 'path';
import { useState } from 'preact/hooks';
import type { SetupTab } from '../../../../src/protocol/setup';
import { logoFile } from '../AssistantLogo';
import { NewWorkflowModal } from '../NewWorkflowModal';
import { ProjectSetup, ProjectSetupProps } from '../ProjectSetup';
import { RunDialog } from '../RunDialog';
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

    it('shows a workflow on a stock board only, and closes on it', () => {
        const drawn: string[] = [];
        const setup = { ...SETUP, installed: { ...SETUP.installed, workflow: SETUP.installed.workflow.map(item => ({ ...item, enabled: true })) } };
        const stock = show({
            setup, tab: 'workflow', onClose: () => drawn.push('closed'),
            board: { drawn: 'speckit', drawable: ['speckit', 'bugfix'], onDraw: id => drawn.push(id) },
        });
        button(stock, 'Show on board: Guided Bug Fix')!.click();
        expect(drawn).toEqual(['bugfix', 'closed']);
        expect(stock.textContent).toContain('On the board');
        const unreadable = show({ setup, tab: 'workflow', board: { drawn: 'speckit', drawable: ['speckit'], onDraw: noop } });
        expect(button(unreadable, 'Show on board: Guided Bug Fix')).toBeUndefined();
        expect(button(show({ setup, tab: 'workflow' }), 'Show on board: Guided Bug Fix')).toBeUndefined();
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
        expect(host.textContent).toContain('No extension matches "kubernetes".');
        button(host, 'Clear search')!.click();
        await flush();
        expect(host.querySelectorAll('.pb-su-row')).toHaveLength(all);
    });

    it('names the tabs that do match, and keeps the words on the way there', async () => {
        const Window = () => {
            const [tab, setTab] = useState<SetupTab>('extension');
            return (
                <ProjectSetup setup={SETUP} tab={tab} onTab={setTab}
                    onChange={noop} onShowTerminal={noop} onClearChange={noop} onReadCatalogs={noop} onIgnoreSpecs={noop} onRunWorkflow={noop}
                    onOpenLink={noop} onOpenFile={noop} onOpenRegistry={noop} onInstallSpecKit={noop} onUpgradeSpecKit={noop} onClose={noop} />
            );
        };
        const host = mount(<Window />);
        const search = host.querySelector<HTMLInputElement>('.pb-su-search')!;
        search.value = 'pirate';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
        button(host, '1 in Presets')!.click();
        await flush();
        expect(host.querySelector('[aria-selected="true"]')!.textContent).toContain('Presets');
        expect(host.querySelector<HTMLInputElement>('.pb-su-search')!.value).toBe('pirate');
        expect(host.querySelectorAll('.pb-su-row')).toHaveLength(1);
    });

    it('says what each row does, and falls back to what it brings', async () => {
        const host = show();
        const line = (name: string) => Array.from(host.querySelectorAll('.pb-su-row'))
            .find(row => row.querySelector('.pb-su-title')!.textContent === name)!.querySelector('.pb-su-line')!.textContent;
        expect(line('Product Assessment Workflow')).toBe('Decide whether a proposed solution is worth building');
        expect(line('Bug Triage Workflow')).toBe('Off · Assess, fix, and validate bug reports against the codebase');
        Array.from(host.querySelectorAll<HTMLElement>('.pb-su-fold')).at(-1)!.click();
        await flush();
        expect(line('Reconcile Extension')).toBe('1 command');
    });

    it('has nothing to press on a row with nothing more to show', () => {
        const bare = { ...SETUP.installed.assistant[0], description: 'All it says is in the row', details: [] };
        const host = show({ tab: 'assistant', setup: { ...SETUP, installed: { ...SETUP.installed, assistant: [bare] } } });
        const row = host.querySelector('.pb-su-row')!;
        expect(row.querySelector('.pb-su-title')!.textContent).toBe('Claude Code');
        expect(row.querySelector('.pb-su-text')!.tagName).toBe('DIV');
        expect(row.querySelector('.pb-su-line--whole')!.textContent).toBe('All it says is in the row');
    });

    it('lists who made it before its priority once a row is open', async () => {
        const host = show();
        host.querySelector<HTMLElement>('.pb-su-text')!.click();
        await flush();
        expect(Array.from(host.querySelectorAll('.pb-su-details dt')).map(dt => dt.textContent)).toEqual(['Commands', 'Hooks', 'Made by', 'Priority']);
    });

    it('keeps Community folded until it is pressed or a search finds something in it', async () => {
        const host = show();
        expect(host.textContent).not.toContain('Jira Integration');
        expect(host.textContent).toContain('Added from their own repository');
        const search = host.querySelector<HTMLInputElement>('.pb-su-search')!;
        search.value = 'jira';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
        expect(host.textContent).toContain('Jira Integration');
        expect(host.textContent).toContain('Read the repository first.');
    });

    it('has a logo file for each assistant it names one for', () => {
        const files = path.join(__dirname, '../../../../../../assets/icons/providers');
        for (const id of ['claude', 'gemini', 'qwen', 'copilot', 'codex', 'opencode', 'cursor-agent', 'windsurf']) {
            for (const dark of [true, false]) { expect(fs.existsSync(path.join(files, logoFile(id, dark)!))).toBe(true); }
        }
        expect(logoFile('goose', true)).toBeUndefined();
    });

    it('takes Escape for itself, so a form under it keeps what was typed', () => {
        const closed: string[] = [];
        mount(<NewWorkflowModal taken={[]} hasProject active="shipped" presets={[]}
            onCancel={() => closed.push('form')} onCreate={noop} />);
        show({ onClose: () => closed.push('setup') });
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(closed).toEqual(['setup']);
    });

    it('says what the tab is about, and names the project when several are open', () => {
        expect(show({ tab: 'workflow' }).textContent).toContain('A workflow runs a set of steps in order.');
        const host = show({ tab: 'keeping', project: 'payments-api' });
        expect(host.textContent).toContain('How this project keeps its specs.');
        expect(host.querySelector('[role="tablist"]')!.getAttribute('aria-label')).toBe('Project setup');
        expect(host.querySelector('#pb-ss-title')!.textContent).toBe('Project setup · payments-api');
    });
});

describe('Keeping specs', () => {
    afterEach(() => { document.body.innerHTML = ''; });
    const reconcile = { ...SETUP.installed.extension[0], id: 'reconcile', name: 'Reconcile', enabled: false };

    it('offers the terminal, a retry and a way to put it away after adding reconcile failed', () => {
        const seen: unknown[] = [];
        const change = { kind: 'extension' as const, id: 'reconcile', name: 'Reconcile', verb: 'add' as const, url: 'https://a.test/x.zip', shown: 'the command' };
        const host = show({
            tab: 'keeping', setup: { ...SETUP, change: { ...change, state: 'failed' } },
            onChange: request => seen.push(request), onShowTerminal: () => seen.push('terminal'), onClearChange: () => seen.push('cleared'),
        });
        for (const label of ['Retry reconcile', 'Show terminal', 'Dismiss']) { button(host, label)!.click(); }
        const { name: _, ...request } = change;
        expect(seen).toEqual([request, 'terminal', 'cleared']);
        const running = show({ tab: 'keeping', setup: { ...SETUP, change: { ...change, state: 'running' } } });
        expect(button(running, 'Show terminal')).toBeDefined();
        expect(button(running, 'Retry reconcile')).toBeUndefined();
        expect(button(running, 'Dismiss')).toBeUndefined();
    });

    it('goes to Extensions when reconcile is off', () => {
        const seen: string[] = [];
        const host = show({
            tab: 'keeping', onTab: tab => seen.push(tab),
            setup: { ...SETUP, installed: { ...SETUP.installed, extension: [reconcile] } },
        });
        button(host, 'Turn it on in Extensions')!.click();
        expect(seen).toEqual(['extension']);
    });

    it('says how to go back once git ignores the specs, and copies the command', async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        const host = show({ tab: 'keeping', setup: { ...SETUP, keeping: { ...SETUP.keeping, way: 'constitution', kept: [], ignored: ['specs'] } } });
        expect(host.textContent).toContain('Git ignores specs. To go back, delete its line from .gitignore.');
        button(host, 'Copy command')!.click();
        await flush();
        expect(writeText).toHaveBeenCalledWith('git rm -r --cached specs');
        expect(host.textContent).toContain('Copied');
    });
});

describe('text typed in a dialog of Project setup', () => {
    afterEach(() => { document.body.innerHTML = ''; });
    const escape = async () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await flush();
    };
    const type = async (field: HTMLInputElement | HTMLTextAreaElement, value: string) => {
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
    };

    it('asks before Escape or a click outside drops an address', async () => {
        const onCancel = jest.fn();
        const host = mount(<SetupDialog item={SETUP.catalogs.extension.listed[0]} onRun={noop} onCancel={onCancel}
            request={{ kind: 'extension', id: 'ado', verb: 'add', url: '' }} />);
        await type(host.querySelector<HTMLInputElement>('input[type="url"]')!, 'https://a.test');
        await escape();
        expect(onCancel).not.toHaveBeenCalled();
        button(host, 'Keep editing')!.click();
        await flush();
        host.querySelector<HTMLElement>('.pb-modal-scrim')!.click();
        await flush();
        expect(onCancel).not.toHaveBeenCalled();
        button(host, 'Discard')!.click();
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('tells the project menu an address or a workflow name is waiting', async () => {
        const seen: string[] = [];
        const setup = mount(<SetupDialog item={SETUP.catalogs.extension.listed[0]} onRun={noop} onCancel={noop}
            onDraft={open => seen.push(`url ${open}`)} request={{ kind: 'extension', id: 'ado', verb: 'add', url: '' }} />);
        await type(setup.querySelector<HTMLInputElement>('input[type="url"]')!, 'https://a.test');
        const named = mount(<NewWorkflowModal taken={[]} hasProject active="shipped" presets={[]}
            onDraft={open => seen.push(`name ${open}`)} onCancel={noop} onCreate={noop} />);
        await type(named.querySelector<HTMLInputElement>('.pb-nw-input')!, 'tight');
        await type(named.querySelector<HTMLInputElement>('.pb-nw-input')!, '');
        expect(seen).toEqual(['url true', 'name true', 'name false']);
    });

    it('asks before Escape drops what a run was given, and says what is still missing', async () => {
        const onCancel = jest.fn();
        const onDraft = jest.fn();
        const host = mount(<RunDialog item={SETUP.installed.workflow[0]} onDraft={onDraft} onRun={noop} onCancel={onCancel} />);
        expect(host.textContent).toContain('Fill in spec first.');
        await type(host.querySelector('textarea')!, 'A login page');
        expect(onDraft).toHaveBeenLastCalledWith(true);
        expect(host.textContent).not.toContain('Fill in spec first.');
        await escape();
        expect(onCancel).not.toHaveBeenCalled();
        expect(button(host, 'Discard')).toBeDefined();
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

    it('offers only the repository for something a catalog lists but does not install', async () => {
        const host = show({ tab: 'preset' });
        Array.from(host.querySelectorAll<HTMLElement>('.pb-su-fold')).at(-1)!.click();
        await flush();
        expect(button(host, 'Open repository of Pirate Speak')).toBeDefined();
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
