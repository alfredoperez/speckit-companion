import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { createMessageHandlers, MessageHandlerDependencies } from '../messageHandlers';

jest.mock('../../specs/specContextReader', () => ({
    ...jest.requireActual('../../specs/specContextReader'),
    readSpecContext: jest.fn(),
}));
jest.mock('../../specs/specContextWriter', () => ({
    updateSpecContext: jest.fn(),
}));

import { readSpecContext } from '../../specs/specContextReader';
import { updateSpecContext } from '../../specs/specContextWriter';

const VERIFY = ['# Verify by hand: Saved filters', '', '- [ ] **Do:** reload the board', '      **See:** the filter is still on', ''].join('\n');

function deps(specDir: string, currentDocument = 'verify', fileName = 'verify.md', readOnly = false): MessageHandlerDependencies {
    return {
        getInstance: jest.fn().mockReturnValue({
            state: {
                specDirectory: specDir,
                currentDocument,
                availableDocuments: [{ type: currentDocument, fileName, filePath: path.join(specDir, fileName), exists: true }],
            },
            debounceTimer: undefined,
        }),
        updateContent: jest.fn(),
        sendContentUpdateMessage: jest.fn().mockResolvedValue(undefined),
        refreshContextIfDisplaying: jest.fn().mockResolvedValue(undefined),
        refreshPanelTitle: jest.fn(),
        resolveWorkflowSteps: jest.fn().mockResolvedValue([]),
        executeInTerminal: jest.fn(),
        outputChannel: { appendLine: jest.fn() } as unknown as vscode.OutputChannel,
        context: {} as vscode.ExtensionContext,
        readOnly,
    };
}

function captureWrite(stored: any): { get: () => any } {
    const box: { value: any } = { value: undefined };
    (readSpecContext as jest.Mock).mockResolvedValue(stored);
    (updateSpecContext as jest.Mock).mockImplementation(async (_dir: string, mutate: (c: any) => any, fallback: any) => {
        box.value = mutate(fallback);
        return box.value;
    });
    return { get: () => box.value };
}

const ctx = (decisions: any[] = []) => ({ workflow: 'speckit', specName: 'x', branch: 'main', currentStep: 'plan', status: 'planned', history: [], decisions });

describe('the review parts on the host', () => {
    let dir: string;

    beforeEach(() => {
        jest.clearAllMocks();
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-review-'));
        fs.writeFileSync(path.join(dir, 'verify.md'), VERIFY);
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    const read = () => fs.readFileSync(path.join(dir, 'verify.md'), 'utf-8');

    describe('verifyResult', () => {
        it('ticks the step on pass and resends the document', async () => {
            const d = deps(dir);
            await createMessageHandlers(dir, d)({ type: 'verifyResult', step: 1, result: 'pass', lineNum: 3 });
            expect(read()).toContain('- [x] **Do:** reload the board');
            expect(d.sendContentUpdateMessage).toHaveBeenCalledWith(dir, 'verify');
        });

        it('asks for the note on fail and writes it under a new heading', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('the filter reset');
            await createMessageHandlers(dir, deps(dir))({ type: 'verifyResult', step: 1, result: 'fail', lineNum: 3 });
            expect(vscode.window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: 'What did not work in step 1?' }));
            expect(read()).toContain('## What did not work\n\n- **Step 1:** the filter reset\n');
        });

        it('writes nothing when the note is cancelled, and puts the page back', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue(undefined);
            const d = deps(dir);
            await createMessageHandlers(dir, d)({ type: 'verifyResult', step: 1, result: 'fail', lineNum: 3 });
            expect(read()).toBe(VERIFY);
            expect(d.sendContentUpdateMessage).toHaveBeenCalled();
        });

        it('clears the tick and the note on none', async () => {
            fs.writeFileSync(path.join(dir, 'verify.md'), VERIFY.replace('[ ]', '[x]') + '\n## What did not work\n\n- **Step 1:** broke\n');
            await createMessageHandlers(dir, deps(dir))({ type: 'verifyResult', step: 1, result: 'none', lineNum: 3 });
            expect(read()).toContain('- [ ] **Do:** reload the board');
            expect(read()).not.toContain('Step 1:');
        });

        it('touches only verify.md', async () => {
            fs.writeFileSync(path.join(dir, 'plan.md'), VERIFY);
            await createMessageHandlers(dir, deps(dir, 'plan', 'plan.md'))({ type: 'verifyResult', step: 1, result: 'pass', lineNum: 3 });
            expect(fs.readFileSync(path.join(dir, 'plan.md'), 'utf-8')).toBe(VERIFY);
        });

        it('leaves the file when the line moved under the page', async () => {
            await createMessageHandlers(dir, deps(dir))({ type: 'verifyResult', step: 1, result: 'pass', lineNum: 1 });
            expect(read()).toBe(VERIFY);
        });

        it('is dropped on a read-only panel', async () => {
            await createMessageHandlers(dir, deps(dir, 'verify', 'verify.md', true))({ type: 'verifyResult', step: 1, result: 'pass', lineNum: 3 });
            expect(read()).toBe(VERIFY);
        });
    });

    describe('pickOption', () => {
        it('records the pick as plan-option by you', async () => {
            const written = captureWrite(ctx());
            const d = deps(dir, 'plan', 'plan.md');
            await createMessageHandlers(dir, d)({ type: 'pickOption', option: 'B', lineNum: 14, lineContent: 'URL query' });
            expect(written.get().decisions).toEqual([expect.objectContaining({ id: 'plan-option', decision: 'Option B: URL query', by: 'you' })]);
            expect(d.refreshContextIfDisplaying).toHaveBeenCalled();
        });

        it('replaces an earlier pick', async () => {
            const written = captureWrite(ctx([{ id: 'plan-option', decision: 'Option A: Local', by: 'you' }]));
            await createMessageHandlers(dir, deps(dir, 'plan', 'plan.md'))({ type: 'pickOption', option: 'C', lineNum: 15, lineContent: 'Server' });
            const [only] = written.get().decisions;
            expect(only.decision).toBe('Option C: Server');
            expect(only.earlier).toEqual([{ decision: 'Option A: Local', by: 'you' }]);
        });

        it('ignores a letter the card never draws', async () => {
            captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir))({ type: 'pickOption', option: 'Z', lineNum: 1, lineContent: 'x' });
            expect(updateSpecContext).not.toHaveBeenCalled();
        });
    });

    describe('reviewChoice', () => {
        it('records Keep under the document and field, not the line', async () => {
            const written = captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir, 'plan', 'plan.md'))({ type: 'reviewChoice', field: 'mustnot', choice: 'keep', lineNum: 7, lineContent: 'Deep links.' });
            expect(written.get().decisions).toEqual([expect.objectContaining({ id: 'review-plan-must-not-break', decision: 'Kept: Deep links.', by: 'you' })]);
        });

        it('replaces the earlier choice on the same field after the line moved', async () => {
            const written = captureWrite(ctx([{ id: 'review-spec-check-this-assumption', decision: 'Kept: Nobody shares.', by: 'you' }]));
            await createMessageHandlers(dir, deps(dir, 'spec', 'spec.md'))({ type: 'reviewChoice', field: 'assumption', choice: 'overrule', lineNum: 12, lineContent: 'Nobody shares.' });
            const [only] = written.get().decisions;
            expect(only).toEqual(expect.objectContaining({ id: 'review-spec-check-this-assumption', decision: 'Overruled: Nobody shares.' }));
            expect(only.earlier).toEqual([{ decision: 'Kept: Nobody shares.', by: 'you' }]);
        });

        it('asks for an answer and records it', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('The person');
            const written = captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir, 'spec', 'spec.md'))({ type: 'reviewChoice', field: 'unknown', choice: 'answer', lineNum: 6, lineContent: 'Who owns a filter?' });
            expect(written.get().decisions[0]).toEqual(expect.objectContaining({ id: 'review-spec-biggest-unknown', decision: 'Answered: The person' }));
        });

        it('ignores a choice from a document with no review card', async () => {
            captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir))({ type: 'reviewChoice', field: 'mustnot', choice: 'keep', lineNum: 7, lineContent: 'x' });
            expect(updateSpecContext).not.toHaveBeenCalled();
        });

        it('writes nothing when the answer is cancelled, and puts the page back', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue(undefined);
            captureWrite(ctx());
            const d = deps(dir, 'spec', 'spec.md');
            await createMessageHandlers(dir, d)({ type: 'reviewChoice', field: 'unknown', choice: 'answer', lineNum: 6, lineContent: 'Who?' });
            expect(updateSpecContext).not.toHaveBeenCalled();
            expect(d.refreshContextIfDisplaying).toHaveBeenCalled();
        });
    });
});
