import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { tempProjects, useRealDisk, TempProjects } from '../../../core/__tests__/helpers/projects';
import { readSpecContextSync } from '../specContextReader';
import { registerSpecKitCommands } from '../specCommands';
import { SpecExplorerProvider } from '../specExplorerProvider';

const mockSlash = jest.fn();
const mockRun = jest.fn();
jest.mock('../../../extension', () => ({ getAIProvider: () => ({ executeSlashCommand: mockSlash, executeInTerminal: mockRun }) }));

const warn = vscode.window.showWarningMessage as jest.Mock;
type Row = Awaited<ReturnType<SpecExplorerProvider['getChildren']>>[number];

let projects: TempProjects;
let handlers: Map<string, (...args: unknown[]) => Promise<void>>;
let api: string;
let web: string;
let list: SpecExplorerProvider;

function spec(root: string): void {
    const dir = path.join(root, 'specs/001-login');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'spec.md'), '# Spec\n');
    fs.writeFileSync(path.join(dir, '.spec-context.json'), JSON.stringify({ workflow: 'speckit', currentStep: 'plan', status: 'planned', history: [] }));
}

beforeEach(() => {
    projects = tempProjects();
    useRealDisk();
    [api, web] = ['api', 'web'].map(name => projects.make(name, '.specify/extensions/companion'));
    [api, web].forEach(spec);
    projects.open(api, web);
    handlers = new Map();
    (vscode.commands.registerCommand as jest.Mock).mockImplementation((name, handler) => {
        handlers.set(name, handler);
        return { dispose: jest.fn() };
    });
    const context = { subscriptions: [] } as unknown as vscode.ExtensionContext;
    const output = { appendLine: jest.fn() } as unknown as vscode.OutputChannel;
    list = new SpecExplorerProvider(context, output);
    registerSpecKitCommands(context, list, output);
    (vscode.commands.executeCommand as jest.Mock).mockClear();
    mockSlash.mockClear();
    warn.mockReset();
});

afterEach(() => projects.dispose());

const statusIn = (root: string) => readSpecContextSync(path.join(root, 'specs/001-login'))?.status;
const has = (root: string) => fs.existsSync(path.join(root, 'specs/001-login'));

async function groupOf(root: string): Promise<Row> {
    const project = (await list.getChildren()).find(row => row.projectRoot === root)!;
    return (await list.getChildren(project))[0];
}
const loginOf = async (root: string): Promise<Row> => (await list.getChildren(await groupOf(root)))[0];

describe('an action on the second project\'s row, with the same spec path in both', () => {
    it('Delete names the project and removes only its spec', async () => {
        warn.mockResolvedValue('Delete');
        await handlers.get('speckit.delete')!(await loginOf(web));
        expect(warn.mock.calls[0][0]).toBe('Delete spec "Login" from web? This cannot be undone.');
        expect([has(api), has(web)]).toEqual([true, false]);
    });

    it('Delete tells two projects with one folder name apart', async () => {
        const other = projects.make('team/web', '.specify/extensions/companion');
        spec(other);
        projects.open(web, other);
        await handlers.get('speckit.delete')!(await loginOf(other));
        expect(warn.mock.calls[0][0]).toBe('Delete spec "Login" from team/web? This cannot be undone.');
    });

    it.each([['speckit.archive', 'archived'], ['speckit.markCompleted', 'completed']])('%s changes only its spec', async (command, status) => {
        await handlers.get(command)!(await loginOf(web));
        expect([statusIn(api), statusIn(web)]).toEqual(['planned', status]);
    });

    it('Set status changes only its spec', async () => {
        (vscode.window.showQuickPick as jest.Mock).mockResolvedValueOnce('implemented');
        warn.mockResolvedValue('Force status');
        await handlers.get('speckit.specs.setStatus')!(await loginOf(web));
        expect([statusIn(api), statusIn(web)]).toEqual(['planned', 'implemented']);
    });

    it('Archive on a selection across both projects changes each one in its place', async () => {
        const rows = [await loginOf(api), await loginOf(web)];
        await handlers.get('speckit.archive')!(rows[1], rows);
        expect([statusIn(api), statusIn(web)]).toEqual(['archived', 'archived']);
    });

    it('a group\'s bulk action names the project and stays in it', async () => {
        warn.mockResolvedValue('Archive');
        await handlers.get('speckit.group.archiveAll')!(await groupOf(web));
        expect(warn.mock.calls[0][0]).toBe('Archive all 1 active specs from web?');
        expect([statusIn(api), statusIn(web)]).toEqual(['planned', 'archived']);
    });

    it.each(['speckit.specs.reveal', 'speckit.specs.revealInExplorer', 'speckit.revealItemInOS', 'speckit.revealItemInExplorer'])('%s shows its own folder', async command => {
        await handlers.get(command)!(await loginOf(web));
        const call = (vscode.commands.executeCommand as jest.Mock).mock.calls.find(([name]) => /^reveal/.test(name));
        expect(call?.[1].fsPath).toBe(path.join(web, 'specs/001-login'));
    });

    it('Resume runs its spec', async () => {
        await handlers.get('speckit.specs.resume')!(await loginOf(web));
        expect(mockSlash.mock.calls[0][3]).toEqual({ specDir: path.join(web, 'specs/001-login') });
    });
});

describe('with one open project', () => {
    it('Delete asks the question it always asked', async () => {
        projects.open(api);
        const [group] = await list.getChildren();
        await handlers.get('speckit.delete')!((await list.getChildren(group))[0]);
        expect(warn.mock.calls[0][0]).toBe('Delete spec "Login"? This cannot be undone.');
    });
});

it('writes the constitution of the project it is given', async () => {
    await handlers.get('speckit.constitution')!(web);
    expect(mockRun).toHaveBeenCalledWith(expect.stringMatching(/^\/speckit.constitution$/), 'SpecKit - Constitution', { projectRoot: web });
});

it('tells an editor panel whose constitution it is', async () => {
    (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({ get: (key: string, fallback?: unknown) => (key === 'aiProvider' ? 'ide-chat' : fallback), inspect: () => undefined });
    await handlers.get('speckit.constitution')!(web);
    expect(mockRun.mock.calls.slice(-1)[0][0]).toContain(`Work on the project at ${web}`);
});
