import { itPosix } from '../../../src/core/__tests__/helpers/posix';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { setupFileWatchers, setupSpecViewerWatcher, setupWorktreeWatchers } from '../../../src/features/fileWatchers';
import { getFileWatcherPatterns } from '../../../src/core/specDirectoryResolver';
import { watchProjectRoot } from '../../../src/core/projectRoot';
import { listOtherWorktrees } from '../../../src/core/worktrees';
import { tempProjects } from '../../../src/core/__tests__/helpers/projects';

jest.mock('../../../src/core/worktrees', () => ({
    ...jest.requireActual('../../../src/core/worktrees'),
    listOtherWorktrees: jest.fn().mockResolvedValue([]),
}));

const flushPromises = () => new Promise(resolve => setImmediate(resolve));

/**
 * Guards the watcher-scoping miss that produced #277 Child 3 / #270 / #278: a
 * `.spec-context.json` write under the default `specs/` layout must be observed
 * and must dispatch the open viewer's refresh. The original defect was that this
 * path had no coverage.
 */
describe('setupSpecContextWatchers (via setupFileWatchers)', () => {
    let specExplorer: any;
    let steeringExplorer: any;
    let specViewer: any;
    let outputChannel: any;
    let context: any;

    beforeEach(() => {
        jest.clearAllMocks();
        (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
            get: jest.fn().mockReturnValue(['specs', '.specify/specs']),
        });
        (vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(
            Buffer.from(JSON.stringify({ currentStep: 'plan', status: 'planning', history: [] })),
        );
        specExplorer = { refresh: jest.fn() };
        steeringExplorer = { refresh: jest.fn() };
        specViewer = { refreshContextIfDisplaying: jest.fn().mockResolvedValue(undefined) };
        outputChannel = { appendLine: jest.fn() };
        context = { subscriptions: [] };
    });

    function specContextWatchers(): any[] {
        const results = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results;
        return results
            .map(r => r.value)
            .filter(w => typeof w.pattern === 'string' && w.pattern.endsWith('.spec-context.json'));
    }

    function globalClaudeWatchers(): any[] {
        const results = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results;
        return results
            .map(r => r.value)
            .filter(w => w.pattern instanceof vscode.RelativePattern);
    }

    it('scopes global Claude watchers non-recursively to the .claude directory', () => {
        setupFileWatchers(context, specExplorer, steeringExplorer, specViewer, outputChannel);

        const patterns = globalClaudeWatchers().map(w => w.pattern);

        expect(patterns).toHaveLength(2);
        expect(patterns.map(relativePattern => relativePattern.base)).toEqual([
            path.join(os.homedir(), '.claude'),
            path.join(os.homedir(), '.claude'),
        ]);
        expect(patterns.map(relativePattern => relativePattern.pattern).sort()).toEqual([
            'CLAUDE.md',
            'settings.json',
        ]);
        expect(patterns.every(relativePattern => !/[\\/]/.test(relativePattern.pattern))).toBe(true);
    });

    it('registers one spec-context watcher per configured spec-directory pattern', () => {
        setupFileWatchers(context, specExplorer, steeringExplorer, specViewer, outputChannel);

        const patterns = getFileWatcherPatterns().specContext;
        const watchers = specContextWatchers();

        expect(patterns.length).toBeGreaterThan(0);
        expect(watchers).toHaveLength(patterns.length);
        expect(watchers.map(w => w.pattern).sort()).toEqual([...patterns].sort());
    });

    it('an onDidChange on a .spec-context.json dispatches the viewer refresh', async () => {
        setupFileWatchers(context, specExplorer, steeringExplorer, specViewer, outputChannel);
        const uri = vscode.Uri.file('/repo/specs/161-change/.spec-context.json');

        await specContextWatchers()[0].fireChange(uri);

        expect(specViewer.refreshContextIfDisplaying).toHaveBeenCalledWith(uri.fsPath);
    });

    it('an onDidCreate refreshes the sidebar and the viewer', async () => {
        setupFileWatchers(context, specExplorer, steeringExplorer, specViewer, outputChannel);
        const uri = vscode.Uri.file('/repo/specs/161-create/.spec-context.json');

        await specContextWatchers()[0].fireCreate(uri);
        await flushPromises();

        expect(specExplorer.refresh).toHaveBeenCalled();
        expect(specViewer.refreshContextIfDisplaying).toHaveBeenCalledWith(uri.fsPath);
    });
});

describe('setupSpecViewerWatcher', () => {
    let specViewer: any;
    let outputChannel: any;
    let context: any;

    beforeEach(() => {
        jest.clearAllMocks();
        (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
            get: jest.fn().mockReturnValue(['specs']),
        });
        specViewer = {
            refreshIfDisplaying: jest.fn(),
            handleFileDeleted: jest.fn(),
            handleSpecDirectoryGone: jest.fn(),
        };
        outputChannel = { appendLine: jest.fn() };
        context = { subscriptions: [] };
    });

    function folderWatchers(): any[] {
        const results = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results;
        return results.map(r => r.value).filter(w => typeof w.pattern === 'string' && w.pattern.endsWith('/**/*'));
    }

    it('a deleted path under a spec directory reaches the viewer, which decides if it was a panel', async () => {
        setupSpecViewerWatcher(context, specViewer, outputChannel);
        const uri = vscode.Uri.file('/repo/specs/_02_demo-tasked');

        await folderWatchers()[0].fireDelete(uri);

        expect(specViewer.handleSpecDirectoryGone).toHaveBeenCalledWith(uri.fsPath);
        expect(specViewer.handleFileDeleted).not.toHaveBeenCalled();
    });
});

describe('setupWorktreeWatchers', () => {
    let specExplorer: any;
    let specViewer: any;
    let context: any;
    const git = jest.fn();

    beforeEach(() => {
        jest.clearAllMocks();
        (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
            get: jest.fn().mockReturnValue(['specs']),
        });
        (vscode.workspace as any).workspaceFolders = [{ uri: vscode.Uri.file('/repo'), name: 'repo', index: 0 }];
        (listOtherWorktrees as jest.Mock).mockReset().mockResolvedValue([{ path: '/wt/feat', tag: 'feat' }]);
        git.mockReset().mockResolvedValue('.git\n');
        specExplorer = { refresh: jest.fn() };
        specViewer = { refreshIfDisplaying: jest.fn(), handleFileDeleted: jest.fn() };
        context = { subscriptions: [] };
    });

    afterEach(() => {
        context.subscriptions.forEach((d: vscode.Disposable) => d.dispose());
        (vscode.workspace as any).workspaceFolders = undefined;
    });

    function watchersUnder(base: string): any[] {
        return (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results
            .map(r => r.value)
            .filter(w => w.pattern instanceof vscode.RelativePattern && w.pattern.base === base);
    }

    itPosix('watches git\'s worktree list and each worktree\'s spec records', async () => {
        await setupWorktreeWatchers(context, specExplorer, specViewer, { appendLine: jest.fn() } as any, git);

        expect(watchersUnder('/repo/.git').map(w => w.pattern.pattern)).toEqual(['worktrees/*/HEAD']);
        expect(watchersUnder('/wt/feat').map(w => w.pattern.pattern)).toContain('**/specs/**/.spec-context.json');
    });

    it('a record change in a worktree refreshes the sidebar and the open viewer', async () => {
        await setupWorktreeWatchers(context, specExplorer, specViewer, { appendLine: jest.fn() } as any, git);
        specExplorer.refresh.mockClear();
        const record = vscode.Uri.file('/wt/feat/specs/700-x/.spec-context.json');

        await watchersUnder('/wt/feat')[0].fireChange(record);
        await new Promise(resolve => setTimeout(resolve, 350));

        expect(specViewer.refreshIfDisplaying).toHaveBeenCalledWith(record.fsPath);
        expect(specExplorer.refresh).toHaveBeenCalled();
    });

    itPosix('a removed worktree drops its watchers', async () => {
        await setupWorktreeWatchers(context, specExplorer, specViewer, { appendLine: jest.fn() } as any, git);
        const [specWatcher] = watchersUnder('/wt/feat');
        (listOtherWorktrees as jest.Mock).mockResolvedValue([]);

        await watchersUnder('/repo/.git')[0].fireDelete(vscode.Uri.file('/repo/.git/worktrees/feat/HEAD'));
        await new Promise(resolve => setTimeout(resolve, 1100));
        await flushPromises();

        expect(specWatcher.dispose).toHaveBeenCalled();
    });

    itPosix('watches the worktrees of every open project, and stops when one closes', async () => {
        const projects = tempProjects();
        const [api, web] = ['api', 'web'].map(name => projects.make(name, '.specify'));
        const output = { appendLine: jest.fn() } as any;
        const folders = (vscode as any).__fireWorkspaceFoldersChange as () => void;
        projects.open(api);
        const watch = watchProjectRoot(output);
        await setupWorktreeWatchers(context, specExplorer, specViewer, output, git);
        expect(watchersUnder(`${web}/.git`)).toHaveLength(0);

        projects.open(api, web);
        folders();
        await flushPromises();
        expect(watchersUnder(`${web}/.git`)).toHaveLength(1);

        projects.open(api);
        folders();
        await flushPromises();
        expect(watchersUnder(`${web}/.git`)[0].dispose).toHaveBeenCalled();
        expect(watchersUnder(`${api}/.git`).at(-1).dispose).not.toHaveBeenCalled();

        watch.dispose();
        projects.dispose();
    });

    it('watches nothing outside a git repository', async () => {
        git.mockRejectedValue(new Error('not a git repository'));

        await setupWorktreeWatchers(context, specExplorer, specViewer, { appendLine: jest.fn() } as any, git);

        expect(watchersUnder('/repo/.git')).toHaveLength(0);
        expect(listOtherWorktrees).not.toHaveBeenCalled();
    });
});
