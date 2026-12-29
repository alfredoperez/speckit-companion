/**
 * What the panel does when the webview asks it for something.
 *
 * Every action in the builder crosses this seam: the webview sends a message,
 * the panel writes a file or runs a script and draws the answer. Everything on
 * the far side of it was tested — the webview asserts it sent the message, the
 * Python asserts the write is refused correctly — and the receiving end was
 * not, so a handler that passed the wrong argument, or wrote nothing at all,
 * went through green.
 *
 * The workspace here is a real directory, because half of what these handlers
 * do is read and write real files. Only the two seams that shell out — the
 * graph reader and the configuration writer — are stood in for.
 */
import { SetupVerb, setupCommand } from '../../../src/protocol/setup';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import type { PipelineGraphResult } from '../../../src/protocol/pipeline';

// The same module `vscode` maps to, imported by path for the stub factory,
// which is a testing affordance rather than part of the editor's API.
import { createMockWebviewPanel } from '../../__mocks__/vscode';
import * as graphModule from '../../../src/features/specs/pipelineGraph';
import { readPipelineBuildState } from '../../../src/features/specs/pipelineBuild';
import {
    PipelineBuilderPanel,
    registerPipelineBuilderCommands,
} from '../../../src/features/pipeline-builder/builderPanel';

jest.mock('../../../src/features/specs/pipelineGraph');
jest.mock('../../../src/features/specs/pipelineBuild', () => {
    const actual = jest.requireActual('../../../src/features/specs/pipelineBuild');
    return { ...actual, readPipelineBuildState: jest.fn(() => ({ kind: 'current' })) };
});

const graph = graphModule as jest.Mocked<typeof graphModule>;

const WRITE_SCRIPT = '/ext/scripts/config_write.py';
const REPAIR_SCRIPT = '/ext/scripts/config_repair.py';
const GRAPH_SCRIPT = '/ext/scripts/pipeline-graph.py';

type Panel = ReturnType<typeof createMockWebviewPanel>;

let workspace: string;
let extensionPath: string;
let panel: Panel;

/** A node file as the extension ships it, fences and all. */
function shippedNode(command: string, id: string, body: string): string {
    const file = path.join(extensionPath, 'apps', 'speckit-extension', 'nodes', command, `${id}.md`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body, 'utf8');
    return file;
}

/** Where this project's own copy of a node would live. */
function ownNode(command: string, id: string): string {
    return path.join(workspace, '.specify', 'companion', 'nodes', command, `${id}.md`);
}

/** Open the panel and hand back the webview stub it is talking to. */
function openPanel(): Panel {
    (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [
        { uri: vscode.Uri.file(workspace) },
    ];
    PipelineBuilderPanel.show(
        { extensionPath, subscriptions: [], globalStorageUri: { fsPath: path.join(workspace, '.storage') } } as unknown as vscode.ExtensionContext,
        vscode.window.createOutputChannel('test') as vscode.OutputChannel,
    );
    return (vscode.window.createWebviewPanel as jest.Mock).mock.results.at(-1)!.value as Panel;
}

const buildState = readPipelineBuildState as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    buildState.mockReturnValue({ kind: 'current' });
    workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-ws-'));
    extensionPath = fs.mkdtempSync(path.join(os.tmpdir(), 'builder-ext-'));
    // A project with the Companion spec-kit extension installed, which is what
    // every handler below is about. Without it the panel draws the stock board.
    fs.mkdirSync(path.join(workspace, '.specify', 'extensions', 'companion'),
        { recursive: true });

    graph.resolveConfigWriteScript.mockReturnValue(WRITE_SCRIPT);
    graph.resolveConfigRepairScript.mockReturnValue(REPAIR_SCRIPT);
    graph.resolveGraphScript.mockReturnValue(GRAPH_SCRIPT);
    graph.readPipelineGraph.mockResolvedValue({ error: 'stub' });
    for (const write of [
        graph.writeNodeOrder, graph.writePhases, graph.writeHook, graph.removeHook, graph.moveHook,
        graph.writeWorkflow, graph.createWorkflow, graph.createStep, graph.applyRepair,
        graph.writeTemplateSection,
    ]) {
        (write as jest.Mock).mockResolvedValue(null);
    }

    // The shared stub records the call and does nothing; these handlers write and
    // delete real files, so the delete has to actually happen for a test to mean it.
    (vscode.workspace.fs.delete as jest.Mock).mockImplementation(
        async (uri: { fsPath: string }) => { fs.rmSync(uri.fsPath, { force: true }); });

    (vscode.window.createWebviewPanel as jest.Mock).mockImplementation(
        createMockWebviewPanel);
    panel = openPanel();
});

afterEach(() => {
    panel.__fireDispose();
    fs.rmSync(workspace, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    fs.rmSync(extensionPath, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe('a message the panel does not know', () => {
    it('is logged rather than thrown, so one bad message cannot kill the panel', async () => {
        await expect(panel.__receive({ type: 'nonsense' })).resolves.toBeUndefined();
    });
});

describe('drawing the pipeline', () => {
    it('answers the first message with the graph and the build state', async () => {
        await panel.__receive({ type: 'ready' });
        const sent = panel.__lastPosted('graph');
        expect(sent.graph).toEqual({ error: 'stub' });
        expect(sent.buildState).toBe('current');
    });

    it('says what is missing when the spec-kit half is not installed', async () => {
        graph.resolveGraphScript.mockReturnValue(null);
        await panel.__receive({ type: 'ready' });
        expect(panel.__lastPosted('graph').graph).toEqual({
            error: 'The Workflow Builder needs the companion spec-kit extension.',
        });
        expect(graph.readPipelineGraph).not.toHaveBeenCalled();
    });

    // Every input a build reads, not only `companion.yml`: a rewritten node, a
    // named workflow the panel is writing to instead, a fragment, a template.
    it('redraws when any build input changes on disk', async () => {
        const watched = (vscode.workspace.createFileSystemWatcher as jest.Mock)
            .mock.calls.map(([pattern]) => pattern.pattern ?? String(pattern));
        expect(watched).toEqual(expect.arrayContaining([
            expect.stringContaining('companion.yml'),
            expect.stringContaining('nodes'),
            expect.stringContaining('workflows'),
        ]));

        const watchers = (vscode.workspace.createFileSystemWatcher as jest.Mock)
            .mock.results.map(r => r.value);
        for (const watcher of watchers) {
            const before = panel.__posted.length;
            await watcher.fireChange(vscode.Uri.file('x'));
            expect(panel.__posted.length).toBeGreaterThan(before);
        }
    });

    it('watches the project\'s own nodes, not only the configuration file', () => {
        const globs = (vscode.workspace.createFileSystemWatcher as jest.Mock)
            .mock.calls.map(([pattern]) => pattern.pattern);
        expect(globs).toContain('.specify/companion.yml');
        expect(globs).toContain('.specify/companion/nodes/**/*.md');
    });
});

describe('building', () => {
    it('runs the same command the palette runs', async () => {
        await panel.__receive({ type: 'build' });
        expect(vscode.commands.executeCommand)
            .toHaveBeenCalledWith('speckit.companion.buildPipeline', { quiet: true, project: workspace });
    });

    it('asks the command to keep quiet, since the panel reports the result itself', async () => {
        await panel.__receive({ type: 'preview' });
        expect(vscode.commands.executeCommand)
            .toHaveBeenCalledWith('speckit.companion.previewPipelineBuild', { quiet: true, project: workspace });
    });

    it('marks the panel busy while it runs, and free again after', async () => {
        await panel.__receive({ type: 'build' });
        const busy = panel.__posted.filter((m: { type: string }) => m.type === 'busy');
        expect(busy.map((m: { busy: boolean }) => m.busy)).toEqual([true, false]);
    });

    it('frees the panel even when the build throws', async () => {
        (vscode.commands.executeCommand as jest.Mock)
            .mockRejectedValueOnce(new Error('build blew up'));
        await panel.__receive({ type: 'preview' });
        const busy = panel.__posted.filter((m: { type: string }) => m.type === 'busy');
        expect(busy.at(-1)).toEqual({ type: 'busy', busy: false });
    });

    it('reports what the build did, in the panel that asked for it', async () => {
        const report = {
            ok: true, at: '14:02', commands: 5, changed: [], dryRun: false, output: '[build] ok',
        };
        (vscode.commands.executeCommand as jest.Mock).mockResolvedValueOnce(report);
        await panel.__receive({ type: 'build' });
        expect(panel.__lastPosted('buildReport').report).toEqual(report);
    });

    it('drops the report once the pipeline moves under it', async () => {
        (vscode.commands.executeCommand as jest.Mock).mockResolvedValueOnce({
            ok: true, at: '14:02', commands: 5, changed: [], dryRun: false, output: 'x',
        });
        await panel.__receive({ type: 'build' });
        buildState.mockReturnValue({ kind: 'stale' });
        await panel.__receive({ type: 'selectWorkflow', name: 'bugfix' });
        expect(panel.__lastPosted('buildReport').report).toBeNull();
    });

    it('keeps Built through the redraw the build\'s own writes cause', async () => {
        (vscode.commands.executeCommand as jest.Mock).mockResolvedValueOnce({
            ok: true, at: '14:02', commands: 5, changed: [], dryRun: false, output: 'x',
        });
        await panel.__receive({ type: 'build' });
        const watchers = (vscode.workspace.createFileSystemWatcher as jest.Mock)
            .mock.results.map(r => r.value);
        await watchers[0].fireChange(vscode.Uri.file('commands/speckit.companion.specify.md'));
        expect(panel.__lastPosted('buildReport').report).not.toBeNull();
    });

    it('answers only the build when Build is pressed while Review\'s preview still runs', async () => {
        let finishPreview: (report: unknown) => void = () => undefined;
        (vscode.commands.executeCommand as jest.Mock)
            .mockImplementationOnce(() => new Promise(resolve => { finishPreview = resolve; }))
            .mockResolvedValueOnce({ ok: true, at: '14:02', commands: 5, changed: [], dryRun: false, output: 'x' });
        const preview = panel.__receive({ type: 'preview' });
        await panel.__receive({ type: 'build' });
        finishPreview({ ok: true, at: '14:02', commands: 5, changed: [], dryRun: true, output: 'x' });
        await preview;
        const reports = panel.__posted.filter((m: { type: string; report?: unknown }) =>
            m.type === 'buildReport' && m.report);
        expect(reports.map((m: { report: { dryRun: boolean } }) => m.report.dryRun)).toEqual([false]);
    });

    it('drops it for a change made outside the panel too', async () => {
        (vscode.commands.executeCommand as jest.Mock).mockResolvedValueOnce({
            ok: true, at: '14:02', commands: 5, changed: [], dryRun: false, output: 'x',
        });
        await panel.__receive({ type: 'build' });
        buildState.mockReturnValue({ kind: 'stale' });
        const watchers = (vscode.workspace.createFileSystemWatcher as jest.Mock)
            .mock.results.map(r => r.value);
        await watchers[0].fireChange(vscode.Uri.file('companion.yml'));
        expect(panel.__lastPosted('buildReport').report).toBeNull();
    });

    it('leaves the header saying nothing when the command had nothing to report', async () => {
        (vscode.commands.executeCommand as jest.Mock).mockResolvedValueOnce(null);
        await panel.__receive({ type: 'preview' });
        expect(panel.__lastPosted('buildReport').report).toBeNull();
    });

    it('reports after the redraw, so the redraw does not wipe what it just said', async () => {
        (vscode.commands.executeCommand as jest.Mock).mockResolvedValueOnce({
            ok: true, at: '14:02', commands: 5, changed: [], dryRun: false, output: 'x',
        });
        await panel.__receive({ type: 'build' });
        expect(panel.__lastPosted('buildReport').report).not.toBeNull();
    });

    it('logs a failed action rather than losing it to an unhandled rejection', async () => {
        const channel = (vscode.window.createOutputChannel as jest.Mock)
            .mock.results.at(-1)!.value;
        (vscode.commands.executeCommand as jest.Mock)
            .mockRejectedValueOnce(new Error('build blew up'));
        await panel.__receive({ type: 'build' });
        expect(channel.appendLine).toHaveBeenCalledWith(
            expect.stringContaining('build blew up'));
    });
});

describe('the line that explains the board', () => {
    /** A readable graph, so the panel has something to stamp `firstRun` onto. */
    const READABLE = { steps: [], warnings: [] } as unknown as PipelineGraphResult;

    /** A panel whose workspace can actually remember, which the shared one cannot. */
    function openWithMemory(store: Map<string, unknown>): Panel {
        panel.__fireDispose();
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [
            { uri: vscode.Uri.file(workspace) },
        ];
        PipelineBuilderPanel.show(
            {
                extensionPath,
                subscriptions: [],
                workspaceState: {
                    get: (key: string) => store.get(key),
                    update: async (key: string, value: unknown) => { store.set(key, value); },
                },
            } as unknown as vscode.ExtensionContext,
            vscode.window.createOutputChannel('test') as vscode.OutputChannel,
        );
        return (vscode.window.createWebviewPanel as jest.Mock)
            .mock.results.at(-1)!.value as Panel;
    }

    it('is offered to a workspace that has never read it', async () => {
        graph.readPipelineGraph.mockResolvedValue(READABLE);
        panel = openWithMemory(new Map());
        await panel.__receive({ type: 'ready' });
        expect(panel.__lastPosted('graph').graph.firstRun).toBe(true);
    });

    it('is not offered again once it has been read', async () => {
        graph.readPipelineGraph.mockResolvedValue(READABLE);
        panel = openWithMemory(new Map());
        await panel.__receive({ type: 'dismissFirstRun' });
        expect(panel.__lastPosted('graph').graph.firstRun).toBe(false);
    });

    it('does not fall over in a workspace with nothing to remember with', async () => {
        await expect(panel.__receive({ type: 'dismissFirstRun' })).resolves.toBeUndefined();
        expect(panel.__lastPosted('graph')).toBeDefined();
    });
});

describe('reading a node', () => {
    it('sends the instructions with the fences named rather than shown', async () => {
        shippedNode('specify', 'draft', [
            '---', 'id: draft', 'kind: author', '---', '',
            'Write the spec.', '',
            '<!-- speckit-companion:part quality -->',
            '<!-- /speckit-companion:part quality -->', '',
        ].join('\n'));

        await panel.__receive({ type: 'readNode', command: 'specify', nodeId: 'draft' });
        const sent = panel.__lastPosted('nodeBody');
        expect(sent.body).toBe('Write the spec.');
        expect(sent.parts).toEqual(['quality']);
        expect(sent.editable).toContain('speckit-companion:part quality');
    });

    it('says nothing at all for a node that is not anywhere', async () => {
        await panel.__receive({ type: 'readNode', command: 'specify', nodeId: 'ghost' });
        expect(panel.__lastPosted('nodeBody')).toBeUndefined();
    });

    it('reads a step\'s own preamble through the same path', async () => {
        shippedNode('plan', '_frame', '---\nid: _frame\n---\n\nHow planning works.\n');
        await panel.__receive({ type: 'readFrame', command: 'plan' });
        expect(panel.__lastPosted('nodeBody')).toMatchObject({
            nodeId: '_frame', body: 'How planning works.',
        });
    });

    it('prefers the project\'s copy over the shipped one', async () => {
        shippedNode('specify', 'draft', '---\nid: draft\n---\n\nTheirs.\n');
        const own = ownNode('specify', 'draft');
        fs.mkdirSync(path.dirname(own), { recursive: true });
        fs.writeFileSync(own, '---\nid: draft\n---\n\nOurs.\n', 'utf8');

        await panel.__receive({ type: 'readNode', command: 'specify', nodeId: 'draft' });
        expect(panel.__lastPosted('nodeBody').body).toBe('Ours.');
    });
});

describe('saving a node is what makes it yours', () => {
    beforeEach(() => {
        shippedNode('specify', 'draft', [
            '---', 'id: draft', 'kind: author', 'reads: []', '---', '',
            'Write the spec.', '',
        ].join('\n'));
    });

    it('writes the project\'s own copy, leaving the shipped node alone', async () => {
        const shipped = path.join(
            extensionPath, 'apps', 'speckit-extension', 'nodes', 'specify', 'draft.md');
        const before = fs.readFileSync(shipped, 'utf8');

        await panel.__receive({
            type: 'saveNode', command: 'specify', nodeId: 'draft', body: 'Write it our way.',
        });

        expect(fs.readFileSync(ownNode('specify', 'draft'), 'utf8'))
            .toContain('Write it our way.');
        expect(fs.readFileSync(shipped, 'utf8')).toBe(before);
    });

    it('carries the build\'s metadata across rather than losing it to the edit', async () => {
        await panel.__receive({
            type: 'saveNode', command: 'specify', nodeId: 'draft', body: 'Write it our way.',
        });
        const saved = fs.readFileSync(ownNode('specify', 'draft'), 'utf8');
        expect(saved).toContain('id: draft');
        expect(saved).toContain('kind: author');
        expect(saved).toContain('reads: []');
    });

    it('redraws and re-reads, so the canvas and the inspector both catch up', async () => {
        await panel.__receive({
            type: 'saveNode', command: 'specify', nodeId: 'draft', body: 'Ours now.',
        });
        expect(panel.__lastPosted('graph')).toBeDefined();
        expect(panel.__lastPosted('nodeBody').body).toBe('Ours now.');
    });

    it('offers an undo that removes a first copy, and puts back the text of a later one', async () => {
        const own = ownNode('specify', 'draft');
        const save = (body: string) => panel.__receive({ type: 'saveNode', command: 'specify', nodeId: 'draft', body });
        const undo = () => panel.__receive({ type: 'undo', token: 'save:specify:draft' });

        await save('First.');
        expect(panel.__lastPosted('status').status.undo.token).toBe('save:specify:draft');
        await undo();
        expect(fs.existsSync(own)).toBe(false);

        await save('First.');
        const first = fs.readFileSync(own, 'utf8');
        await save('Second.');
        await undo();
        expect(fs.readFileSync(own, 'utf8')).toBe(first);
    });

    it('says so rather than writing a node it cannot find', async () => {
        await panel.__receive({
            type: 'saveNode', command: 'specify', nodeId: 'ghost', body: 'anything',
        });
        expect(panel.__lastPosted('notice').text).toContain('ghost');
        expect(fs.existsSync(ownNode('specify', 'ghost'))).toBe(false);
    });
});

describe('giving a node back', () => {
    // This used to stand up the project's copy and nothing else, and assert the
    // delete happened — which is the bug in miniature. "Give it back" only means
    // something when there is something to give it back TO.
    beforeEach(() => {
        shippedNode('specify', 'draft', '---\nid: draft\n---\n\nWrite the spec.\n');
    });

    /** A project's own copy of the shipped `draft` node, on disk. */
    function ourCopy(): string {
        const own = ownNode('specify', 'draft');
        fs.mkdirSync(path.dirname(own), { recursive: true });
        fs.writeFileSync(own, 'ours', 'utf8');
        return own;
    }

    it('drops the project\'s copy and redraws', async () => {
        const own = ourCopy();

        await panel.__receive({ type: 'restoreNode', command: 'specify', nodeId: 'draft' });

        expect(fs.existsSync(own)).toBe(false);
        expect(panel.__lastPosted('graph')).toBeDefined();
    });

    it('does nothing when there was no copy to give back', async () => {
        await panel.__receive({ type: 'restoreNode', command: 'specify', nodeId: 'draft' });
        expect(panel.__lastPosted('graph')).toBeUndefined();
    });

    it('says what it did, in the panel', async () => {
        ourCopy();
        await panel.__receive({ type: 'restoreNode', command: 'specify', nodeId: 'draft' });

        const status = panel.__lastPosted('status').status;
        expect(status.text).toBe('draft runs the default node again');
        expect(status.detail).toBe('Your copy went to the trash');
        expect(status.undo.token).toBe('restore:specify:draft');
    });

    // The panel forgets the held copy on close; the trash outlives that.
    it('deletes through the editor, into the trash, not straight off the disk', async () => {
        ourCopy();
        await panel.__receive({ type: 'restoreNode', command: 'specify', nodeId: 'draft' });

        const [uri, options] = (vscode.workspace.fs.delete as jest.Mock).mock.calls.at(-1)!;
        expect(uri.fsPath).toBe(ownNode('specify', 'draft'));
        expect(options).toEqual({ useTrash: true });
    });

    it('puts the deleted copy back, contents and all, when Undo is pressed', async () => {
        const own = ourCopy();
        await panel.__receive({ type: 'restoreNode', command: 'specify', nodeId: 'draft' });
        expect(fs.existsSync(own)).toBe(false);

        await panel.__receive({ type: 'undo', token: 'restore:specify:draft' });

        expect(fs.readFileSync(own, 'utf8')).toBe('ours');
        expect(panel.__lastPosted('status').status).toBeNull();
    });

    // The way back holds the only copy, so a failed restore must not spend it.
    it('keeps the way back when the restore fails, and says so', async () => {
        const own = ourCopy();
        await panel.__receive({ type: 'restoreNode', command: 'specify', nodeId: 'draft' });

        // A file standing where the node's directory has to go, so the restore
        // cannot make the folder and throws.
        const dir = path.dirname(own);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.writeFileSync(dir, 'in the way', 'utf8');

        await panel.__receive({ type: 'undo', token: 'restore:specify:draft' });
        expect(panel.__lastPosted('notice').text).toContain('Could not take that back');

        // Still on offer, so the second press succeeds where the first failed.
        fs.rmSync(dir, { force: true });
        await panel.__receive({ type: 'undo', token: 'restore:specify:draft' });
        expect(fs.readFileSync(own, 'utf8')).toBe('ours');
    });

    it('refuses a node that ships nowhere, naming an action the panel can do', async () => {
        const own = ownNode('specify', 'invented');
        fs.mkdirSync(path.dirname(own), { recursive: true });
        fs.writeFileSync(own, 'ours', 'utf8');

        await panel.__receive({ type: 'restoreNode', command: 'specify', nodeId: 'invented' });

        expect(panel.__lastPosted('notice').text).toContain('Remove from the run');
        expect(fs.existsSync(own)).toBe(true);
    });
});

describe('a write that the configuration refuses', () => {
    it('tells the panel the reason, in the panel', async () => {
        graph.writeNodeOrder.mockResolvedValue('handoff has to run last.');
        await panel.__receive({
            type: 'reorderNodes', command: 'specify', order: ['handoff', 'draft'],
        });
        expect(panel.__lastPosted('notice').text).toBe('handoff has to run last.');
    });

    it('redraws from disk, so the refused drag undoes itself', async () => {
        graph.writeNodeOrder.mockResolvedValue('no.');
        await panel.__receive({ type: 'reorderNodes', command: 'specify', order: ['a'] });
        expect(panel.__lastPosted('graph')).toBeDefined();
    });

    it('names what was being done when the spec-kit half is missing', async () => {
        graph.resolveConfigWriteScript.mockReturnValue(null);
        await panel.__receive({ type: 'reorderNodes', command: 'specify', order: ['a'] });
        expect(panel.__lastPosted('notice').text)
            .toBe('Reordering needs the companion spec-kit extension.');
        expect(graph.writeNodeOrder).not.toHaveBeenCalled();
    });
});

describe('each action reaches its own writer', () => {
    it('sends a reorder as the step\'s whole order', async () => {
        await panel.__receive({
            type: 'reorderNodes', command: 'plan', order: ['a', 'b'],
        });
        expect(graph.writeNodeOrder)
            .toHaveBeenCalledWith(WRITE_SCRIPT, workspace, 'plan', ['a', 'b']);
    });

    it('sends a regrouping with the rename, so the hooks follow the phase', async () => {
        const phases = [{ name: 'gather', nodes: ['a'] }];
        await panel.__receive({
            type: 'setPhases', command: 'plan', phases, renamed: { from: 'x', to: 'gather' },
        });
        expect(graph.writePhases).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'plan', phases, { from: 'x', to: 'gather' });
    });

    it('sends a hook removal by its address', async () => {
        await panel.__receive({
            type: 'removeHook', command: 'plan', anchor: 'draft', when: 'after', index: 1,
        });
        expect(graph.removeHook)
            .toHaveBeenCalledWith(WRITE_SCRIPT, workspace, 'plan', 'after', 'draft', 1);
    });

    it('switches the whole configuration by name', async () => {
        await panel.__receive({ type: 'selectWorkflow', name: 'shipped' });
        expect(graph.writeWorkflow).toHaveBeenCalledWith(WRITE_SCRIPT, workspace, 'shipped');
    });
});

describe('attaching work', () => {
    it('sends a shell hook as something to run', async () => {
        await panel.__receive({
            type: 'addHook', command: 'plan', anchor: 'draft', when: 'after',
            hookType: 'command', value: './check.sh',
        });
        expect(graph.writeHook).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'plan',
            expect.objectContaining({ type: 'command', run: './check.sh' }));
    });

    it('sends a skill hook as a reference, with its extra line', async () => {
        await panel.__receive({
            type: 'addHook', command: 'plan', anchor: 'draft', when: 'before',
            hookType: 'skill', value: 'house-check', note: 'only on big specs',
        });
        expect(graph.writeHook).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'plan',
            expect.objectContaining({
                type: 'skill', ref: 'house-check', text: 'only on big specs',
            }));
    });

    it('leaves the extra line off a hook that has none', async () => {
        await panel.__receive({
            type: 'addHook', command: 'plan', anchor: 'draft', when: 'before',
            hookType: 'node', value: 'review',
        });
        expect((graph.writeHook.mock.calls[0][3] as { text?: string }).text).toBeUndefined();
    });

    it('sends a prompt hook as the instruction itself', async () => {
        await panel.__receive({
            type: 'addHook', command: 'plan', anchor: 'draft', when: 'after',
            hookType: 'prompt', value: 'Check the budget.',
        });
        expect(graph.writeHook).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'plan',
            expect.objectContaining({ type: 'prompt', text: 'Check the budget.' }));
    });

    it('carries the index through, so an edit replaces rather than adds', async () => {
        await panel.__receive({
            type: 'addHook', command: 'plan', anchor: 'draft', when: 'after',
            hookType: 'prompt', value: 'Changed.', editIndex: 2,
        });
        expect((graph.writeHook.mock.calls[0][3] as { editIndex?: number }).editIndex).toBe(2);
    });
});

describe('putting a dropped node back', () => {
    const message = {
        type: 'addNode', command: 'plan', nodeId: 'research', phase: 'gather',
        order: ['research', 'draft'],
        phases: [{ name: 'gather', nodes: ['research', 'draft'] }],
    };

    it('sends where it sits and when it runs in one write', async () => {
        await panel.__receive(message);
        expect(graph.writePhases).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'plan',
            [{ name: 'gather', nodes: ['research', 'draft'] }],
            undefined, ['research', 'draft']);
        expect(graph.writeNodeOrder).not.toHaveBeenCalled();
    });

    it('reports a refusal in the panel, with nothing written', async () => {
        graph.writePhases.mockResolvedValue('that phase does not exist.');
        await panel.__receive(message);
        expect(panel.__lastPosted('notice').text).toBe('that phase does not exist.');
    });
});

describe('running a different block in a node\'s place', () => {
    const message = {
        type: 'useVariant', command: 'specify',
        replaces: 'draft-spec', variant: 'draft-spec-ears',
        order: ['resolve-dir', 'draft-spec-ears', 'handoff'],
        phases: [{ name: 'author', nodes: ['resolve-dir', 'draft-spec-ears', 'handoff'] }],
    };

    // A swap is an add and a drop at once, and each half is checked against the
    // other as it currently stands — so whichever went first was refused for
    // disagreeing with the half that had not moved. Replace never worked from
    // the panel; only the tests, which sent both halves together, ever saw it.
    it('sends both halves in one write, so neither is checked against a stale other', async () => {
        await panel.__receive(message);
        expect(graph.writePhases).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'specify',
            [{ name: 'author', nodes: ['resolve-dir', 'draft-spec-ears', 'handoff'] }],
            { from: 'draft-spec', to: 'draft-spec-ears' },
            ['resolve-dir', 'draft-spec-ears', 'handoff']);
        expect(graph.writeNodeOrder).not.toHaveBeenCalled();
    });

    // A node id is a hook anchor, so the swap renames one. Without the carry,
    // work attached to the block you replaced is warned about and skipped —
    // the same silent detachment a phase rename used to cause.
    it('carries the hooks that were on the block it replaced', async () => {
        await panel.__receive(message);
        expect(graph.writePhases.mock.calls[0][4])
            .toEqual({ from: 'draft-spec', to: 'draft-spec-ears' });
    });

    it('reports a refusal in the panel, with nothing written', async () => {
        graph.writePhases.mockResolvedValue('that node has no phase.');
        await panel.__receive(message);
        expect(panel.__lastPosted('notice').text).toBe('that node has no phase.');
    });
});

describe('changing the shape of a step\'s document', () => {
    it('points one section at a fragment', async () => {
        await panel.__receive({
            type: 'setTemplateSection', command: 'specify',
            heading: 'User Scenarios & Testing', fragment: 'outcomes',
        });
        expect(graph.writeTemplateSection).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'specify', 'User Scenarios & Testing', 'outcomes');
    });

    it('an empty fragment is how a section goes back to the shipped one', async () => {
        await panel.__receive({
            type: 'setTemplateSection', command: 'specify',
            heading: 'User Scenarios & Testing', fragment: '',
        });
        expect(graph.writeTemplateSection).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'specify', 'User Scenarios & Testing', '');
    });

    it('reports a refusal in the panel rather than swallowing it', async () => {
        graph.writeTemplateSection.mockResolvedValue('no fragment called nope.');
        await panel.__receive({
            type: 'setTemplateSection', command: 'specify',
            heading: 'User Scenarios & Testing', fragment: 'nope',
        });
        expect(panel.__lastPosted('notice').text).toBe('no fragment called nope.');
    });
});

describe('taking back a configuration write', () => {
    const BEFORE = '# our notes\nhooks:\n  plan: [one, two]\n';
    const config = () => path.join(workspace, '.specify', 'companion.yml');
    const writes = (text: string) => async () => { fs.writeFileSync(config(), text, 'utf8'); return null; };
    const REMOVE = { type: 'removeHook', command: 'plan', anchor: 'draft', when: 'after', index: 1 };

    function drawsWorkflow(active: string) {
        graph.readPipelineGraph.mockResolvedValue({
            steps: [],
            workflows: { active, available: active ? [active] : [] },
            choices: { skills: [], nodes: [], fragments: [], presets: [] },
            configured: true,
            customised: true,
            warnings: [],
            counts: { steps: 0, phases: 0, nodes: 0, hooks: 0, stockHooks: 0 },
        });
    }

    beforeEach(() => {
        fs.writeFileSync(config(), BEFORE, 'utf8');
        drawsWorkflow('');
    });

    it('puts a removed hook back exactly as it was written, comments included', async () => {
        graph.removeHook.mockImplementation(writes('hooks:\n  plan: [one]\n'));
        await panel.__receive(REMOVE);
        const { undo } = panel.__lastPosted('status').status;
        expect(undo.token).toBe('remove-hook:plan:after:draft:1');
        await panel.__receive({ type: 'undo', token: undo.token });
        expect(fs.readFileSync(config(), 'utf8')).toBe(BEFORE);
    });

    it('refuses to undo over a change made since, and leaves that change alone', async () => {
        graph.removeHook.mockImplementation(writes('hooks:\n  plan: [one]\n'));
        await panel.__receive(REMOVE);
        fs.writeFileSync(config(), 'typed since', 'utf8');
        await panel.__receive({ type: 'undo', token: 'remove-hook:plan:after:draft:1' });
        expect(panel.__lastPosted('notice').text).toContain('companion.yml changed since');
        expect(fs.readFileSync(config(), 'utf8')).toBe('typed since');
    });

    it('restores the active workflow without rolling back other edits made during the write', async () => {
        const directory = path.join(workspace, '.specify', 'companion', 'workflows');
        fs.mkdirSync(directory, { recursive: true });
        const active = path.join(directory, '2026-12-28.yml');
        const other = path.join(directory, 'other.yml');
        fs.writeFileSync(config(), 'workflow: 2026-12-28\n');
        drawsWorkflow('2026-12-28');
        fs.writeFileSync(active, BEFORE);
        fs.writeFileSync(other, '# old notes\n');
        graph.removeHook.mockImplementation(async () => {
            fs.writeFileSync(active, 'hooks:\n  plan: [one]\n');
            fs.writeFileSync(other, '# new notes\n');
            return null;
        });
        await panel.__receive(REMOVE);
        await panel.__receive({ type: 'undo', token: 'remove-hook:plan:after:draft:1' });
        expect(fs.readFileSync(active, 'utf8')).toBe(BEFORE);
        expect(fs.readFileSync(other, 'utf8')).toBe('# new notes\n');
    });

    it('gives a replaced step its nodes back and keeps the document', async () => {
        shippedNode('plan', 'draft', '---\nid: draft\n---\n\nWrite it down.\n');
        graph.writePhases.mockImplementation(writes('steps: {}\n'));
        await panel.__receive({ type: 'replaceStep', command: 'plan' });
        await panel.__receive({ type: 'undo', token: 'replace:plan' });
        expect(fs.readFileSync(config(), 'utf8')).toBe(BEFORE);
        expect(fs.existsSync(ownNode('plan', 'plan-ours'))).toBe(true);
    });
});

describe('handing a step to a document of your own', () => {
    beforeEach(() => {
        shippedNode('plan', '_frame', '---\nid: _frame\n---\n\nHow planning works.\n');
        shippedNode('plan', 'research', '---\nid: research\n---\n\nGo and read.\n');
        shippedNode('plan', 'draft', '---\nid: draft\n---\n\nWrite it down.\n');
    });

    it('seeds the file from what the step says today', async () => {
        await panel.__receive({ type: 'replaceStep', command: 'plan' });
        const seeded = fs.readFileSync(ownNode('plan', 'plan-ours'), 'utf8');
        expect(seeded).toContain('How planning works.');
        expect(seeded).toContain('Go and read.');
        expect(seeded).toContain('Write it down.');
    });

    it('leaves the step running that one document and nothing else', async () => {
        await panel.__receive({ type: 'replaceStep', command: 'plan' });
        expect(graph.writePhases).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'plan',
            [{ name: 'our plan', nodes: ['plan-ours'] }],
            undefined, ['plan-ours']);
        expect(graph.writeNodeOrder).not.toHaveBeenCalled();
    });

    it('opens nothing when the write was refused', async () => {
        graph.writePhases.mockResolvedValue('plan-ours reads something it cannot.');
        await panel.__receive({ type: 'replaceStep', command: 'plan' });
        expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
        expect(panel.__lastPosted('notice').text).toBe('plan-ours reads something it cannot.');
    });

    it('opens it, because the point is to adapt it', async () => {
        await panel.__receive({ type: 'replaceStep', command: 'plan' });
        expect(vscode.window.showTextDocument).toHaveBeenCalled();
    });

    it('does not overwrite the document on a second run', async () => {
        await panel.__receive({ type: 'replaceStep', command: 'plan' });
        fs.writeFileSync(ownNode('plan', 'plan-ours'), 'my own words', 'utf8');
        await panel.__receive({ type: 'replaceStep', command: 'plan' });
        expect(fs.readFileSync(ownNode('plan', 'plan-ours'), 'utf8')).toBe('my own words');
    });
});

describe('recovering a configuration that cannot be read', () => {
    it('applies the repair someone picked, then redraws', async () => {
        await panel.__receive({ type: 'repair', repairId: 'drop-empty-phases:tasks' });
        expect(graph.applyRepair)
            .toHaveBeenCalledWith(REPAIR_SCRIPT, workspace, 'drop-empty-phases:tasks');
        expect(panel.__lastPosted('graph')).toBeDefined();
    });

    it('reports a repair that did not work the way a refused edit is reported', async () => {
        graph.applyRepair.mockResolvedValue('There was nothing to drop.');
        await panel.__receive({ type: 'repair', repairId: 'drop-empty-phases:tasks' });
        expect(panel.__lastPosted('notice').text).toBe('There was nothing to drop.');
    });

    it('says what is missing rather than failing silently', async () => {
        graph.resolveConfigRepairScript.mockReturnValue(null);
        await panel.__receive({ type: 'repair', repairId: 'reset-all' });
        expect(panel.__lastPosted('notice').text)
            .toBe('Repairing needs the companion spec-kit extension.');
        expect(graph.applyRepair).not.toHaveBeenCalled();
    });
});

describe('opening the configuration file', () => {
    it('opens it when the project has one', async () => {
        const config = path.join(workspace, '.specify', 'companion.yml');
        fs.mkdirSync(path.dirname(config), { recursive: true });
        fs.writeFileSync(config, 'workflow: shipped\n', 'utf8');

        await panel.__receive({ type: 'openConfig' });
        expect(vscode.window.showTextDocument).toHaveBeenCalled();
    });

    it('explains rather than opening nothing when there is no file', async () => {
        await panel.__receive({ type: 'openConfig' });
        expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
        expect(panel.__lastPosted('notice').text).toContain('no companion.yml');
    });
});

describe('opening a node in the editor', () => {
    it('opens the node file when there is one', async () => {
        shippedNode('specify', 'draft', '---\nid: draft\n---\n\nWrite it.\n');
        await panel.__receive({ type: 'openNode', command: 'specify', nodeId: 'draft' });
        expect(vscode.window.showTextDocument).toHaveBeenCalled();
    });

    it('falls back to the built command, at the node\'s own marker', async () => {
        const built = path.join(workspace, '.specify', 'extensions', 'companion',
            'commands', 'speckit.companion.specify.md');
        fs.mkdirSync(path.dirname(built), { recursive: true });
        fs.writeFileSync(built, 'intro\n<!-- speckit-companion:node draft -->\nbody\n', 'utf8');

        const editor = { revealRange: jest.fn(), selection: undefined };
        const doc = {
            getText: () => fs.readFileSync(built, 'utf8'),
            positionAt: (offset: number) => new vscode.Position(0, offset),
        };
        (vscode.workspace.openTextDocument as jest.Mock).mockResolvedValueOnce(doc);
        (vscode.window.showTextDocument as jest.Mock).mockResolvedValueOnce(editor);

        await panel.__receive({ type: 'openNode', command: 'specify', nodeId: 'draft' });

        expect(editor.revealRange).toHaveBeenCalled();
        expect(editor.selection).toBeDefined();
    });

    it('says to build first when there is nothing to open at all', async () => {
        await panel.__receive({ type: 'openNode', command: 'specify', nodeId: 'draft' });
        expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
            expect.stringContaining('Build the workflow'));
    });
});

describe('starting a new workflow', () => {
    it('creates it and opens it', async () => {
        await panel.__receive({ type: 'newWorkflow', from: 'shipped', name: 'ours' });
        expect(graph.createWorkflow)
            .toHaveBeenCalledWith(WRITE_SCRIPT, workspace, 'ours', 'shipped');
        expect(vscode.window.showTextDocument).toHaveBeenCalled();
    });

    it('opens nothing when it was not created', async () => {
        graph.createWorkflow.mockResolvedValue('a workflow called ours already exists.');
        await panel.__receive({ type: 'newWorkflow', from: 'shipped', name: 'ours' });
        expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
    });
});

describe('a node that ships nowhere cannot be given back', () => {
    // A step handed to one document, or a node someone wrote, exists nowhere
    // else. Deleting it left the configuration ordering a file that was gone —
    // the pipeline read as broken, with no way back from inside the panel.
    it('refuses, and says what to do instead', async () => {
        fs.mkdirSync(path.dirname(ownNode('specify', 'specify-ours')), { recursive: true });
        fs.writeFileSync(ownNode('specify', 'specify-ours'), 'Ours.', 'utf8');

        await panel.__receive({
            type: 'restoreNode', command: 'specify', nodeId: 'specify-ours',
        });

        expect(fs.existsSync(ownNode('specify', 'specify-ours'))).toBe(true);
        expect(panel.__lastPosted('notice').text)
            .toContain('has no default version');
    });
});

describe('adding a step of the project\'s own', () => {
    const ADD = {
        type: 'newStep' as const, name: 'review', label: 'Review the change',
        after: 'implement', writes: 'review.md',
    };

    it('hands every field to the writer', async () => {
        await panel.__receive(ADD);
        expect(graph.createStep).toHaveBeenCalledWith(
            WRITE_SCRIPT, workspace, 'review', 'Review the change', 'implement', 'review.md');
    });

    // A seeded step says "replace this" and nothing else, so a panel that
    // created it and stopped leaves a lane that does nothing.
    it('opens the node there is to edit', async () => {
        await panel.__receive(ADD);
        const opened = (vscode.window.showTextDocument as jest.Mock).mock.calls[0][0];
        expect(String(opened.fsPath ?? opened.path)).toContain(
            path.join('.specify', 'companion', 'nodes', 'review', 'review-work.md'));
    });

    it('opens nothing when the writer refused', async () => {
        graph.createStep.mockResolvedValue("a step called 'review' already exists");
        await panel.__receive(ADD);
        expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
    });

    it('tells the panel why it was refused, not the editor', async () => {
        graph.createStep.mockResolvedValue("a step called 'review' already exists");
        await panel.__receive(ADD);
        expect(panel.__posted.some((m: { type: string; text?: string }) =>
            m.type === 'notice' && String(m.text).includes('already exists'))).toBe(true);
    });

    it('redraws afterwards, so the new lane appears without reopening', async () => {
        graph.readPipelineGraph.mockClear();
        await panel.__receive(ADD);
        expect(graph.readPipelineGraph).toHaveBeenCalled();
    });
});

describe('the panel is one panel', () => {
    it('reveals and refreshes the open one instead of opening a second', () => {
        const before = (vscode.window.createWebviewPanel as jest.Mock).mock.calls.length;
        openPanel();
        expect((vscode.window.createWebviewPanel as jest.Mock).mock.calls.length).toBe(before);
        expect(panel.reveal).toHaveBeenCalled();
    });

    it('opens a fresh one after the first is closed', () => {
        panel.__fireDispose();
        const reopened = openPanel();
        expect(reopened).not.toBe(panel);
        panel = reopened;
    });

    it('refuses to open with no folder open, and says why', () => {
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = undefined;
        const before = (vscode.window.createWebviewPanel as jest.Mock).mock.calls.length;
        PipelineBuilderPanel.show(
            { extensionPath, subscriptions: [], globalStorageUri: { fsPath: path.join(workspace, '.storage') } } as unknown as vscode.ExtensionContext,
            vscode.window.createOutputChannel('test') as vscode.OutputChannel,
        );
        expect((vscode.window.createWebviewPanel as jest.Mock).mock.calls.length).toBe(before);
        expect(vscode.window.showWarningMessage).toHaveBeenCalled();
    });
});

describe('reaching the panel from the palette', () => {
    it('registers the command the manifest promises, under that exact name', () => {
        const subscriptions: unknown[] = [];
        registerPipelineBuilderCommands(
            { extensionPath, subscriptions } as unknown as vscode.ExtensionContext,
            vscode.window.createOutputChannel('test') as vscode.OutputChannel,
        );
        expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
            'speckit.companion.openPipelineBuilder', expect.any(Function));
        expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
            'speckit.companion.openProjectSetup', expect.any(Function));
        expect(subscriptions).toHaveLength(2);
    });

    it('opens the panel when the command runs', () => {
        panel.__fireDispose();
        registerPipelineBuilderCommands(
            { extensionPath, subscriptions: [], globalStorageUri: { fsPath: path.join(workspace, '.storage') } } as unknown as vscode.ExtensionContext,
            vscode.window.createOutputChannel('test') as vscode.OutputChannel,
        );
        const [, run] = (vscode.commands.registerCommand as jest.Mock).mock.calls[0];
        const before = (vscode.window.createWebviewPanel as jest.Mock).mock.calls.length;
        run();
        expect((vscode.window.createWebviewPanel as jest.Mock).mock.calls.length)
            .toBe(before + 1);
        panel = (vscode.window.createWebviewPanel as jest.Mock)
            .mock.results.at(-1)!.value as Panel;
    });
});

describe('taking a node out of the run', () => {
    /** The step as the graph reader would report it, so an undo has a shape to restore. */
    function shaped(): void {
        graph.readPipelineGraph.mockResolvedValue({
            steps: [{
                name: 'specify',
                phases: [
                    { name: 'gather', nodes: [{ id: 'resolve-dir' }] },
                    { name: 'author', nodes: [{ id: 'draft' }] },
                ],
            }],
        } as never);
    }

    it('writes the order and the grouping together, and says what it did', async () => {
        shaped();
        await panel.__receive({
            type: 'removeNode', command: 'specify', nodeId: 'draft',
            order: ['resolve-dir'], phases: [{ name: 'gather', nodes: ['resolve-dir'] }],
        });

        const [, , command, phases, , order] = graph.writePhases.mock.calls.at(-1)!;
        expect(command).toBe('specify');
        expect(phases).toEqual([{ name: 'gather', nodes: ['resolve-dir'] }]);
        expect(order).toEqual(['resolve-dir']);
        expect(panel.__lastPosted('status').status.text)
            .toBe('draft no longer runs in specify');
    });

    it('puts the node back where it was when Undo is pressed', async () => {
        shaped();
        await panel.__receive({
            type: 'removeNode', command: 'specify', nodeId: 'draft',
            order: ['resolve-dir'], phases: [{ name: 'gather', nodes: ['resolve-dir'] }],
        });
        await panel.__receive({ type: 'undo', token: 'remove:specify:draft' });

        const [, , , phases, , order] = graph.writePhases.mock.calls.at(-1)!;
        expect(order).toEqual(['resolve-dir', 'draft']);
        expect(phases).toEqual([
            { name: 'gather', nodes: ['resolve-dir'] },
            { name: 'author', nodes: ['draft'] },
        ]);
    });

    // A promised Undo the panel cannot honour is worse than none offered.
    it('offers no Undo when the shape to go back to could not be read', async () => {
        await panel.__receive({
            type: 'removeNode', command: 'specify', nodeId: 'draft',
            order: ['resolve-dir'], phases: [{ name: 'gather', nodes: ['resolve-dir'] }],
        });
        expect(panel.__lastPosted('status').status.undo).toBeUndefined();
    });

    it('writes nothing and says the reason when the configuration refuses', async () => {
        shaped();
        graph.writePhases.mockResolvedValue('draft has to run last.');
        await panel.__receive({
            type: 'removeNode', command: 'specify', nodeId: 'draft',
            order: ['resolve-dir'], phases: [{ name: 'gather', nodes: ['resolve-dir'] }],
        });
        expect(panel.__lastPosted('notice').text).toBe('draft has to run last.');
        expect(panel.__lastPosted('status')).toBeUndefined();
    });
});

describe('moving a node without dragging it', () => {
    it('sends the whole step\'s shape, and says which node moved', async () => {
        await panel.__receive({
            type: 'moveNode', command: 'specify', nodeId: 'draft',
            order: ['draft', 'resolve-dir'],
            phases: [{ name: 'gather', nodes: ['draft', 'resolve-dir'] }],
        });

        const [, , command, phases, , order] = graph.writePhases.mock.calls.at(-1)!;
        expect(command).toBe('specify');
        expect(order).toEqual(['draft', 'resolve-dir']);
        expect(phases).toEqual([{ name: 'gather', nodes: ['draft', 'resolve-dir'] }]);
        expect(panel.__lastPosted('status').status.text).toBe('draft moved in specify');
    });

    it('names the phase when the node was moved into another one', async () => {
        await panel.__receive({
            type: 'moveNode', command: 'specify', nodeId: 'draft', phase: 'gather',
            order: ['resolve-dir', 'draft'],
            phases: [{ name: 'gather', nodes: ['resolve-dir', 'draft'] }],
        });
        expect(panel.__lastPosted('status').status.text)
            .toBe('draft moved to gather in specify');
    });

    it('writes an allowed move into another phase and says where it went', async () => {
        const phases = [
            { name: 'gather', nodes: ['resolve-dir', 'load-context'] },
            { name: 'author', nodes: ['draft-spec', 'quality-checklist'] },
            { name: 'classify', nodes: ['classify-size', 'persist-size', 'branch'] },
            { name: 'wrap-up', nodes: ['finalize', 'handoff'] },
        ];
        const order = phases.flatMap(p => p.nodes);
        await panel.__receive({
            type: 'moveNode', command: 'specify', nodeId: 'branch', phase: 'classify',
            order, phases,
        });

        const [, , command, written, , writtenOrder] = graph.writePhases.mock.calls.at(-1)!;
        expect(command).toBe('specify');
        expect(written).toEqual(phases);
        expect(writtenOrder).toEqual(order);
        expect(panel.__lastPosted('status').status.text)
            .toBe('branch moved to classify in specify');
        expect(panel.__lastPosted('notice')).toBeUndefined();
    });

    it('says the reason, and claims no move, when the order is refused', async () => {
        graph.writePhases.mockResolvedValue(
            "specify: 'branch' reads 'classify-size', so it cannot run before it.");
        await panel.__receive({
            type: 'moveNode', command: 'specify', nodeId: 'branch', phase: 'gather',
            order: ['resolve-dir', 'branch'],
            phases: [{ name: 'gather', nodes: ['resolve-dir', 'branch'] }],
        });
        expect(panel.__lastPosted('notice').text)
            .toBe("specify: 'branch' reads 'classify-size', so it cannot run before it.");
        expect(panel.__lastPosted('status')).toBeUndefined();
    });
});

describe('a status line names a node the way its card does', () => {
    it('says the display name of the node a hook was added to', async () => {
        graph.readPipelineGraph.mockResolvedValue({
            steps: [{
                name: 'specify',
                phases: [{ name: 'gather', nodes: [{ id: 'resolve-dir', name: 'Resolve the spec folder' }] }],
            }],
        } as never);
        await panel.__receive({ type: 'ready' });
        await panel.__receive({
            type: 'addHook', command: 'specify', anchor: 'resolve-dir', when: 'before',
            hookType: 'skill', value: 'house-check', note: '',
        } as never);
        expect(panel.__lastPosted('status').status.text)
            .toBe('Hook added before Resolve the spec folder');
    });

    it('falls back to the id for a node the board has not drawn', async () => {
        await panel.__receive({
            type: 'addHook', command: 'specify', anchor: 'resolve-dir', when: 'before',
            hookType: 'skill', value: 'house-check', note: '',
        } as never);
        expect(panel.__lastPosted('status').status.text).toBe('Hook added before resolve-dir');
    });
});

describe('moving a hook', () => {
    it('runs a second move only once the first has written', async () => {
        let finish!: (v: null) => void;
        graph.moveHook.mockImplementationOnce(() => new Promise(r => { finish = r; }));
        const move = (index: number) => panel.__receive({
            type: 'moveHook', command: 'specify',
            from: { anchor: 'handoff', when: 'after', index },
            to: { anchor: 'handoff', when: 'after', index: index + 1, boundary: 'node' },
        });
        const first = move(0);
        const second = move(1);
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(graph.moveHook).toHaveBeenCalledTimes(1);
        finish(null);
        await Promise.all([first, second]);
        expect(graph.moveHook).toHaveBeenCalledTimes(2);
    });

    // Two writes left the hook gone when the addition was refused.
    it('is one write with both addresses', async () => {
        await panel.__receive({
            type: 'moveHook', command: 'specify',
            from: { anchor: 'handoff', when: 'before', index: 0 },
            to: { anchor: 'draft-spec', when: 'after', boundary: 'node' },
        });

        expect(graph.removeHook).not.toHaveBeenCalled();
        expect(graph.writeHook).not.toHaveBeenCalled();
        expect(graph.moveHook).toHaveBeenCalledWith(WRITE_SCRIPT, workspace, 'specify',
            { anchor: 'handoff', when: 'before', index: 0 },
            { anchor: 'draft-spec', when: 'after', boundary: 'node' }, undefined);
        expect(panel.__lastPosted('status').status.text)
            .toBe('Hook moved to after draft-spec');
    });

    it('says which way it went along its own list', async () => {
        await panel.__receive({
            type: 'moveHook', command: 'specify',
            from: { anchor: 'handoff', when: 'after', index: 1 },
            to: { anchor: 'handoff', when: 'after', index: 0, boundary: 'node' },
        });
        expect(panel.__lastPosted('status').status.text).toBe('Hook moved up after handoff');
    });

    it('carries a content edit made in the same save', async () => {
        await panel.__receive({
            type: 'moveHook', command: 'specify',
            from: { anchor: 'handoff', when: 'before', index: 0 },
            to: { anchor: 'draft-spec', when: 'after', boundary: 'node' },
            hook: { hookType: 'skill', value: 'create-pr', note: 'open it as a draft' },
        });
        expect(graph.moveHook.mock.calls.at(-1)!.at(-1))
            .toEqual({ type: 'skill', ref: 'create-pr', text: 'open it as a draft' });
    });

    it('says the reason, and claims no move, when the writer refuses it', async () => {
        graph.moveHook.mockResolvedValue('specify has no node or phase called \'gone\'.');
        await panel.__receive({
            type: 'moveHook', command: 'specify',
            from: { anchor: 'handoff', when: 'before', index: 0 },
            to: { anchor: 'gone', when: 'after', boundary: 'node' },
        });
        expect(panel.__lastPosted('notice').text)
            .toBe('specify has no node or phase called \'gone\'.');
        expect(panel.__lastPosted('status')).toBeUndefined();
    });
});

describe('the page the panel serves', () => {
    it('locks scripts to a nonce, and allows nothing else by default', () => {
        expect(panel.webview.html).toContain("default-src 'none'");
        expect(panel.webview.html).toMatch(/script-src 'nonce-[A-Za-z0-9]{32}'/);
    });

    it('gives each panel its own nonce', () => {
        const first = /nonce-([A-Za-z0-9]{32})/.exec(panel.webview.html)![1];
        panel.__fireDispose();
        panel = openPanel();
        const second = /nonce-([A-Za-z0-9]{32})/.exec(panel.webview.html)![1];
        expect(second).not.toBe(first);
    });
});

describe('a project that runs stock Spec Kit', () => {
    /** The same project with the Companion extension taken out of it. */
    function goStock(): Panel {
        panel.__fireDispose();
        fs.rmSync(path.join(workspace, '.specify', 'extensions', 'companion'),
            { recursive: true, force: true });
        fs.mkdirSync(path.join(workspace, '.specify', 'workflows', 'speckit'),
            { recursive: true });
        fs.writeFileSync(
            path.join(workspace, '.specify', 'workflows', 'speckit', 'workflow.yml'),
            [
                'workflow:', '  id: "speckit"', '  name: "Full SDD Cycle"',
                'steps:', '  - id: specify', '    command: speckit.specify', '',
            ].join('\n'),
            'utf8');
        return openPanel();
    }

    beforeEach(() => { panel = goStock(); });

    it('draws the stock workflow instead of the Companion graph', async () => {
        await panel.__receive({ type: 'ready' });
        expect(panel.__lastPosted('graph')).toBeUndefined();
        expect(panel.__lastPosted('stock').view.workflow.name).toBe('Full SDD Cycle');
        expect(graph.readPipelineGraph).not.toHaveBeenCalled();
    });

    it('writes no configuration, whatever the board asks for', async () => {
        const asks = [
            { type: 'reorderNodes', command: 'specify', order: ['draft-spec'] },
            { type: 'setPhases', command: 'specify', phases: [] },
            { type: 'addHook', command: 'specify', anchor: 'draft-spec', when: 'before',
                hookType: 'prompt', value: 'do a thing' },
            { type: 'selectWorkflow', name: 'shipped' },
            { type: 'newWorkflow', from: '', name: 'mine' },
            { type: 'newStep', name: 'review', label: 'Review', after: '', writes: '' },
            { type: 'replaceStep', command: 'specify' },
            { type: 'saveNode', command: 'specify', nodeId: 'draft-spec', body: 'ours' },
            { type: 'repair', repairId: 'reset-all' },
        ];

        for (const ask of asks) {
            await panel.__receive(ask);
            expect(panel.__lastPosted('notice').text).toContain('Spec Kit without Companion');
        }

        for (const write of [
            graph.writeNodeOrder, graph.writePhases, graph.writeHook, graph.writeWorkflow,
            graph.createWorkflow, graph.createStep, graph.applyRepair,
        ]) {
            expect(write).not.toHaveBeenCalled();
        }
        expect(fs.existsSync(path.join(workspace, '.specify', 'companion.yml'))).toBe(false);
        expect(fs.existsSync(path.join(workspace, '.specify', 'companion'))).toBe(false);
    });

    it('refuses to build or preview, and says there is nothing to build', async () => {
        await panel.__receive({ type: 'build' });
        expect(panel.__lastPosted('notice').text).toContain('nothing to build');
        await panel.__receive({ type: 'preview' });
        expect(panel.__lastPosted('notice').text).toContain('nothing to build');
        expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
    });

    it('switches one extension hook off, and changes nothing else', async () => {
        const registry = path.join(workspace, '.specify', 'extensions.yml');
        fs.writeFileSync(registry, [
            'hooks:', '  before_specify:', '  - extension: git',
            '    command: speckit.git.feature', '    enabled: true', '',
        ].join('\n'), 'utf8');

        await panel.__receive({
            type: 'setStockHook', step: 'specify', when: 'before', index: 0, enabled: false,
        });

        expect(fs.readFileSync(registry, 'utf8')).toContain('enabled: false');
        expect(panel.__lastPosted('status').status.text).toContain('specify before hook is off');
        expect(panel.__lastPosted('stock').view.steps[0].hooks[0].enabled).toBe(false);
    });
});

describe('what the stock board can change', () => {
    function stockProject(): Panel {
        panel.__fireDispose();
        fs.rmSync(path.join(workspace, '.specify', 'extensions', 'companion'),
            { recursive: true, force: true });
        const write = (rel: string, body: string) => {
            const file = path.join(workspace, rel);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, body, 'utf8');
        };
        write('.specify/workflows/speckit/workflow.yml', [
            'workflow:', '  id: "speckit"', '  name: "Full SDD Cycle"',
            'steps:', '  - id: specify', '    command: speckit.specify', '',
        ].join('\n'));
        write('.specify/workflows/quick/workflow.yml', [
            'workflow:', '  id: "quick"', '  name: "Quick fix"',
            'steps:', '  - id: implement', '    command: speckit.implement', '',
        ].join('\n'));
        write('.specify/templates/spec-template.md', '# Spec\n');
        return openPanel();
    }

    beforeEach(() => { panel = stockProject(); });

    it('opens a template without reading anything back or writing to it', async () => {
        const template = path.posix.join('.specify', 'templates', 'spec-template.md');
        const before = fs.readFileSync(path.join(workspace, template), 'utf8');

        await panel.__receive({ type: 'openStockFile', path: template });

        expect(vscode.window.showTextDocument).toHaveBeenCalledWith(
            expect.objectContaining({ fsPath: path.join(workspace, template) }));
        expect(fs.readFileSync(path.join(workspace, template), 'utf8')).toBe(before);
        expect(panel.__lastPosted('notice')).toBeUndefined();
    });

    it('refuses to open a path the board never drew', async () => {
        fs.writeFileSync(path.join(workspace, 'secrets.env'), 'TOKEN=1', 'utf8');

        for (const asked of ['secrets.env', path.posix.join('.specify', 'companion.yml'),
            path.posix.join('.specify', 'templates', '..', '..', 'secrets.env')]) {
            await panel.__receive({ type: 'openStockFile', path: asked });
            expect(panel.__lastPosted('notice').text).toContain('not one this board drew');
        }
        expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
    });

    it('draws another installed workflow, and writes nothing to do it', async () => {
        await panel.__receive({ type: 'selectStockWorkflow', id: 'quick' });

        const view = panel.__lastPosted('stock').view;
        expect(view.workflow.id).toBe('quick');
        expect(view.steps.map((step: { id: string }) => step.id)).toEqual(['implement']);
        expect(view.workflows.find((w: { id: string }) => w.id === 'quick').drawn).toBe(true);
        expect(fs.existsSync(path.join(workspace, '.specify', 'companion.yml'))).toBe(false);
    });

    it('refuses a workflow that is not installed', async () => {
        await panel.__receive({ type: 'selectStockWorkflow', id: 'invented' });
        expect(panel.__lastPosted('notice').text).toContain('not installed');
    });

    describe('a hook of your own', () => {
        // On the workflow `quick`, whose one step is implement.
        beforeEach(async () => { await panel.__receive({ type: 'selectStockWorkflow', id: 'quick' }); });
        const registry = () => path.join(workspace, '.specify', 'extensions.yml');
        const NOTE = { command: 'house-note', description: 'Log a house note', optional: false };

        it('creates the registry, writes the hook and draws it as yours', async () => {
            await panel.__receive({ type: 'addStockHook', step: 'implement', when: 'after', hook: NOTE });

            expect(fs.readFileSync(registry(), 'utf8')).toContain('command: house-note');
            const hook = panel.__lastPosted('stock').view.steps[0].hooks[0];
            expect(hook).toMatchObject({ command: 'house-note', own: true, when: 'after' });
            expect(panel.__lastPosted('status').status.detail)
                .toBe('Created .specify/extensions.yml');
        });

        it('changes and then removes it, leaving the file as it was', async () => {
            const start = 'installed:\n- git\nhooks:\n  before_implement:\n  - extension: git\n'
                + '    command: speckit.git.feature\n';
            fs.writeFileSync(registry(), start, 'utf8');
            fs.mkdirSync(path.join(workspace, '.specify', 'extensions', 'git'), { recursive: true });

            await panel.__receive({ type: 'addStockHook', step: 'implement', when: 'before', hook: NOTE });
            await panel.__receive({
                type: 'updateStockHook', step: 'implement', when: 'before', index: 1,
                hook: { ...NOTE, optional: true, prompt: 'Log it?' },
            });
            const hooks = panel.__lastPosted('stock').view.steps[0].hooks;
            expect(hooks.map((h: { own: boolean }) => h.own)).toEqual([false, true]);
            expect(hooks[1]).toMatchObject({ optional: true, prompt: 'Log it?' });

            await panel.__receive({ type: 'removeStockHook', step: 'implement', when: 'before', index: 1 });
            expect(fs.readFileSync(registry(), 'utf8')).toBe(start);
        });

        it('gives a removed hook back on Undo, and leaves a file edited since then alone', async () => {
            await panel.__receive({ type: 'addStockHook', step: 'implement', when: 'after', hook: NOTE });
            const withHook = fs.readFileSync(registry(), 'utf8');
            const remove = { type: 'removeStockHook', step: 'implement', when: 'after', index: 0 };
            await panel.__receive(remove);
            const { token } = panel.__lastPosted('status').status.undo;
            await panel.__receive({ type: 'undo', token });
            expect(fs.readFileSync(registry(), 'utf8')).toBe(withHook);

            await panel.__receive(remove);
            fs.appendFileSync(registry(), '# by hand\n');
            const edited = fs.readFileSync(registry(), 'utf8');
            await panel.__receive({ type: 'undo', token });
            expect(fs.readFileSync(registry(), 'utf8')).toBe(edited);
        });

        it('refuses an extension\'s hook, an unknown step and a broken file, writing nothing', async () => {
            const start = 'installed:\n- git\nhooks:\n  before_implement:\n  - extension: git\n'
                + '    command: speckit.git.feature\n';
            fs.writeFileSync(registry(), start, 'utf8');

            await panel.__receive({ type: 'removeStockHook', step: 'implement', when: 'before', index: 0 });
            expect(panel.__lastPosted('notice').text).toContain('belongs to the git extension');

            await panel.__receive({ type: 'addStockHook', step: 'deploy', when: 'after', hook: NOTE });
            expect(panel.__lastPosted('notice').text).toContain('not a step this project runs');
            expect(fs.readFileSync(registry(), 'utf8')).toBe(start);

            fs.writeFileSync(registry(), 'hooks: [\n', 'utf8');
            await panel.__receive({ type: 'addStockHook', step: 'implement', when: 'after', hook: NOTE });
            expect(panel.__lastPosted('notice').text).toContain('could not be read');
            expect(fs.readFileSync(registry(), 'utf8')).toBe('hooks: [\n');
        });
    });

    it('says which layer each template comes from', async () => {
        fs.mkdirSync(path.join(workspace, '.specify', 'templates', 'overrides'), { recursive: true });
        fs.writeFileSync(path.join(workspace, '.specify', 'templates', 'overrides', 'spec-template.md'),
            '# Ours\n', 'utf8');
        await panel.__receive({ type: 'ready' });

        const [template] = panel.__lastPosted('stock').view.templates;
        expect(template.inForce).toBe('override');
        expect(template.layers[0].path)
            .toBe(path.posix.join('.specify', 'templates', 'overrides', 'spec-template.md'));
    });

    it('hands the constitution to the command that owns it', async () => {
        await panel.__receive({ type: 'runStockCommand', command: 'constitution' });
        expect(vscode.commands.executeCommand).toHaveBeenCalledWith('speckit.constitution', workspace);
    });

    it('names the templates it can open, each with the step that fills it', async () => {
        await panel.__receive({ type: 'ready' });

        const view = panel.__lastPosted('stock').view;
        expect(view.templates).toHaveLength(1);
        expect(view.templates[0].path)
            .toBe(path.posix.join('.specify', 'templates', 'spec-template.md'));
        // Dashed, because the mocked host is the one that registers dashes.
        expect(view.templates[0].command).toBe('speckit-specify');
        expect(view.templates[0].note).not.toContain('speckit');
    });

    /**
     * A board showing two spellings cannot say which one a host answers to, and
     * the dotted one resolves to nothing where dashes are registered.
     */
    it.each([
        ['dash', 'speckit-specify', 'speckit-constitution'],
        ['dot', 'speckit.specify', 'speckit.constitution'],
    ])('spells every command the way a %s host registers it', async (
        format, specify, constitution,
    ) => {
        const configured = vscode.workspace.getConfiguration as jest.Mock;
        const before = configured.getMockImplementation();
        configured.mockReturnValue({
            get: (key: string, fallback: unknown) => (
                key === 'commandFormat' ? format : fallback),
            inspect: () => undefined,
        });
        try {
            await panel.__receive({ type: 'ready' });

            const view = panel.__lastPosted('stock').view;
            expect(view.templates[0].command).toBe(specify);
            expect(view.constitution.command).toBe(constitution);
            expect(JSON.stringify(view.steps)).not.toContain(
                format === 'dash' ? 'speckit.' : 'speckit-');
        } finally {
            configured.mockReset();
            if (before) { configured.mockImplementation(before); }
        }
    });
});

describe('updating a Spec Kit preset', () => {
    const install = (id: string, entry: object) => {
        const dir = path.join(workspace, '.specify', 'presets');
        fs.mkdirSync(path.join(dir, id), { recursive: true });
        fs.writeFileSync(path.join(dir, id, 'preset.yml'), `preset:\n  id: ${id}\n  name: ${id}\n  version: "1.0.0"\n`);
        fs.writeFileSync(path.join(dir, '.registry'), JSON.stringify({ presets: { [id]: entry } }));
    };

    const catalogs = (listed: string) => {
        jest.spyOn(globalThis, 'fetch').mockImplementation(async url => {
            const kind = /main\/(\w+)\//.exec(String(url))![1];
            const row = (id: string, more = {}) => ({ [id]: { id, name: id, version: '9.0.0', ...more } });
            const rows = kind !== 'presets' ? {} : String(url).includes('community') ? row(listed)
                : { ...row('lean', { bundled: true }), ...row('house'), ...row('future', { requires: { speckit_version: '>=99' } }) };
            return { ok: true, url: String(url), text: async () => JSON.stringify({ [kind]: rows }) } as Response;
        });
        fs.mkdirSync(path.join(workspace, '.storage'), { recursive: true });
    };
    const commands = () => (vscode.window.createTerminal as jest.Mock).mock.results
        .flatMap(made => made.value.__commands?.() ?? []);

    afterEach(() => { jest.restoreAllMocks(); });

    it('runs only what this window offers: never a listed-only preset, nor an update that would only remove one', async () => {
        install('mine', { source: 'local' });
        catalogs('listed');
        await panel.__receive({ type: 'readSetup' });
        for (const [verb, id] of [['add', 'listed'], ['update', 'mine'], ['add', 'x; touch y'], ['remove', 'gone']] as Array<[SetupVerb, string]>) {
            await panel.__receive({ type: 'changeSetup', kind: 'preset', verb, id, shown: setupCommand({ kind: 'preset', id, verb }) });
        }
        expect(commands()).toEqual([]);
        expect(panel.__lastPosted('projectSetup').setup.catalogs.preset.listed[0].id).toBe('listed');
    });

    it.each(['lean', 'future'])('offers no update of %s, which Spec Kit would remove and not bring up to date', async id => {
        install(id, { source: { catalog: 'default' } });
        catalogs('listed');
        await panel.__receive({ type: 'readSetup' });
        await panel.__receive({ type: 'changeSetup', kind: 'preset', verb: 'update', id, shown: `specify preset update ${id} --priority 10` });
        expect(commands()).toEqual([]);
    });

    it('updates one it can add again, keeps its priority, and runs only the command the person saw', async () => {
        install('house', { source: { catalog: 'default' }, priority: 3 });
        catalogs('listed');
        await panel.__receive({ type: 'readSetup' });
        const update = { type: 'changeSetup', kind: 'preset', verb: 'update', id: 'house' };
        await panel.__receive({ ...update, shown: 'specify preset update house --priority 10' });
        expect(commands()).toEqual([]);
        await panel.__receive({ ...update, shown: 'specify preset update house --priority 3' });
        await new Promise(resolve => setImmediate(resolve));
        expect(commands()).toEqual(['specify preset update house --priority 3']);
    });
});

describe('hooks on the steps Spec Kit runs', () => {
    const put = (rel: string, body: string) => {
        const file = path.join(workspace, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, body);
    };
    const registry = () => fs.readFileSync(path.join(workspace, '.specify', 'extensions.yml'), 'utf8');
    const hook = { command: 'house-note', description: 'Write a note', optional: false };

    beforeEach(() => put('.specify/workflows/bugfix/workflow.yml',
        'workflow: { id: bugfix }\nsteps:\n  - { id: fix, command: speckit.bug.fix }\n'));

    it('saves one on converge in a Companion project, whatever workflow sorts first', async () => {
        put('.claude/skills/speckit-converge/SKILL.md', '');
        graph.readPipelineGraph.mockResolvedValue({ steps: [], warnings: [] } as unknown as PipelineGraphResult);
        await panel.__receive({ type: 'ready' });
        await panel.__receive({ type: 'addStockHook', step: 'converge', when: 'after', hook });
        expect(registry()).toContain('after_converge:');
    });

    it('saves one on a bug step under its own event', async () => {
        fs.rmSync(path.join(workspace, '.specify', 'extensions', 'companion'), { recursive: true });
        await panel.__receive({ type: 'addStockHook', step: 'bug_fix', when: 'before', hook });
        expect(registry()).toContain('before_bug_fix:');
    });
});

describe('Project setup', () => {
    beforeEach(() => { jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline')); });
    afterEach(() => { jest.restoreAllMocks(); });

    it('opens over the board when its command opened the panel, and lists the project once asked', async () => {
        panel.__fireDispose();
        fs.mkdirSync(path.join(workspace, '.specify', 'workflows', 'speckit'), { recursive: true });
        fs.writeFileSync(path.join(workspace, '.specify', 'workflows', 'speckit', 'workflow.yml'),
            'workflow: { id: speckit }\nsteps: [{ id: plan }]\n');
        PipelineBuilderPanel.show(
            { extensionPath, subscriptions: [], globalStorageUri: { fsPath: path.join(workspace, '.storage') } } as unknown as vscode.ExtensionContext,
            vscode.window.createOutputChannel('test') as vscode.OutputChannel, undefined, 'bundle');
        panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results.at(-1)!.value as Panel;
        await panel.__receive({ type: 'ready' });
        expect(panel.__lastPosted('openSetup').tab).toBe('bundle');
        await panel.__receive({ type: 'readSetup' });
        expect(panel.__lastPosted('projectSetup').setup.installed.workflow[0].id).toBe('speckit');
    });

    it('waits for a page that is still loading, instead of asking nobody', async () => {
        PipelineBuilderPanel.show(
            { extensionPath, subscriptions: [], globalStorageUri: { fsPath: path.join(workspace, '.storage') } } as unknown as vscode.ExtensionContext,
            vscode.window.createOutputChannel('test') as vscode.OutputChannel, undefined, 'bundle');
        expect(panel.__lastPosted('openSetup')).toBeUndefined();
        await panel.__receive({ type: 'ready' });
        expect(panel.__lastPosted('openSetup').tab).toBe('bundle');
    });
});
