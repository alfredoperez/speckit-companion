import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { createMessageHandlers, MessageHandlerDependencies } from '../messageHandlers';
import { scanDocuments } from '../documentScanner';
import { changedSinceReview } from 'speckit-viewer/node/documentReviews';
import type { SpecContext } from '../../../core/types/specContext';

const SPEC = ['# Feature Specification: Saved filters', '', '## Decisions needed', '', '- **Check this assumption:** Nobody shares filters today.', ''].join('\n');
const STEPS = [
    { name: 'specify', command: 'speckit.specify', file: 'spec.md', subDir: 'checklists' },
    { name: 'plan', command: 'speckit.plan', file: 'plan.md' },
    { name: 'tasks', command: 'speckit.tasks', file: 'tasks.md' },
];
const COMMENT = { id: 'c1', doc: 'spec', anchor: { heading: null, blockText: 'Nobody shares filters today.', line: 5 }, comment: 'Ask support.', status: 'pending', createdAt: '2026-12-21T09:00:00Z' };

describe('a person reviews a spec or a plan', () => {
    let dir: string;

    beforeEach(() => {
        jest.clearAllMocks();
        (vscode.workspace.fs.stat as jest.Mock).mockImplementation((uri: vscode.Uri) => fs.promises.stat(uri.fsPath));
        (vscode.workspace.fs.readDirectory as jest.Mock).mockResolvedValue([]);
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-flow-'));
        fs.writeFileSync(path.join(dir, 'spec.md'), SPEC);
        fs.writeFileSync(path.join(dir, 'plan.md'), '# Plan\n\n- **Option A (recommended):** Local storage.\n');
        fs.writeFileSync(path.join(dir, '.spec-context.json'), JSON.stringify({
            workflow: 'speckit', specName: 'x', branch: 'main', currentStep: 'specify', status: 'specified', reviewComments: [COMMENT],
            history: ['start', 'complete'].map((kind) => ({ step: 'specify', substep: null, kind, by: 'extension', at: '2026-12-21T09:00:00Z' })),
        }));
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    const record = (): SpecContext => JSON.parse(fs.readFileSync(path.join(dir, '.spec-context.json'), 'utf-8'));
    const edit = (name: string, text: string) => fs.writeFileSync(path.join(dir, `${name}.md`), text);
    const changed = (name: string) => changedSinceReview(record(), name, path.join(dir, `${name}.md`)) !== undefined;

    async function send(message: unknown, open: string | { currentDocument: string } = 'spec', readOnly = false) {
        const outputChannel = { appendLine: jest.fn() } as unknown as vscode.OutputChannel;
        const deps = {
            getInstance: jest.fn().mockReturnValue({
                state: Object.assign(typeof open === 'string' ? { currentDocument: open } : open, {
                    specDirectory: dir,
                    availableDocuments: await scanDocuments(dir, outputChannel, STEPS),
                }),
            }),
            updateContent: jest.fn(),
            sendContentUpdateMessage: jest.fn().mockResolvedValue(undefined),
            refreshContextIfDisplaying: jest.fn().mockResolvedValue(undefined),
            refreshPanelTitle: jest.fn(),
            resolveWorkflowSteps: jest.fn().mockResolvedValue(STEPS),
            executeInTerminal: jest.fn(),
            outputChannel,
            context: {} as vscode.ExtensionContext,
            readOnly,
        } as unknown as MessageHandlerDependencies;
        await createMessageHandlers(dir, deps)(message as never);
        return deps;
    }

    it('records the approved spec, not the plan, and an edit puts it out of date', async () => {
        await send({ type: 'approve' });
        expect(Object.keys(record().reviews ?? {})).toEqual(['spec']);
        expect(changed('spec')).toBe(false);
        edit('spec', `${SPEC}\nOne more line.\n`);
        expect(changed('spec')).toBe(true);
    });

    it('records the document of the step approved, not the one on screen', async () => {
        await send({ type: 'approve' }, 'plan');
        expect(Object.keys(record().reviews ?? {})).toEqual(['spec']);
    });

    it.each(['spec', 'checklists/requirements'])('Approve from %s moves on to the plan when the record names no step', async (open) => {
        fs.writeFileSync(path.join(dir, '.spec-context.json'), JSON.stringify({ ...record(), currentStep: 'unknown-step' }));
        fs.mkdirSync(path.join(dir, 'checklists'));
        fs.writeFileSync(path.join(dir, 'checklists', 'requirements.md'), '# Checklist');
        (vscode.workspace.fs.readDirectory as jest.Mock).mockImplementation(async (uri: vscode.Uri) =>
            uri.fsPath.endsWith('checklists') ? [['requirements.md', vscode.FileType.File]] : []);
        const deps = await send({ type: 'approve' }, open);
        expect((deps.executeInTerminal as jest.Mock).mock.calls[0][0]).toMatch(/^\/speckit[.-]plan /m);
    });

    it('Mark reviewed clears the mark and keeps the comments and the history', async () => {
        await send({ type: 'approve' });
        edit('spec', 'Another text.');
        const before = record();
        await send({ type: 'markReviewed' });
        expect(changed('spec')).toBe(false);
        expect(record().reviewComments).toEqual(before.reviewComments);
        expect(record().history).toEqual(before.history);
    });

    it('Mark reviewed on the plan leaves an outdated spec outdated', async () => {
        await send({ type: 'approve' });
        edit('spec', 'Another text.');
        await send({ type: 'markReviewed' }, 'plan');
        expect(changed('spec')).toBe(true);
        expect(changed('plan')).toBe(false);
    });

    it.each([
        ['a kept assumption', { type: 'reviewChoice', field: 'assumption', choice: 'keep', lineContent: '- **Check this assumption:** Nobody shares filters today.', lineNum: 5 }, 'spec', 'spec'],
        ['a picked option', { type: 'pickOption', option: 'A', lineContent: 'Local storage' }, 'plan', 'plan'],
        ['a Refine', { type: 'runDocRefinement', doc: 'spec' }, 'spec', 'spec'],
    ])('%s starts a review and does not replace one', async (_name, message, tab, doc) => {
        const original = fs.readFileSync(path.join(dir, `${doc}.md`), 'utf-8');
        await send(message, tab);
        const first = record().reviews;
        expect(Object.keys(first ?? {})).toEqual([doc]);

        edit(doc, `${original}\nOne more line.\n`);
        await send(message, tab);
        expect(record().reviews).toEqual(first);
        expect(changed(doc)).toBe(true);
    });

    it('an answer typed after switching tabs counts for the document it answers', async () => {
        const state = { currentDocument: 'spec' };
        (vscode.window.showInputBox as jest.Mock).mockImplementation(async () => {
            state.currentDocument = 'plan';
            return 'Two teams share them.';
        });
        await send({ type: 'reviewChoice', field: 'assumption', choice: 'overrule', lineContent: '- **Check this assumption:** Nobody shares filters today.', lineNum: 5 }, state);
        expect(Object.keys(record().reviews ?? {})).toEqual(['spec']);
        expect(record().reviewComments).toContainEqual(expect.objectContaining({ doc: 'spec', comment: 'Overrule: Two teams share them.' }));
    });

    it('records nothing for tasks, or on a read-only spec', async () => {
        await send({ type: 'markReviewed' }, 'tasks');
        await send({ type: 'markReviewed' }, 'spec', true);
        expect(record().reviews).toBeUndefined();
    });
});
