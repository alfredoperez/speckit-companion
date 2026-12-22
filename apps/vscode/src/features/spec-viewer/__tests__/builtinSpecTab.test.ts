import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

jest.mock('../../../extension', () => ({ getAIProvider: jest.fn() }));
jest.mock('../html', () => ({ generateHtml: jest.fn().mockReturnValue('<html></html>') }));
jest.mock('../../settings/companionPresetReconciler', () => ({ isCompanionInstalled: jest.fn().mockReturnValue(false) }));

import { SpecViewerProvider } from '../specViewerProvider';

const SPEC = '# Feature Specification: Saved filters\n\n### User Story 1 - Save a filter (Priority: P1)\n';
const TASKS = '# Tasks\n\n- [x] T001 [US1] Save the filter in src/filters.ts\n';

describe.each(['speckit', 'companion'])('the spec document of the built-in %s workflow', (workflow) => {
    let dir: string;
    let provider: any;

    beforeEach(async () => {
        jest.clearAllMocks();
        dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'builtin-tab-')), 'specs', '001-saved-filters');
        fs.mkdirSync(path.join(dir, 'checklists'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'spec.md'), SPEC);
        fs.writeFileSync(path.join(dir, 'plan.md'), '# Plan\n');
        fs.writeFileSync(path.join(dir, 'tasks.md'), TASKS);
        fs.writeFileSync(path.join(dir, 'checklists', 'requirements.md'), '# Checklist\n');
        fs.writeFileSync(path.join(dir, '.spec-context.json'), JSON.stringify({
            workflow, specName: 'Saved filters', branch: 'main', currentStep: 'tasks', status: 'ready-to-implement',
            history: ['specify', 'plan', 'tasks'].flatMap((step) => ['start', 'complete'].map((kind) => ({ step, substep: null, kind, by: 'extension', at: '2026-12-21T09:00:00Z' }))),
        }));
        (vscode.workspace as any).workspaceFolders = [{ uri: vscode.Uri.file(path.dirname(path.dirname(dir))), name: 'w', index: 0 }];
        (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({ get: jest.fn((_key: string, fallback?: unknown) => fallback) });
        (vscode.window.createWebviewPanel as jest.Mock).mockImplementation((vscode as any).createMockWebviewPanel);
        (vscode.workspace.fs.stat as jest.Mock).mockImplementation((uri: vscode.Uri) => fs.promises.stat(uri.fsPath));
        (vscode.workspace.fs.readFile as jest.Mock).mockImplementation((uri: vscode.Uri) => fs.promises.readFile(uri.fsPath));
        (vscode.workspace.fs.readDirectory as jest.Mock).mockImplementation(async (uri: vscode.Uri) =>
            fs.readdirSync(uri.fsPath, { withFileTypes: true }).map((e) => [e.name, e.isDirectory() ? vscode.FileType.Directory : vscode.FileType.File]));
        provider = new SpecViewerProvider(
            { subscriptions: [], extensionUri: vscode.Uri.file('/x'), extensionPath: '/x', globalState: { get: jest.fn(), update: jest.fn() }, workspaceState: { get: jest.fn(), update: jest.fn() } } as any,
            { appendLine: jest.fn() } as any,
        );
        await provider.showSpec(dir);
    });
    afterEach(() => {
        (vscode.workspace as any).workspaceFolders = undefined;
        fs.rmSync(path.dirname(path.dirname(dir)), { recursive: true, force: true });
    });

    const nav = async (doc: string) => (await provider.buildViewerPayload(dir, doc))?.navState;

    it('opens under `spec`, with the tasks its stories link to, the title and Clarify', async () => {
        const state = await nav('spec');
        expect(state).toMatchObject({ currentDoc: 'spec', specTitle: 'Saved filters', tasksMarkdown: TASKS });
        expect(state.enhancementButtons.map((b: { label: string }) => b.label)).toContain('Clarify');
    });

    it('keeps the title on the other tabs', async () => {
        expect((await nav('plan')).specTitle).toBe('Saved filters');
    });

    it('keeps the checklist under the spec in the rail', async () => {
        const state = await nav('spec');
        expect(state.relatedDocs).toContainEqual(expect.objectContaining({ type: 'checklists/requirements', parentStep: 'spec' }));
    });

    it('stays on the plan when spec.md is edited', async () => {
        await provider.updateContent(dir, 'plan');
        await provider.refreshIfDisplaying(path.join(dir, 'spec.md'));
        expect(provider.panels.get(dir).state.currentDocument).toBe('plan');
    });
});
