import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

jest.mock('../../../extension', () => ({ getAIProvider: jest.fn() }));
jest.mock('../../specs/specContextReconciler', () => ({ reconcileAndPersist: jest.fn(async (_dir: string, ctx: unknown) => ctx) }));
jest.mock('../../../core/specDirectoryResolver', () => ({
    ...jest.requireActual('../../../core/specDirectoryResolver'),
    resolveSpecDirectories: jest.fn(),
}));
jest.mock('../html', () => ({ generateHtml: jest.fn().mockReturnValue('<html></html>') }));

import { resolveSpecDirectories } from '../../../core/specDirectoryResolver';
import { invalidateLineage } from '../../specs/specLineage';
import { generateHtml } from '../html';
import { SpecViewerProvider } from '../specViewerProvider';

describe('the chain the viewer receives', () => {
    let root: string;

    beforeEach(() => {
        root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'chain-state-')));
        const write = (folder: string, record: object) => {
            fs.mkdirSync(path.join(root, 'specs', folder), { recursive: true });
            fs.writeFileSync(path.join(root, 'specs', folder, 'spec.md'), '# Spec\n');
            fs.writeFileSync(path.join(root, 'specs', folder, '.spec-context.json'), JSON.stringify(record));
        };
        write('001-a', { specName: 'A', status: 'completed', currentStep: 'implement', history: [] });
        write('002-b', { specName: 'B', status: 'planned', currentStep: 'plan', history: [], extends: '001-a' });
        write('003-c', { specName: 'C', status: 'planned', currentStep: 'plan', history: [], extends: '003-c' });
        (resolveSpecDirectories as jest.Mock).mockResolvedValue(['001-a', '002-b', '003-c'].map(name => ({ name, path: `specs/${name}` })));
        (vscode.workspace as { workspaceFolders?: unknown }).workspaceFolders = [{ uri: vscode.Uri.file(root), name: 'w', index: 0 }];
        (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({ get: jest.fn((_key: string, fallback?: unknown) => fallback) });
        (vscode.window.createWebviewPanel as jest.Mock).mockImplementation(
            (vscode as never as { createMockWebviewPanel: () => unknown }).createMockWebviewPanel,
        );
        invalidateLineage();
    });

    afterEach(() => {
        invalidateLineage();
        (vscode.workspace as { workspaceFolders?: unknown }).workspaceFolders = undefined;
        fs.rmSync(root, { recursive: true, force: true });
    });

    const show = async (folder: string) => {
        const context = {
            subscriptions: [], extensionUri: vscode.Uri.file('/mock'), extensionPath: '/mock',
            globalState: { get: jest.fn(), update: jest.fn() }, workspaceState: { get: jest.fn(), update: jest.fn() },
        } as never;
        const provider = new SpecViewerProvider(context, { appendLine: jest.fn(), show: jest.fn(), dispose: jest.fn() } as never);
        await provider.showSpec(path.join(root, 'specs', folder));
        return (generateHtml as jest.Mock).mock.calls.at(-1).find((arg: { stepHistory?: unknown } | undefined) => arg?.stepHistory);
    };

    it('counts the open questions of a spec named after its folder', async () => {
        const dir = path.join(root, 'specs/003-c');
        fs.renameSync(path.join(dir, 'spec.md'), path.join(dir, 'c.spec.md'));
        fs.writeFileSync(path.join(dir, 'c.spec.md'), '# Spec\n\n[NEEDS CLARIFICATION: Who?]\n');
        expect((await show('003-c')).openQuestions).toBe(1);
    });

    it('is absent for a spec that only names itself', async () => {
        const state = await show('003-c');
        expect(state).toBeDefined();
        expect(state.specChain).toBeUndefined();
    });

    it('holds both specs, found in the project, from the older one that records no link', async () => {
        expect((await show('001-a')).specChain).toEqual({
            open: 'specs/001-a',
            specs: [
                expect.objectContaining({ folder: 'specs/001-a', name: 'A', isSpec: true, status: 'completed' }),
                expect.objectContaining({ folder: 'specs/002-b', name: 'B', isSpec: true, status: 'planned', extends: 'specs/001-a' }),
            ],
        });
    });

    it('holds the roadmap of a spec in another worktree, from that worktree', async () => {
        const worktree = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'chain-worktree-')));
        fs.mkdirSync(path.join(root, '.git'));
        fs.writeFileSync(path.join(worktree, '.git'), 'gitdir: x\n');
        for (const [name, record] of Object.entries({ '010-checkout': {}, '011-pay': { parent: '010-checkout' } })) {
            fs.mkdirSync(path.join(worktree, 'specs', name), { recursive: true });
            fs.writeFileSync(path.join(worktree, 'specs', name, 'spec.md'), '# Spec\n');
            fs.writeFileSync(path.join(worktree, 'specs', name, '.spec-context.json'), JSON.stringify({ specName: name, status: 'draft', currentStep: 'specify', history: [], ...record }));
        }
        (resolveSpecDirectories as jest.Mock).mockImplementation(async (dir: string) =>
            (dir === worktree ? ['010-checkout', '011-pay'] : ['001-a']).map(name => ({ name, path: `specs/${name}` })));
        const state = await show(path.relative(path.join(root, 'specs'), path.join(worktree, 'specs/010-checkout')));
        expect(state.roadmap).toMatchObject({ open: 'specs/010-checkout', slices: [{ folder: 'specs/011-pay' }] });
        fs.rmSync(worktree, { recursive: true, force: true });
    });
});
