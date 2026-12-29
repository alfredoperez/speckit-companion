import { itPosix } from '../../../core/__tests__/helpers/posix';
import * as vscode from 'vscode';
import * as fs from 'fs';
import { SteeringExplorerProvider } from '../steeringExplorerProvider';

jest.mock('fs');
const mockFs = fs as jest.Mocked<typeof fs>;

jest.mock('../../settings/companionPresetReconciler', () => ({
    isCompanionInstalled: jest.fn().mockReturnValue(false),
}));

jest.mock('../companionSteering', () => ({
    readCompanionConfigGroups: jest.fn().mockReturnValue([]),
    readCompanionCommands: jest.fn().mockReturnValue([]),
    isWithinRoot: jest.fn().mockReturnValue(true),
    companionCommandFilePath: jest.fn().mockReturnValue(undefined),
    COMPANION_STEERING_PATHS: {
        config: '.specify/companion.yml',
        manifest: '.specify/extensions/companion/extension.yml',
    },
}));

jest.mock('../../../ai-providers/aiProvider', () => ({
    getConfiguredProviderType: jest.fn().mockReturnValue('gemini'),
    getProviderDisplayName: jest.fn().mockReturnValue('Gemini'),
    getProviderPaths: jest.fn().mockReturnValue({
        steeringFile: 'GEMINI.md',
        globalSteeringFile: '.gemini/GEMINI.md',
        steeringDir: '.gemini/steering',
        steeringPattern: '*.md',
        agentsDir: '.gemini/agents',
        skillsDir: '.gemini/skills',
        mcpConfigPath: '.gemini/settings.json',
    }),
}));

import { getProviderPaths } from '../../../ai-providers/aiProvider';
import { isCompanionInstalled } from '../../settings/companionPresetReconciler';

const WORKSPACE = '/workspace';

function createProvider(): SteeringExplorerProvider {
    const context = {
        subscriptions: [],
        extensionUri: vscode.Uri.file('/ext'),
    } as unknown as vscode.ExtensionContext;
    const provider = new SteeringExplorerProvider(context);
    provider.setSteeringManager({ getSteeringDocuments: jest.fn().mockResolvedValue([]) } as any);
    return provider;
}

describe('SteeringExplorerProvider', () => {
    let provider: SteeringExplorerProvider;

    beforeEach(() => {
        jest.clearAllMocks();
        (vscode.workspace as any).workspaceFolders = [{ uri: { fsPath: WORKSPACE } }];
        (vscode.workspace.fs.readDirectory as jest.Mock) = jest.fn().mockResolvedValue([]);
        (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
            get: jest.fn().mockReturnValue([]),
        });
        (mockFs.existsSync as jest.Mock).mockReturnValue(false);
        (isCompanionInstalled as jest.Mock).mockReturnValue(false);
        provider = createProvider();
    });

    describe('root order', () => {
        it('omits the Companion node when not installed, leading with the provider', async () => {
            const roots = await provider.getChildren();
            expect(roots.map(r => r.label)).toEqual(['Gemini']);
        });

        it('leads with Companion when installed, then the provider', async () => {
            (isCompanionInstalled as jest.Mock).mockReturnValue(true);
            provider = createProvider();
            const roots = await provider.getChildren();
            expect(roots.map(r => r.label)).toEqual(['Companion', 'Gemini']);
        });

        itPosix('shows the files of the project you pick, project.md included', async () => {
            (vscode.workspace as any).workspaceFolders = ['/api', '/web'].map(root => ({ uri: { fsPath: root }, name: root.slice(1) }));
            (mockFs.statSync as jest.Mock).mockReturnValue({});
            (mockFs.existsSync as jest.Mock).mockImplementation((p: any) => p === '/web/.specify/memory/project.md');
            expect((await provider.getChildren()).map(r => r.label)).toEqual(['Project: api', 'Gemini']);

            (vscode.window.showQuickPick as jest.Mock).mockImplementationOnce(async (items: Array<{ root: string }>) => items[1]);
            await provider.pickProject();
            const roots = await provider.getChildren();
            expect(roots.map(r => r.label)).toEqual(['Project: web', 'Gemini', 'SpecKit Project Files']);
            const files = await provider.getChildren(roots[2]);
            expect(files.map(r => r.resourcePath)).toEqual(['/web/.specify/memory/project.md']);

            (vscode.workspace as any).workspaceFolders = [{ uri: { fsPath: '/api' }, name: 'api' }];
            expect(provider.project()).toBe('/api');
        });

        it('names the spec-kit section SpecKit Project Files when it has content', async () => {
            (mockFs.existsSync as jest.Mock).mockImplementation((p: any) =>
                String(p).endsWith('constitution.md')
            );

            const roots = await provider.getChildren();

            expect(roots.map(r => r.label)).toEqual(['Gemini', 'SpecKit Project Files']);
        });

        it('renders no create-rule rows at the root', async () => {
            const roots = await provider.getChildren();
            for (const row of roots) {
                expect(row.label).not.toContain('Create');
            }
        });
    });

    describe('companion node', () => {
        it('is retired (absent) when the extension is not installed', async () => {
            const roots = await provider.getChildren();
            expect(roots.some(r => r.label === 'Companion')).toBe(false);
        });

        it('makes Configuration open the config file directly while keeping its children', async () => {
            (isCompanionInstalled as jest.Mock).mockReturnValue(true);
            provider = createProvider();

            const roots = await provider.getChildren();
            const children = await provider.getChildren(roots[0]);
            const config = children.find(c => c.label === 'Configuration')!;

            expect(config.command?.command).toBe('vscode.open');
            expect(config.collapsibleState).toBe(vscode.TreeItemCollapsibleState.Collapsed);
        });
    });

    describe('missing rule actions', () => {
        it('nests the project create action under Project, naming the provider filename', async () => {
            const roots = await provider.getChildren();
            const providerNode = roots.find(r => r.label === 'Gemini')!;
            const scopes = await provider.getChildren(providerNode);
            const project = scopes.find(s => s.label === 'Project')!;

            const children = await provider.getChildren(project);
            const create = children.find(c => c.label === 'Create Project Rule')!;

            expect(create).toBeDefined();
            expect(create.command?.title).toBe('Create project-level GEMINI.md');
            expect(create.tooltip).toBe('Create project-level GEMINI.md');
        });

        it('nests the user create action under User, naming the provider filename', async () => {
            const roots = await provider.getChildren();
            const providerNode = roots.find(r => r.label === 'Gemini')!;
            const scopes = await provider.getChildren(providerNode);
            const user = scopes.find(s => s.label === 'User')!;

            const children = await provider.getChildren(user);
            const create = children.find(c => c.label === 'Create User Rule')!;

            expect(create).toBeDefined();
            expect(create.command?.title).toBe('Create user-level GEMINI.md');
        });

        it('uses the scope word User, never Global', async () => {
            const roots = await provider.getChildren();
            const providerNode = roots.find(r => r.label === 'Gemini')!;
            const scopes = await provider.getChildren(providerNode);

            expect(scopes.map(s => s.label)).toEqual(['Project', 'User']);
        });

        it('shows the rule file itself, not a create action, once the file exists', async () => {
            (mockFs.existsSync as jest.Mock).mockReturnValue(true);

            const roots = await provider.getChildren();
            const providerNode = roots.find(r => r.label === 'Gemini')!;
            const scopes = await provider.getChildren(providerNode);
            const children = await provider.getChildren(scopes[0]);

            expect(children.some(c => c.label === 'GEMINI.md')).toBe(true);
            expect(children.some(c => c.label === 'Create Project Rule')).toBe(false);
        });
    });

    describe('settings row', () => {
        const settingsPaths = async (paths: object): Promise<string[]> => {
            (mockFs.existsSync as jest.Mock).mockReturnValue(true);
            const usual = getProviderPaths();
            (getProviderPaths as jest.Mock).mockReturnValue({ ...usual, ...paths });
            try {
                const providerNode = (await provider.getChildren()).find(r => r.label === 'Gemini')!;
                const rows = await Promise.all((await provider.getChildren(providerNode)).map(scope => provider.getChildren(scope)));
                return rows.flat().filter(row => row.label === 'Settings').map(row => row.resourcePath);
            } finally {
                (getProviderPaths as jest.Mock).mockReturnValue(usual);
            }
        };

        itPosix('reads the user file from its own path when the provider has one', async () => {
            const home = require('os').homedir();
            expect(await settingsPaths({ mcpConfigPath: '.agents/mcp_config.json', userMcpConfigPath: '.gemini/config/mcp_config.json' }))
                .toEqual([`${WORKSPACE}/.agents/mcp_config.json`, `${home}/.gemini/config/mcp_config.json`]);
        });

        it('is absent for a provider with no config file', async () => {
            expect(await settingsPaths({ mcpConfigPath: '' })).toEqual([]);
        });
    });

    describe('project watchers', () => {
        const watchers = () => (vscode.workspace.createFileSystemWatcher as jest.Mock).mock;
        const basesFrom = (start: number): string[] =>
            watchers().calls.slice(start).map(([pattern]) => (pattern as vscode.RelativePattern).base as unknown as string);

        it('watches the project folder from the start', () => {
            expect(watchers().calls.length).toBeGreaterThan(0);
            expect(new Set(basesFrom(0))).toEqual(new Set([WORKSPACE]));
        });

        it('drops the old watchers and watches the new project folder on a rebuild', () => {
            const before = watchers().results.map(r => r.value);
            (vscode.workspace as any).workspaceFolders = [{ uri: { fsPath: '/other' } }];

            provider.rebuildProjectWatchers();

            for (const watcher of before) {
                expect(watcher.dispose).toHaveBeenCalledTimes(1);
            }
            const rebuilt = basesFrom(before.length);
            expect(rebuilt).toHaveLength(before.length);
            expect(new Set(rebuilt)).toEqual(new Set(['/other']));
        });

        it('disposes the project watchers with the provider', () => {
            const created = watchers().results.map(r => r.value);

            provider.dispose();

            for (const watcher of created) {
                expect(watcher.dispose).toHaveBeenCalledTimes(1);
            }
        });
    });

    describe('refresh', () => {
        it('fires once with no artificial loading state', () => {
            const listener = jest.fn();
            provider.onDidChangeTreeData(listener);

            provider.refresh();

            expect(listener).toHaveBeenCalledTimes(1);
        });
    });
});
