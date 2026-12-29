/** @jest-environment jsdom */
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { tempProjects, TempProjects } from '../../../../src/core/__tests__/helpers/projects';
import { watchProjectRoot } from '../../../../src/core/projectRoot';
import { SpecEditorProvider } from '../../../../src/features/spec-editor/specEditorProvider';
import type { ExtensionToSpecEditorMessage, SpecEditorToExtensionMessage } from '../types';

const mockRun = jest.fn();
jest.mock('../../../../src/ai-providers', () => ({
    AIProviderFactory: { getProvider: () => ({ executeInTerminal: mockRun }) },
    getConfiguredProviderType: () => mockAssistant,
}));
let mockAssistant = 'claude';

const { __fireWorkspaceFoldersChange } = vscode as unknown as { __fireWorkspaceFoldersChange: () => void };
type Panel = {
    visible: boolean;
    webview: { html: string; postMessage: jest.Mock };
    __receive(message: SpecEditorToExtensionMessage): Promise<void>;
};

const output = { appendLine: jest.fn() } as unknown as vscode.OutputChannel;
let projects: TempProjects;
let api: string;
let web: string;
let editor: SpecEditorProvider;
let saved: string[];
let attached: string[];
let watch: vscode.Disposable;
let context: vscode.ExtensionContext;
let state: unknown;

beforeAll(async () => {
    await import('../index');
});

beforeEach(() => {
    projects = tempProjects();
    api = projects.make('api', '.specify');
    web = projects.make('web', '.specify/extensions/companion');
    mockAssistant = 'claude';
    mockRun.mockReset();
    (vscode.window.showInformationMessage as jest.Mock).mockReset();
    (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
        get: (key: string, fallback?: unknown) => (key === 'aiProvider' ? mockAssistant : fallback),
        inspect: () => undefined,
    });
    context = {
        subscriptions: [],
        extensionPath: '/ext',
        extensionUri: vscode.Uri.file('/ext'),
        globalStorageUri: vscode.Uri.file('/storage'),
        globalState: { get: (_key: string, fallback?: unknown) => fallback, update: jest.fn() },
        workspaceState: { get: () => undefined },
    } as unknown as vscode.ExtensionContext;
    saved = [];
    state = undefined;
    attached = [];
    const files = {
        createTempFileSet: async (_session: string, content: string, images: { originalName: string }[]) => {
            saved.push(content);
            attached = images.map(image => image.originalName);
            return { id: 't1', markdownFilePath: '/tmp/spec.md', imageFilePaths: {} };
        },
        saveImage: async (_session: string, originalName: string, thumbnailDataUri: string) => ({ id: 'i1', originalName, thumbnailDataUri }),
        appendToMarkdownFile: async () => undefined,
        markSubmitted: async () => undefined,
        cleanupSession: async () => undefined,
    };
    editor = new SpecEditorProvider(context, output, files as never, {} as never);
});

afterEach(() => {
    watch?.dispose();
    context.subscriptions.forEach(d => d.dispose());
    projects.dispose();
});

/** Opens New Spec and joins its real page to its real script. */
async function openForm(roots: string[], row?: string): Promise<Panel> {
    projects.open(...roots);
    watch = watchProjectRoot(output);
    await editor.show(undefined, row);
    const panel: Panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results.slice(-1)[0].value;
    loadPage(panel);
    return panel;
}

/** What VS Code does on opening the panel, and again each time a hidden one is shown. */
function loadPage(panel: Panel): void {
    document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(panel.webview.html)![1];
    (globalThis as { vscode?: unknown }).vscode = {
        postMessage: (message: SpecEditorToExtensionMessage) => panel.__receive(message),
        getState: () => state,
        setState: (next: unknown) => { state = next; },
    };
    panel.webview.postMessage.mockImplementation((data: ExtensionToSpecEditorMessage) => window.dispatchEvent(new MessageEvent('message', { data })));
    document.dispatchEvent(new Event('DOMContentLoaded'));
}

const field = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const shown = (id: string) => field(id).style.display !== 'none';
const options = (id: string) => Array.from(field<HTMLSelectElement>(id).options).map(o => o.textContent);

function choose(id: string, value: string): void {
    field<HTMLSelectElement>(id).value = value;
    field(id).dispatchEvent(new Event('change'));
}

async function create(button = 'submitBtn'): Promise<void> {
    field(button).click();
    for (let i = 0; i < 20; i++) await Promise.resolve();
}

function type(text: string): void {
    field<HTMLTextAreaElement>('specContent').value = text;
    field('specContent').dispatchEvent(new Event('input'));
}

it('starts on the window\'s project, and on the row\'s project when opened from one', async () => {
    await openForm([api, web]);
    expect(shown('projectSelector')).toBe(true);
    expect(options('projectChoices')).toEqual(['api', 'web']);
    expect(field<HTMLSelectElement>('projectChoices').value).toBe(api);

    await editor.show(undefined, web);
    expect(field<HTMLSelectElement>('projectChoices').value).toBe(web);
});

it('reloads Workflow and the install offer for the chosen project, and keeps the typed text', async () => {
    await openForm([api, web]);
    type('A checkout form');
    expect(options('workflowChoices')).toEqual(['Spec Kit', 'SpecKit Companion — install to enable']);
    expect(field('install-banner')).not.toBeNull();

    choose('projectChoices', web);

    expect(options('workflowChoices')).toEqual(['Spec Kit', 'SpecKit Companion']);
    expect(field('install-banner')).toBeNull();
    expect(field<HTMLTextAreaElement>('specContent').value).toBe('A checkout form');
});

it('still shows the chosen project after the panel was hidden and shown again', async () => {
    const panel = await openForm([api, web]);
    choose('projectChoices', web);
    loadPage(panel);
    expect(field<HTMLSelectElement>('projectChoices').value).toBe(web);
    expect(field('install-banner')).toBeNull();
});

it('creates the spec in the chosen project', async () => {
    await openForm([api, web], web);
    type('A checkout form');
    await create();
    expect(mockRun.mock.calls[0][2]).toEqual({ projectRoot: web });
    expect(saved).toEqual(['A checkout form']);
});

it('tells an editor panel, which stays in the window\'s folder, where the spec goes', async () => {
    mockAssistant = 'ide-chat';
    await openForm([api, web], web);
    type('A checkout form');
    choose('workflowChoices', 'speckit');
    await create();
    expect(saved[0]).toContain(`Create this spec in the project at ${web}`);
});

it('runs Auto in the chosen project', async () => {
    await openForm([api, web], web);
    type('A checkout form');
    await create('autoBtn');
    expect(mockRun.mock.calls[0][0]).toContain('companion');
    expect(mockRun.mock.calls[0][0]).toContain('auto');
    expect(mockRun.mock.calls[0][2]).toEqual({ projectRoot: web });
});

it('offers the install where an editor panel runs, which is the window\'s project', async () => {
    mockAssistant = 'ide-chat';
    (vscode.window.showWarningMessage as jest.Mock).mockResolvedValueOnce('Install spec-kit Extension');
    await openForm([api, web], web);
    type('A checkout form');
    await create('autoBtn');
    expect(mockRun).not.toHaveBeenCalled();
    expect(vscode.commands.executeCommand).toHaveBeenCalledWith('speckit.companion.installSpecKitExtension', api);
});

it('creates nothing when the page still shows a project that is gone', async () => {
    const panel = await openForm([api, web], web);
    type('A checkout form');
    const deliver = panel.webview.postMessage.getMockImplementation()!;
    panel.webview.postMessage.mockImplementation(() => undefined);
    projects.open(api);
    __fireWorkspaceFoldersChange();
    panel.webview.postMessage.mockImplementation(deliver);
    await create();
    expect(mockRun).not.toHaveBeenCalled();
    expect(field('error-container').textContent).toContain('no longer open');
    expect(field<HTMLTextAreaElement>('specContent').value).toBe('A checkout form');
});

it('keeps a workflow the person picked, and attached images, through a project change on a hidden panel', async () => {
    const panel = await openForm([api, web], web);
    choose('workflowChoices', 'speckit');
    choose('projectChoices', api);
    choose('projectChoices', web);
    expect(field<HTMLSelectElement>('workflowChoices').value).toBe('speckit');

    await panel.__receive({ type: 'attachImage', name: 'form.png', size: 4, dataUri: 'data:image/png;base64,AAAA' });
    loadPage(panel);
    type('A checkout form');
    await create();
    expect(attached).toEqual(['form.png']);
});

it('keeps the picked workflow when the hidden panel loads again', async () => {
    jest.useFakeTimers();
    const panel = await openForm([api, web], web);
    choose('workflowChoices', 'speckit');
    jest.runAllTimers();
    jest.useRealTimers();
    choose('workflowChoices', 'companion');
    loadPage(panel);
    expect(field<HTMLSelectElement>('workflowChoices').value).toBe('speckit');
});

it('installs nothing when the page still shows a project that is gone', async () => {
    const panel = await openForm([web, api], api);
    projects.open(web);
    (vscode.commands.executeCommand as jest.Mock).mockClear();
    await panel.__receive({ type: 'installSpecKitExtension', project: api });
    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
});

it('keeps the chosen project while only its Spec Kit files are gone, and creates nothing there', async () => {
    const panel = await openForm([api, web], web);
    type('A checkout form');
    fs.rmSync(path.join(web, '.specify'), { recursive: true });
    __fireWorkspaceFoldersChange();
    loadPage(panel);
    type('A checkout form');
    expect(options('projectChoices')).toEqual(['api', 'web']);
    expect(shown('projectSelector')).toBe(true);
    expect(field<HTMLSelectElement>('projectChoices').value).toBe(web);
    expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
    await create();
    expect(mockRun).not.toHaveBeenCalled();
    expect(field('error-container').textContent).toContain('web has no Spec Kit files right now');
});

it('goes back to the window\'s project and says so when the chosen folder leaves', async () => {
    const other = projects.make('skills', '.specify');
    await openForm([api, web, other], web);
    type('A checkout form');

    projects.open(api, other);
    __fireWorkspaceFoldersChange();

    expect(options('projectChoices')).toEqual(['api', 'skills']);
    expect(field<HTMLSelectElement>('projectChoices').value).toBe(api);
    expect(field<HTMLTextAreaElement>('specContent').value).toBe('A checkout form');
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith('web is no longer open in this window. The new spec will go to api.');
});

it('is the form it was with one project: no Project field, and the same dispatch', async () => {
    const panel = await openForm([web]);
    type('A checkout form');
    await create();
    expect(shown('projectSelector')).toBe(false);
    expect(panel.webview.postMessage.mock.calls.map(([m]) => m.type)).not.toContain('projects');
    expect(mockRun.mock.calls[0][2]).toEqual({ projectRoot: web });
    expect(saved).toEqual(['A checkout form']);
});
