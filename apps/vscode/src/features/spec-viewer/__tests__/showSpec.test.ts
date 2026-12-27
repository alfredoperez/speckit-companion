import * as vscode from 'vscode';
import { SpecViewerProvider } from '../specViewerProvider';
import type { SpecDocument } from '../types';
import { tempProjects } from '../../../core/__tests__/helpers/projects';

jest.mock('../../../extension', () => ({
    getAIProvider: jest.fn(),
}));

jest.mock('../documentScanner', () => ({
    scanDocuments: jest.fn(),
}));

jest.mock('../html', () => ({
    generateHtml: jest.fn().mockReturnValue('<html></html>'),
}));

jest.mock('../../workflows', () => ({
    getFeatureWorkflow: jest.fn().mockResolvedValue(undefined),
    getWorkflow: jest.fn().mockReturnValue(undefined),
    normalizeWorkflowConfig: jest.fn((wf: any) => wf),
    resolveWorkflow: jest.fn().mockResolvedValue(undefined),
    resolveSpecPipeline: jest.fn().mockResolvedValue([
        { name: 'spec', label: 'Specification', file: 'spec.md' },
        { name: 'plan', label: 'Plan', file: 'plan.md' },
        { name: 'tasks', label: 'Tasks', file: 'tasks.md' },
    ]),
    DEFAULT_WORKFLOW: {
        name: 'speckit',
        steps: [
            { name: 'spec', label: 'Specification', file: 'spec.md' },
            { name: 'plan', label: 'Plan', file: 'plan.md' },
            { name: 'tasks', label: 'Tasks', file: 'tasks.md' },
        ],
    },
}));

jest.mock('../../specs/specContextWriter', () => ({
    writeSpecContext: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../specs/specContextReconciler', () => ({
    reconcileAndPersist: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../settings/companionPresetReconciler', () => ({
    isCompanionInstalled: jest.fn().mockReturnValue(false),
}));

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { recordReview } from 'speckit-viewer/node/documentReviews';
import type { SpecContext } from '../../../core/types/specContext';
import { scanDocuments } from '../documentScanner';
import { generateHtml } from '../html';
import { writeSpecContext } from '../../specs/specContextWriter';

const SPEC_DIR = '/workspace/specs/my-feature';

function coreDoc(type: string, exists: boolean): SpecDocument {
    return {
        type,
        label: type,
        fileName: `${type}.md`,
        filePath: `${SPEC_DIR}/${type}.md`,
        exists,
        isCore: true,
    } as SpecDocument;
}

function createProvider(): SpecViewerProvider {
    const context = {
        subscriptions: [],
        extensionUri: vscode.Uri.file('/mock/extension'),
        extensionPath: '/mock/extension',
        globalState: { get: jest.fn(), update: jest.fn() },
        workspaceState: { get: jest.fn(), update: jest.fn() },
    } as unknown as vscode.ExtensionContext;
    const outputChannel = {
        appendLine: jest.fn(),
        show: jest.fn(),
        dispose: jest.fn(),
    } as unknown as vscode.OutputChannel;
    return new SpecViewerProvider(context, outputChannel);
}

/** The document type `generateHtml` was told to render on its most recent call. */
function renderedDocumentType(): string | null {
    const calls = (generateHtml as jest.Mock).mock.calls;
    if (calls.length === 0) return null;
    return calls[calls.length - 1][5];
}

describe('SpecViewerProvider.showSpec', () => {
    let provider: SpecViewerProvider;

    beforeEach(() => {
        jest.clearAllMocks();
        (vscode.workspace as any).workspaceFolders = [
            { uri: vscode.Uri.file('/workspace'), name: 'workspace', index: 0 },
        ];
        (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
            get: jest.fn((_key: string, fallback?: unknown) => fallback),
        });
        (vscode.window.createWebviewPanel as jest.Mock).mockImplementation(
            (vscode as any).createMockWebviewPanel,
        );
        provider = createProvider();
    });

    afterEach(() => {
        (vscode.workspace as any).workspaceFolders = undefined;
    });

    it('opens a panel for the spec and renders its first document', async () => {
        (scanDocuments as jest.Mock).mockResolvedValue([
            coreDoc('spec', true),
            coreDoc('plan', false),
        ]);

        await provider.showSpec(SPEC_DIR);

        expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
        expect(renderedDocumentType()).toBe('spec');
    });

    describe('the spec page gets the sibling tasks.md', () => {
        // tasksMarkdown, the argument before the spec title and the viewer state.
        const lastArg = () => {
            const calls = (generateHtml as jest.Mock).mock.calls;
            const call = calls[calls.length - 1];
            return call[call.length - 6];
        };
        const fileBytes = (files: Record<string, string>) => (uri: vscode.Uri) =>
            files[uri.fsPath] === undefined
                ? Promise.reject(new Error('ENOENT'))
                : Promise.resolve(Buffer.from(files[uri.fsPath]));

        it('fills tasksMarkdown from tasks.md when it exists', async () => {
            (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true), coreDoc('tasks', true)]);
            (vscode.workspace.fs.readFile as jest.Mock).mockImplementation(
                fileBytes({ [`${SPEC_DIR}/spec.md`]: '# Spec', [`${SPEC_DIR}/tasks.md`]: '- [x] T001 [US1] a' }),
            );

            await provider.showSpec(SPEC_DIR);

            expect(lastArg()).toBe('- [x] T001 [US1] a');
        });

        it('leaves it empty when there is no tasks.md', async () => {
            (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true), coreDoc('tasks', false)]);
            (vscode.workspace.fs.readFile as jest.Mock).mockImplementation(fileBytes({ [`${SPEC_DIR}/spec.md`]: '# Spec' }));

            await provider.showSpec(SPEC_DIR);

            expect(lastArg()).toBe('');
        });
    });

    it('falls back to the first document that exists when the spec document is missing', async () => {
        (scanDocuments as jest.Mock).mockResolvedValue([
            coreDoc('spec', false),
            coreDoc('plan', true),
        ]);

        await provider.showSpec(SPEC_DIR);

        expect(renderedDocumentType()).toBe('plan');
    });

    it('reveals the existing panel instead of opening a second one', async () => {
        (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);

        await provider.showSpec(SPEC_DIR);
        const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;

        await provider.showSpec(SPEC_DIR);

        expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
        expect(panel.reveal).toHaveBeenCalledWith(vscode.ViewColumn.One);
    });

    it('re-renders the existing panel so the viewer re-applies its landing rule', async () => {
        (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);

        await provider.showSpec(SPEC_DIR);
        const firstHtmlCalls = (generateHtml as jest.Mock).mock.calls.length;

        await provider.showSpec(SPEC_DIR);

        expect((generateHtml as jest.Mock).mock.calls.length).toBeGreaterThan(firstHtmlCalls);
    });

    it('opens a step document as soon as the run writes it, even from the Overview', async () => {
        (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true), coreDoc('plan', false)]);
        await provider.showSpec(SPEC_DIR);
        const state = (provider as any).panels.get(SPEC_DIR).state;
        state.landing = 'overview';

        (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true), coreDoc('plan', true)]);
        await provider.refreshIfDisplaying(`${SPEC_DIR}/plan.md`);

        expect(renderedDocumentType()).toBe('plan');
        expect((provider as any).panels.get(SPEC_DIR).state.landing).toBe('document');
    });

    it('stays on the Overview when an extra document such as research.md appears', async () => {
        (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);
        await provider.showSpec(SPEC_DIR);
        (provider as any).panels.get(SPEC_DIR).state.landing = 'overview';

        (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true), coreDoc('research', true)]);
        await provider.refreshIfDisplaying(`${SPEC_DIR}/research.md`);

        expect((provider as any).panels.get(SPEC_DIR).state.landing).toBe('overview');
    });

    it('opens a spec with no documents at all without failing', async () => {
        (scanDocuments as jest.Mock).mockResolvedValue([]);

        await expect(provider.showSpec(SPEC_DIR)).resolves.toBeUndefined();

        expect(generateHtml).toHaveBeenCalled();
        const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
        expect(panel.webview.postMessage).not.toHaveBeenCalledWith(
            expect.objectContaining({ type: 'error' }),
        );
    });

    it('tells the page which reviewed document changed, and keeps the stale marks when only the record changed', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'show-review-'));
        try {
            const reviewed = recordReview({ workflow: 'speckit', currentStep: 'plan', status: 'planned', history: [] } as unknown as SpecContext, 'spec', 'the reviewed text', 'whole');
            fs.writeFileSync(path.join(dir, '.spec-context.json'), JSON.stringify(recordReview(reviewed, 'plan', '# Plan', 'whole')));
            const documents = [['spec', 'spec.md', '# Spec', 9000], ['plan', 'plan.md', '# Plan', 1000]].map(([type, fileName, text, mtime]) => {
                const filePath = path.join(dir, fileName as string);
                fs.writeFileSync(filePath, text as string);
                fs.utimesSync(filePath, mtime as number, mtime as number);
                return { ...coreDoc('spec', true), type, label: type, fileName, filePath } as SpecDocument;
            });
            (scanDocuments as jest.Mock).mockResolvedValue(documents);
            (vscode.workspace.fs.stat as jest.Mock).mockImplementation(async (uri: vscode.Uri) => ({ mtime: fs.statSync(uri.fsPath).mtimeMs }));
            await provider.showSpec(dir);

            const { navState } = await (provider as any).buildViewerPayload(dir, 'plan', { skipContent: true });

            expect(navState.reviewChanges).toEqual({ spec: { reviewedAt: reviewed.reviews!.spec!.at } });
            const calls = (generateHtml as jest.Mock).mock.calls;
            expect(calls[calls.length - 1].at(-2)).toEqual(navState.reviewChanges);
            expect(navState.stalenessMap.plan.isStale).toBe(true);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    describe('a spec from another worktree', () => {
        const READ_ONLY_ARG = 26;
        const OTHER_WORKTREE_ARG = 35;
        const lastRender = () => {
            const calls = (generateHtml as jest.Mock).mock.calls;
            return calls[calls.length - 1];
        };

        it('opens read-only, with no step or enhancement buttons, and writes nothing to its record', async () => {
            (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);

            await provider.showSpec('/wt/feat/specs/700-x');

            expect(lastRender()[READ_ONLY_ARG]).toBe(true);
            expect(lastRender()[OTHER_WORKTREE_ARG]).toBeTruthy();
            expect(lastRender()[10]).toEqual([]);
            expect(writeSpecContext).not.toHaveBeenCalled();
        });

        it('still says which worktree it belongs to after a refresh', async () => {
            (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);
            await provider.showSpec('/wt/feat/specs/700-x');

            const payload = await (provider as any).buildViewerPayload('/wt/feat/specs/700-x', 'spec');

            expect(payload.navState.otherWorktree).toBe(lastRender()[OTHER_WORKTREE_ARG]);
        });

        it('shows the review its own workflow run waits at', async () => {
            const projects = tempProjects();
            const here = projects.make('here', '.specify', '.git');
            const there = projects.make('there', 'specs/001-a', '.specify/workflows/runs/aaa');
            projects.open(here);
            fs.writeFileSync(path.join(there, '.git'), 'gitdir: x');
            const runFolder = path.join(there, '.specify/workflows/runs/aaa');
            fs.writeFileSync(path.join(runFolder, 'workflow.yml'), JSON.stringify({ workflow: { name: 'Mini' }, steps: [{ id: 'review-spec', type: 'gate', message: 'Look.', options: ['approve', 'reject'] }] }));
            fs.writeFileSync(path.join(runFolder, 'state.json'), JSON.stringify({
                status: 'paused', current_step_id: 'review-spec', step_results: { place: { output: { data: { dir: 'specs/001-a' } } } },
            }));
            (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);
            const spec = path.join(there, 'specs/001-a');
            (provider as any).context.workspaceState = { get: (_key: string, fallback: unknown) => fallback };
            try {
                await provider.showSpec(spec);
                const payload = await (provider as any).buildViewerPayload(spec, 'spec');
                expect(payload.navState.workflowRun).toMatchObject({ runId: 'aaa', step: 'review-spec', choices: ['approve', 'reject'] });
            } finally {
                projects.dispose();
            }
        });

        it('leaves a spec of another open project editable, since it is no worktree copy', async () => {
            const projects = tempProjects();
            const web = projects.make('web', '.specify', 'specs/001-login');
            projects.open(projects.make('api', '.specify'), web);
            (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);
            try {
                await provider.showSpec(path.join(web, 'specs/001-login'));

                expect(lastRender()[READ_ONLY_ARG]).toBe(false);
                expect(lastRender()[OTHER_WORKTREE_ARG]).toBeUndefined();
                expect(lastRender()[10].length).toBeGreaterThan(0);
            } finally {
                projects.dispose();
            }
        });

        it('leaves a spec in the open folder editable', async () => {
            (scanDocuments as jest.Mock).mockResolvedValue([coreDoc('spec', true)]);

            await provider.showSpec(SPEC_DIR);

            expect(lastRender()[READ_ONLY_ARG]).toBe(false);
            expect(lastRender()[OTHER_WORKTREE_ARG]).toBeUndefined();
            expect(lastRender()[10].length).toBeGreaterThan(0);
            expect(writeSpecContext).toHaveBeenCalled();
        });
    });
});
