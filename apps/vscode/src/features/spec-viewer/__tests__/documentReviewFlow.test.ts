import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { createMessageHandlers, MessageHandlerDependencies } from '../messageHandlers';
import { changedSinceReview } from '../../specs/documentReviews';
import type { SpecContext } from '../../../core/types/specContext';

const SPEC = ['# Feature Specification: Saved filters', '', '## Decisions needed', '', '- **Check this assumption:** Nobody shares filters today.', ''].join('\n');
const STEPS = [
    { name: 'specify', command: 'speckit.specify', file: 'spec.md' },
    { name: 'plan', command: 'speckit.plan', file: 'plan.md' },
    { name: 'tasks', command: 'speckit.tasks', file: 'tasks.md' },
];
const COMMENT = { id: 'c1', doc: 'spec', anchor: { heading: null, blockText: 'Nobody shares filters today.', line: 5 }, comment: 'Ask support.', status: 'pending', createdAt: '2026-12-21T09:00:00Z' };

describe('a person reviews a spec or a plan', () => {
    let dir: string;

    beforeEach(() => {
        jest.clearAllMocks();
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

    async function send(message: unknown, currentDocument = 'spec', readOnly = false) {
        const deps = {
            getInstance: jest.fn().mockReturnValue({
                state: {
                    specDirectory: dir,
                    currentDocument,
                    availableDocuments: ['spec', 'plan'].map((type) => ({ type, fileName: `${type}.md`, filePath: path.join(dir, `${type}.md`), exists: true })),
                },
            }),
            updateContent: jest.fn(),
            sendContentUpdateMessage: jest.fn().mockResolvedValue(undefined),
            refreshContextIfDisplaying: jest.fn().mockResolvedValue(undefined),
            refreshPanelTitle: jest.fn(),
            resolveWorkflowSteps: jest.fn().mockResolvedValue(STEPS),
            executeInTerminal: jest.fn(),
            outputChannel: { appendLine: jest.fn() } as unknown as vscode.OutputChannel,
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
        ['a kept assumption', { type: 'reviewChoice', field: 'assumption', choice: 'keep', lineContent: '- **Check this assumption:** Nobody shares filters today.', lineNum: 5 }, 'spec'],
        ['a picked option', { type: 'pickOption', option: 'A', lineContent: 'Local storage' }, 'plan'],
        ['a Refine', { type: 'runDocRefinement', doc: 'spec' }, 'spec'],
    ])('%s starts a review and does not replace one', async (_name, message, doc) => {
        const original = fs.readFileSync(path.join(dir, `${doc}.md`), 'utf-8');
        await send(message, doc);
        const first = record().reviews;
        expect(Object.keys(first ?? {})).toEqual([doc]);

        edit(doc, `${original}\nOne more line.\n`);
        await send(message, doc);
        expect(record().reviews).toEqual(first);
        expect(changed(doc)).toBe(true);
    });

    it('records nothing for tasks, or on a read-only spec', async () => {
        await send({ type: 'markReviewed' }, 'tasks');
        await send({ type: 'markReviewed' }, 'spec', true);
        expect(record().reviews).toBeUndefined();
    });
});
