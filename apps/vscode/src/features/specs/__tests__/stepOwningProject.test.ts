import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { QwenCliProvider } from '../../../ai-providers/qwenCliProvider';
import { IAIProvider } from '../../../ai-providers/aiProvider';
import { tempProjects, TempProjects } from '../../../core/__tests__/helpers/projects';
import { executeCommit, executePR } from '../../workflows/checkpointHandler';
import { registerSpecKitCommands } from '../specCommands';

let provider: IAIProvider;
jest.mock('../../../extension', () => ({ getAIProvider: () => provider }));
jest.mock('../../../core/utils/installUtils', () => ({ ensureCliInstalled: jest.fn().mockResolvedValue(undefined) }));
const sentPrompts: string[] = [];
jest.mock('../../../core/utils/tempFileUtils', () => ({
    createTempFile: jest.fn(async (_ctx: unknown, text: string) => {
        sentPrompts.push(text);
        return '/tmp/prompt.md';
    }),
}));

const mock = vscode as unknown as { createMockTerminal: (o?: { shellIntegration?: boolean }) => vscode.Terminal };
const createTerminal = vscode.window.createTerminal as jest.Mock;
const defaultCreateTerminal = createTerminal.getMockImplementation();
const output = { appendLine: jest.fn() } as unknown as vscode.OutputChannel;

let projects: TempProjects;
let api: string;
let web: string;
let handlers: Map<string, (...args: unknown[]) => Promise<void>>;

beforeEach(() => {
    projects = tempProjects();
    api = projects.make('api', '.specify/extensions/companion', 'specs/001-login');
    web = projects.make('web', '.specify/extensions/companion', 'specs/001-login');
    projects.open(api, web);
    sentPrompts.length = 0;
    createTerminal.mockClear();
    createTerminal.mockImplementation(() => mock.createMockTerminal({ shellIntegration: true }));
    provider = new QwenCliProvider({} as vscode.ExtensionContext, output);
    handlers = new Map();
    (vscode.commands.registerCommand as jest.Mock).mockImplementation((name, handler) => {
        handlers.set(name, handler);
        return { dispose: jest.fn() };
    });
    registerSpecKitCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, { refresh: jest.fn(), setActiveSpec: jest.fn() } as never, output);
});

afterEach(() => {
    createTerminal.mockImplementation(defaultCreateTerminal);
    projects.dispose();
});

const opened = () => createTerminal.mock.calls[createTerminal.mock.calls.length - 1][0];

describe('a step on a spec from the second open project', () => {
    it.each(['speckit.plan', 'speckit.analyze', 'speckit.converge'])('%s opens its terminal there and pins the spec', async command => {
        await handlers.get(command)!(path.join(web, 'specs/001-login'));
        expect(opened()).toMatchObject({ cwd: web, env: { SPECIFY_FEATURE_DIRECTORY: 'specs/001-login' } });
    });

    it('Resume opens its terminal there', async () => {
        await handlers.get('speckit.specs.resume')!({ label: '001-login', specPath: '../web/specs/001-login' });
        expect(opened()).toMatchObject({ cwd: web, env: { SPECIFY_FEATURE_DIRECTORY: 'specs/001-login' } });
        expect(sentPrompts[0]).toMatch(/resume specs\/001-login$/);
    });

    it.each([['api', '.'], ['web', '-']])('spells the command as %s does, with "%s"', async (name, separator) => {
        for (const [root, invoke_separator] of [[api, '.'], [web, '-']]) {
            fs.writeFileSync(path.join(root, '.specify/integration.json'), JSON.stringify({ integration_settings: { claude: { invoke_separator } } }));
        }
        await handlers.get('speckit.converge')!(path.join(name === 'api' ? api : web, 'specs/001-login'));
        expect(sentPrompts[0]).toContain(`/speckit${separator}converge `);
    });

    it('a step on the first project still runs in the first project', async () => {
        await handlers.get('speckit.plan')!(path.join(api, 'specs/001-login'));
        expect(opened().cwd).toBe(api);
    });
});

describe('a command on a spec that sits inside a change', () => {
    it.each([
        ['analyze', 'openspec/changes/nav', 'proposal.md', 'openspec\\/changes\\/nav'],
        ['converge', 'openspec/changes/nav', 'proposal.md', 'openspec\\/changes\\/nav'],
        ['analyze', 'apps/web', 'README.md', 'apps\\/web\\/specs\\/sidebar'],
    ])('%s in %s, which holds %s, works on %s and is recorded on the spec', async (step, holder, file, target) => {
        const change = path.join(web, holder);
        const spec = path.join(change, 'specs/sidebar');
        fs.rmSync(path.join(web, '.specify/extensions'), { recursive: true });
        fs.mkdirSync(spec, { recursive: true });
        fs.writeFileSync(path.join(change, file), '# Nav');
        const getConfiguration = vscode.workspace.getConfiguration as jest.Mock;
        const before = getConfiguration.getMockImplementation();
        getConfiguration.mockReturnValue({ get: (key: string, fallback: unknown) => (key === 'specDirectories' ? ['openspec/changes/*/specs/*', 'apps/*/specs/*'] : fallback), inspect: jest.fn() });
        try {
            await handlers.get(`speckit.${step}`)!(spec);
        } finally {
            getConfiguration.mockImplementation(before);
        }
        expect(sentPrompts[0].replace(/\\/g, '/')).toMatch(new RegExp(`${target}(\\s|\\.|$)`));
        expect(fs.existsSync(path.join(spec, '.spec-context.json'))).toBe(true);
        expect(fs.existsSync(path.join(change, '.spec-context.json'))).toBe(false);
    });
});

describe('the checkpoints after Implement', () => {
    const context = { featureName: '001-login', branchName: 'main' };

    it('commit in the repository that holds the spec', async () => {
        await executeCommit({ id: 'commit', trigger: 'after-implement' }, path.join(web, 'specs/001-login'), context);
        expect(opened().cwd).toBe(web);
    });

    it('open the pull request from the repository that holds the spec', async () => {
        await executePR({ id: 'pr', trigger: 'after-commit' }, path.join(web, 'specs/001-login'), context);
        expect(opened().cwd).toBe(web);
    });
});
