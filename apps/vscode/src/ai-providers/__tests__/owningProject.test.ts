import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { tempProjects, TempProjects } from '../../core/__tests__/helpers/projects';
import { ClaudeCodeProvider } from '../claudeCodeProvider';
import { ClaudePanelProvider } from '../claudePanelProvider';
import { CodexCliProvider } from '../codexCliProvider';
import { GeminiCliProvider } from '../geminiCliProvider';
import { WibeyCliProvider } from '../wibeyCliProvider';
import { dispatchRoot, toSlashCommand } from '../aiProvider';

jest.mock('../../core/utils/installUtils', () => ({ ensureCliInstalled: jest.fn().mockResolvedValue(undefined) }));
const prompts: string[] = [];
jest.mock('../../core/utils/tempFileUtils', () => ({
    createTempFile: jest.fn(async (_ctx: unknown, text: string) => {
        prompts.push(text);
        return '/tmp/prompt.md';
    }),
}));

const mock = vscode as unknown as { createMockTerminal: (o?: { name?: string; shellIntegration?: boolean }) => vscode.Terminal };
const createTerminal = vscode.window.createTerminal as jest.Mock;
const defaultCreateTerminal = createTerminal.getMockImplementation();
const output = { appendLine: jest.fn() } as unknown as vscode.OutputChannel;
const context = {} as vscode.ExtensionContext;

let projects: TempProjects;
let api: string;
let web: string;
let webSpec: string;
let live: vscode.Terminal[];
let provider: string;

beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    projects = tempProjects();
    api = projects.make('api', '.specify', 'specs/001-login');
    web = projects.make('web', '.specify', 'specs/001-login');
    webSpec = path.join(web, 'specs/001-login');
    projects.open(api, web);
    prompts.length = 0;
    live = [];
    provider = 'claude';
    (vscode.window as { terminals?: unknown }).terminals = live;
    (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
        get: jest.fn((key: string, fallback: unknown) => (key === 'aiProvider' ? provider : key === 'specDirectories' ? ['specs'] : fallback)),
        inspect: jest.fn(),
    });
    createTerminal.mockClear();
    createTerminal.mockImplementation((creationOptions: vscode.TerminalOptions) => {
        const terminal = Object.assign(mock.createMockTerminal({ name: creationOptions.name, shellIntegration: true }), { creationOptions });
        live.push(terminal);
        return terminal;
    });
});

afterEach(() => {
    jest.useRealTimers();
    createTerminal.mockImplementation(defaultCreateTerminal);
    delete (vscode.window as { terminals?: unknown }).terminals;
    projects.dispose();
});

const cwds = () => createTerminal.mock.calls.map(([options]) => options.cwd);

describe('a provider running a spec from the second open project', () => {
    it.each([
        ['Claude Code', () => new ClaudeCodeProvider(context, output)],
        ['Gemini', () => new GeminiCliProvider(context, output)],
        ['Codex', () => new CodexCliProvider(context, output)],
    ])('%s opens both kinds of terminal there', async (_name, make) => {
        await make().executeInTerminal('/speckit-plan', 'Plan', { specDir: webSpec });
        await make().executeSlashCommand('/speckit.plan', 'Plan', true, { specDir: webSpec });
        expect(cwds()).toEqual([web, web]);
    });

    it('opens in the project a new spec was sent to, before the spec has a folder', async () => {
        await new ClaudeCodeProvider(context, output).executeInTerminal('/speckit-specify', 'New Spec', { projectRoot: web });
        expect(createTerminal.mock.calls[0][0]).toMatchObject({ cwd: web });
        expect(createTerminal.mock.calls[0][0].env?.SPECIFY_FEATURE_DIRECTORY).toBeUndefined();
    });

    it('Codex sends the prompt file of that project', async () => {
        for (const [root, body] of [[api, 'the api prompt'], [web, 'the web prompt']]) {
            fs.mkdirSync(path.join(root, '.agents/skills/speckit-plan'), { recursive: true });
            fs.writeFileSync(path.join(root, '.agents/skills/speckit-plan/SKILL.md'), body);
        }
        await new CodexCliProvider(context, output).executeInTerminal('/speckit-plan', 'Plan', { specDir: webSpec });
        await new CodexCliProvider(context, output).executeInTerminal('/speckit-plan', 'Plan', { projectRoot: web });
        expect(prompts).toEqual([expect.stringContaining('the web prompt'), expect.stringContaining('the web prompt')]);
    });

    it('names the command the way that project spells it', () => {
        provider = 'gemini';
        for (const [root, separator] of [[api, '.'], [web, '-']]) {
            fs.writeFileSync(path.join(root, '.specify/integration.json'), JSON.stringify({ integration_settings: { gemini: { invoke_separator: separator } } }));
        }
        expect(toSlashCommand('speckit.plan', undefined, dispatchRoot(webSpec))).toBe('/speckit-plan');
        expect(toSlashCommand('speckit.plan', undefined, dispatchRoot(path.join(api, 'specs/001-login')))).toBe('/speckit.plan');
    });

    it('Wibey keeps one terminal per spec, and one for commands about no spec', async () => {
        const wibey = new WibeyCliProvider(context, output);
        await wibey.executeInTerminal('/speckit-plan', 'Plan', { specDir: path.join(api, 'specs/001-login') });
        await wibey.executeInTerminal('/speckit-plan', 'Plan', { specDir: webSpec });
        await wibey.executeInTerminal('/speckit-tasks', 'Tasks', { specDir: webSpec });
        await wibey.executeInTerminal('/speckit-constitution');
        expect(cwds()).toEqual([api, web, api]);
    });

    it('Wibey never reuses a restored terminal, whose shell may still hold another spec', async () => {
        live.push(mock.createMockTerminal({ name: 'SpecKit - Wibey', shellIntegration: true }));
        const wibey = new WibeyCliProvider(context, output);
        projects.open(api);
        await wibey.executeInTerminal('/speckit-constitution');
        expect(cwds()).toEqual([api]);
    });

    it('Wibey does not reuse a terminal of a project that left, even with one project open', async () => {
        const wibey = new WibeyCliProvider(context, output);
        await wibey.executeInTerminal('/speckit-plan', 'Plan', { specDir: webSpec });
        projects.open(api);
        await wibey.executeInTerminal('/speckit-constitution');
        expect(cwds()).toEqual([web, api]);
    });

    it.each([ClaudeCodeProvider, CodexCliProvider, GeminiCliProvider, WibeyCliProvider])('%p starts nothing for a new spec whose project left the window', async Provider => {
        projects.open(api);
        await expect(new Provider(context, output).executeInTerminal('/speckit-specify', 'New Spec', { projectRoot: web }))
            .rejects.toThrow('web is no longer open in this window.');
        expect(cwds()).toEqual([]);
    });

    it('Gemini pins the spec', async () => {
        await new GeminiCliProvider(context, output).executeInTerminal('/speckit-plan', 'Plan', { specDir: webSpec });
        expect(createTerminal.mock.calls[0][0].env).toEqual({ SPECIFY_FEATURE_DIRECTORY: 'specs/001-login' });
    });
});

describe('an editor panel, which cannot change folder', () => {
    const opened = () => decodeURIComponent((vscode.env.openExternal as jest.Mock).mock.calls[0][0].toString());

    beforeEach(() => {
        provider = 'claude-vscode';
        (vscode.extensions.getExtension as jest.Mock).mockReturnValue({});
        (vscode.env as { openExternal?: unknown }).openExternal = jest.fn().mockResolvedValue(true);
    });

    it('is given the whole brief of a new spec, whichever command it goes to', async () => {
        (vscode.workspace.fs.readFile as jest.Mock).mockResolvedValueOnce(Buffer.from(`A checkout form\n\nCreate this spec in the project at ${web}.\n\n## Post-Specification\nbookkeeping`));
        await new ClaudePanelProvider(context, output).executeInTerminal('/speckit.companion.auto /Users/x/Library/Application Support/Code/spec-editor/t1/spec.md');
        expect(opened()).toContain(`/speckit.companion.auto A checkout form\n\nCreate this spec in the project at ${web}.`);
        expect(opened()).not.toContain('bookkeeping');
    });

    it('is given the full path of a spec from another project', async () => {
        await new ClaudePanelProvider(context, output).executeInTerminal(`/speckit-plan ${webSpec}`);
        expect(opened()).toContain(`/speckit-plan ${webSpec}`);
        expect(dispatchRoot(webSpec)).toBe(api);
    });

    it('is still given the short name of a spec in the window\'s project', async () => {
        await new ClaudePanelProvider(context, output).executeInTerminal(`/speckit-plan ${path.join(api, 'specs/001-login')}`);
        expect(opened()).toMatch(/\/speckit-plan 001-login$/);
    });
});

describe("Wibey's session, which stays open between commands", () => {
    it('is reused for the same spec and never for another one', async () => {
        const wibey = new WibeyCliProvider(context, output);
        const send = async (specDir?: string) => {
            const sent = wibey.executeInTerminal('/speckit-plan', 'Plan', specDir ? { specDir } : { projectRoot: web });
            await jest.advanceTimersByTimeAsync(10_000);
            return sent;
        };
        const login = await send(webSpec);
        const search = await send(path.join(web, 'specs/002-search'));
        expect(search).not.toBe(login);
        expect(await send()).not.toBe(login);
        expect(await send(webSpec)).toBe(login);
        expect(createTerminal.mock.calls.map(([options]) => options.env?.SPECIFY_FEATURE_DIRECTORY))
            .toEqual(['specs/001-login', 'specs/002-search', undefined]);
    });
});
