/** @jest-environment jsdom */
import { NewWorkflowModal } from '../NewWorkflowModal';
import { ProjectSetup, ProjectSetupProps } from '../ProjectSetup';
import { SETUP } from '../__stories__/fixtures';
import { flush, mount } from './support';

const noop = () => undefined;

function show(over: Partial<ProjectSetupProps> = {}) {
    return mount(
        <ProjectSetup setup={SETUP} tab="extension" onTab={noop} presets={[]}
            presetActions={{ onSearch: noop, onAdd: noop, onUpdate: noop, onRemove: noop }}
            onOpenFile={noop} onOpenRegistry={noop} onInstallSpecKit={noop} onClose={noop} {...over} />);
}
const tabs = (host: HTMLElement) => Array.from(host.querySelectorAll('[role="tab"]')).map(tab => tab.textContent);
const button = (host: ParentNode, label: string) => Array.from(host.querySelectorAll('button'))
    .find(el => el.textContent === label || el.getAttribute('aria-label') === label);

describe('Project setup', () => {
    afterEach(() => { document.body.innerHTML = ''; });

    it('counts what is installed on each tab, and leaves the counts out while it reads', () => {
        expect(tabs(show())).toEqual(['Extensions3', 'Bundles1', 'Workflows2', 'Presets2']);
        const reading = show({ setup: null });
        expect(tabs(reading)).toEqual(['Extensions', 'Bundles', 'Workflows', 'Presets']);
        expect(reading.textContent).toContain('Reading the project');
    });

    it('draws a workflow from a stock board only', () => {
        const drawn: string[] = [];
        const stock = show({ tab: 'workflow', board: { drawn: 'speckit', drawable: ['speckit', 'bugfix'], onDraw: id => drawn.push(id) } });
        button(stock, 'Draw Guided Bug Fix on the board')!.click();
        expect(drawn).toEqual(['bugfix']);
        expect(stock.textContent).toContain('On the board');
        const unreadable = show({ tab: 'workflow', board: { drawn: 'speckit', drawable: ['speckit'], onDraw: noop } });
        expect(button(unreadable, 'Draw Guided Bug Fix on the board')).toBeUndefined();
        expect(button(show({ tab: 'workflow' }), 'Draw Guided Bug Fix on the board')).toBeUndefined();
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
        expect(host.querySelectorAll('.pb-su-row')).toHaveLength(3);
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
