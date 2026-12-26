import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { tempProjects, TempProjects } from '../../../core/__tests__/helpers/projects';
import { watchProjectRoot } from '../../../core/projectRoot';
import type { BuilderToExtensionMessage, ExtensionToBuilderMessage } from '../../../protocol/pipeline';
import { registerPipelineBuilderCommands } from '../builderPanel';

const mockWriteWorkflow = jest.fn();
jest.mock('../../specs/pipelineGraph', () => ({
    ...jest.requireActual('../../specs/pipelineGraph'),
    resolveGraphScript: () => undefined,
    resolveConfigWriteScript: () => '/config_write.py',
    writeWorkflow: (...args: unknown[]) => mockWriteWorkflow(...args),
}));

const { __fireWorkspaceFoldersChange } = vscode as unknown as { __fireWorkspaceFoldersChange: () => void };
type Panel = {
    webview: { html: string; postMessage: jest.Mock };
    __receive(message: BuilderToExtensionMessage & { page?: string }): void;
    __fireDispose(): void;
};

const output = { appendLine: jest.fn() } as unknown as vscode.OutputChannel;
const run = vscode.commands.executeCommand as jest.Mock;
const watchers = vscode.workspace.createFileSystemWatcher as jest.Mock;
let projects: TempProjects;
let api: string;
let stock: string;
let web: string;
let panel: Panel;
let watch: vscode.Disposable;
let openBuilder: (row?: { projectRoot: string }) => void;

beforeEach(() => {
    projects = tempProjects();
    api = projects.make('api', '.specify/extensions/companion');
    web = projects.make('web', '.specify/extensions/companion');
    stock = projects.make('stock', '.specify');
    fs.writeFileSync(path.join(web, '.specify/companion.yml'), 'workflow: x\n');
    run.mockReset().mockResolvedValue(null);
    mockWriteWorkflow.mockReset().mockResolvedValue(null);
    (vscode.window.showInformationMessage as jest.Mock).mockReset();
    (vscode.commands.registerCommand as jest.Mock).mockImplementation((id, handler) => {
        if (id === 'speckit.companion.openPipelineBuilder') { openBuilder = handler; }
        return { dispose: jest.fn() };
    });
    const context = { subscriptions: [], extensionPath: '/ext', workspaceState: { get: () => true } };
    registerPipelineBuilderCommands(context as unknown as vscode.ExtensionContext, output);
});

afterEach(() => {
    panel.__fireDispose();
    watch.dispose();
    projects.dispose();
});

const settle = async () => { for (let i = 0; i < 30; i++) { await Promise.resolve(); } };
/** What the board still watches in a project. */
const live = (root: string) => watchers.mock.results.map(({ value }) => value)
    .filter(watcher => watcher.pattern.base === root && watcher.pattern.pattern.startsWith('.specify/') && !watcher.dispose.mock.calls.length)
    .map(watcher => watcher.pattern.pattern);
const posts = () => panel.webview.postMessage.mock.calls.map(([message]) => message as ExtensionToBuilderMessage);
const shown = () => posts().flatMap(message => (message.type === 'projects' ? [message] : [])).slice(-1)[0];

async function send(message: BuilderToExtensionMessage & { page?: string }): Promise<void> {
    panel.__receive(message);
    await settle();
}

async function openOn(roots: string[], row?: string): Promise<void> {
    projects.open(...roots);
    watch = watchProjectRoot(output);
    openBuilder(row ? { projectRoot: row } : undefined);
    panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results.slice(-1)[0].value;
    await send({ type: 'ready' });
}

it('lists every open project with what it runs, and starts on the window\'s', async () => {
    await openOn([api, web, stock]);
    expect(shown()).toEqual({
        type: 'projects', project: api, projects: [
            { root: api, name: 'api', buildState: 'unconfigured' },
            { root: web, name: 'web', buildState: 'never-built' },
            { root: stock, name: 'stock' },
        ],
    });
});

it('opens on the row\'s project, and moves an open board there', async () => {
    await openOn([api, web], web);
    expect(shown()?.project).toBe(web);
    openBuilder({ projectRoot: api });
    await send({ type: 'ready' });
    expect(shown()?.project).toBe(api);
    openBuilder();
    await settle();
    expect(shown()?.project).toBe(api);
});

it('moves Build, the watchers and every command to the chosen project', async () => {
    await openOn([api, web, stock]);
    const page = panel.webview.html;

    await send({ type: 'selectProject', root: web });
    expect(panel.webview.html).not.toBe(page);
    expect(live(api)).toEqual([]);
    expect(live(web)).toContain('.specify/companion.yml');
    await send({ type: 'build' });
    expect(run).toHaveBeenLastCalledWith('speckit.companion.buildPipeline', { quiet: true, project: web });

    await send({ type: 'selectProject', root: stock });
    await send({ type: 'build' });
    expect(run).not.toHaveBeenCalledWith('speckit.companion.buildPipeline', expect.objectContaining({ project: stock }));
    await send({ type: 'installCompanion' });
    expect(run).toHaveBeenLastCalledWith('speckit.companion.installSpecKitExtension', stock);
    await send({ type: 'runStockCommand', command: 'constitution' });
    expect(run).toHaveBeenLastCalledWith('speckit.constitution', stock);
});

it('finishes a change already asked for in the project it was made in', async () => {
    await openOn([api, web]);
    let answer: (refused: string | null) => void = () => undefined;
    mockWriteWorkflow.mockImplementationOnce(() => new Promise(resolve => { answer = resolve; }));
    await send({ type: 'selectWorkflow', name: 'one' });
    await send({ type: 'selectWorkflow', name: 'two' });
    await send({ type: 'selectProject', root: web });
    panel.webview.postMessage.mockClear();
    fs.writeFileSync(path.join(api, '.specify/companion.yml'), 'workflow: one\n');
    answer('That workflow is gone.');
    await settle();
    expect(mockWriteWorkflow.mock.calls.map(([, root, name]) => [root, name])).toEqual([[api, 'one'], [api, 'two']]);
    expect(new Set(posts().map(({ type }) => type))).toEqual(new Set(['projects']));
    expect(shown()?.project).toBe(web);
    expect(shown()?.projects[0]).toMatchObject({ root: api, buildState: 'never-built' });
    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith('api: That workflow is gone.');
});

it('keeps one line of writes per project, across leaving and coming back', async () => {
    await openOn([api, web]);
    let answer: (refused: null) => void = () => undefined;
    mockWriteWorkflow.mockImplementationOnce(() => new Promise(resolve => { answer = resolve; }));
    await send({ type: 'selectWorkflow', name: 'one' });
    await send({ type: 'selectProject', root: web });
    await send({ type: 'selectProject', root: api });
    await send({ type: 'selectWorkflow', name: 'two' });
    expect(mockWriteWorkflow).toHaveBeenCalledTimes(1);
    answer(null);
    await settle();
    expect(mockWriteWorkflow).toHaveBeenCalledTimes(2);
});

it('drops a click made on the page of the project just left', async () => {
    await openOn([api, web]);
    const page = /data-page="(\w+)"/.exec(panel.webview.html)![1];
    await send({ type: 'selectProject', root: web, page });
    await send({ type: 'build', page });
    expect(run).not.toHaveBeenCalledWith('speckit.companion.buildPipeline', expect.anything());
});

it('asks before leaving instructions that are not saved', async () => {
    const ask = vscode.window.showWarningMessage as jest.Mock;
    await openOn([api, web]);
    await send({ type: 'draft', open: true });
    ask.mockResolvedValueOnce(undefined);
    await send({ type: 'selectProject', root: web });
    expect(shown()?.project).toBe(api);
    ask.mockResolvedValueOnce('Discard and switch');
    await send({ type: 'selectProject', root: web });
    await send({ type: 'ready' });
    expect(shown()?.project).toBe(web);
});

it('keeps an unsaved edit on screen when its folder leaves, and moves on once it is closed', async () => {
    await openOn([api, web], web);
    await send({ type: 'draft', open: true });
    projects.open(api);
    __fireWorkspaceFoldersChange();
    await settle();
    expect(shown()?.project).toBe(web);
    await send({ type: 'draft', open: false });
    await send({ type: 'ready' });
    expect(shown()?.project).toBe(api);
});

it('moves on from a folder that left while the folder around it stays open', async () => {
    const around = path.dirname(web);
    await openOn([api, around, web], web);
    projects.open(api, around);
    __fireWorkspaceFoldersChange();
    await send({ type: 'ready' });
    expect(shown()?.project).toBe(api);
});

it('reads every project\'s build state again when the menu opens', async () => {
    await openOn([api, web]);
    fs.rmSync(path.join(web, '.specify/companion.yml'));
    await send({ type: 'readProjects' });
    expect(shown()?.projects[1]).toMatchObject({ root: web, buildState: 'unconfigured' });
});

it('stays when the folder only lost its Spec Kit files', async () => {
    await openOn([api, web], web);
    fs.rmSync(path.join(web, '.specify'), { recursive: true });
    __fireWorkspaceFoldersChange();
    await settle();
    expect(shown()?.project).toBe(web);
    expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
});

it('goes back to the window\'s project and says so when the shown folder leaves', async () => {
    await openOn([api, web, stock], web);
    projects.open(api, stock);
    __fireWorkspaceFoldersChange();
    await send({ type: 'ready' });
    expect(shown()?.project).toBe(api);
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        'web is no longer open in this window. The Workflow Builder shows api.');
});

it('has no project menu with one project', async () => {
    await openOn([web]);
    expect(shown()?.projects).toHaveLength(1);
    await send({ type: 'build' });
    expect(run).toHaveBeenLastCalledWith('speckit.companion.buildPipeline', { quiet: true, project: web });
});
