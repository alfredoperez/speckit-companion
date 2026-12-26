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

        it('records a passed step as a check, and takes it back when the step fails', async () => {
            const written = captureWrite({ ...ctx(), verified: ['tests pass'] });
            await createMessageHandlers(dir, deps(dir))({ type: 'verifyResult', step: 1, result: 'pass', lineNum: 3 });
            const passed = written.get();
            expect(passed.verified).toContainEqual({ what: 'reload the board', result: 'passed by hand' });
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('the filter reset');
            const again = captureWrite(passed);
            await createMessageHandlers(dir, deps(dir))({ type: 'verifyResult', step: 1, result: 'fail', lineNum: 3 });
            expect(again.get().verified).not.toContainEqual(expect.objectContaining({ what: 'reload the board' }));
        });

        it('sends the failed steps, with what the person saw, to the assistant', async () => {
            const d = deps(dir);
            await createMessageHandlers(dir, d)({ type: 'fixFailedSteps' });
            expect(d.executeInTerminal).not.toHaveBeenCalled();
            fs.appendFileSync(path.join(dir, 'verify.md'), '\n## What did not work\n\n- **Step 1:** the filter reset\n');
            await createMessageHandlers(dir, d)({ type: 'fixFailedSteps' });
            expect(d.executeInTerminal).toHaveBeenCalledWith(expect.stringMatching(/Step 1: reload the board.*What happened: the filter reset/));
        });

        it('asks for the note on fail and writes it under a new heading', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('the filter reset');
            await createMessageHandlers(dir, deps(dir))({ type: 'verifyResult', step: 1, result: 'fail', lineNum: 3 });
            expect(vscode.window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: 'What did not work in step 1?' }));
            expect(read()).toContain('## What did not work\n\n- **Step 1:** the filter reset\n');
        });

        it('asks why on skip and writes the reason under Skipped', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('no board here');
            await createMessageHandlers(dir, deps(dir))({ type: 'verifyResult', step: 1, result: 'skip', lineNum: 3 });
            expect(vscode.window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: 'Why skip step 1?' }));
            expect(read()).toContain('## Skipped\n\n- **Step 1:** no board here\n');
            expect(read()).toContain('- [ ] **Do:** reload the board');
        });

        it.each(['fail', 'skip'] as const)('writes nothing when the %s note is cancelled, and puts the page back', async (result) => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue(undefined);
            const d = deps(dir);
            await createMessageHandlers(dir, d)({ type: 'verifyResult', step: 1, result, lineNum: 3 });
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
            await createMessageHandlers(dir, deps(dir, 'plan', 'plan.md'))({ type: 'pickOption', option: 'Z', lineNum: 1, lineContent: 'x' });
            expect(updateSpecContext).not.toHaveBeenCalled();
        });

        it('ignores a pick outside the plan', async () => {
            captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir, 'spec', 'spec.md'))({ type: 'pickOption', option: 'A', lineNum: 1, lineContent: 'x' });
            expect(updateSpecContext).not.toHaveBeenCalled();
        });

        it('sends the page again when there is no record to write to', async () => {
            captureWrite(null);
            const d = deps(dir, 'plan', 'plan.md');
            await createMessageHandlers(dir, d)({ type: 'pickOption', option: 'A', lineNum: 1, lineContent: 'x' });
            expect(updateSpecContext).not.toHaveBeenCalled();
            expect(d.sendContentUpdateMessage).toHaveBeenCalledWith(dir, 'plan');
        });
    });

    describe('reviewChoice', () => {
        const PLAN = ['# Plan', '', '## Review this first', '', '- **Decide:** URL or local storage.', '- **Must not break:** Deep links.', ''].join('\n');
        const SPEC = ['# Spec', '', '## Review this first', '', '- **Biggest unknown:** Who owns a filter?', ''].join('\n');

        beforeEach(() => {
            fs.writeFileSync(path.join(dir, 'plan.md'), PLAN);
            fs.writeFileSync(path.join(dir, 'spec.md'), SPEC);
        });

        it('records Keep as a decision under the document and field, and drops a pending comment on that row', async () => {
            const stored: any = ctx();
            stored.reviewComments = [{ id: 'review-plan-must-not-break-x', doc: 'plan', anchor: { heading: null, blockText: 'b', line: 6 }, comment: 'Overrule: no', status: 'pending', createdAt: '2026-12-01T00:00:00Z' }];
            const written = captureWrite(stored);
            await createMessageHandlers(dir, deps(dir, 'plan', 'plan.md'))({ type: 'reviewChoice', field: 'mustnot', choice: 'keep', lineNum: 6, lineContent: 'Deep links.' });
            expect(written.get().decisions).toEqual([expect.objectContaining({ id: 'review-plan-must-not-break', decision: 'Kept: Deep links.', by: 'you' })]);
            expect(written.get().reviewComments).toEqual([]);
            expect(vscode.window.showInputBox).not.toHaveBeenCalled();
        });

        it('turns Overrule into a pending review comment on the row line, with no decision', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('links change next sprint');
            const written = captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir, 'plan', 'plan.md'))({ type: 'reviewChoice', field: 'mustnot', choice: 'overrule', lineNum: 6, lineContent: 'Deep links.' });
            expect(vscode.window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: 'Why overrule this?' }));
            const [comment] = written.get().reviewComments;
            expect(comment).toEqual(expect.objectContaining({
                doc: 'plan',
                comment: 'Overrule: links change next sprint',
                status: 'pending',
                anchor: { heading: 'Review this first', blockText: '- **Must not break:** Deep links.', line: 6 },
            }));
            expect(comment.id.startsWith('review-plan-must-not-break-')).toBe(true);
            expect(written.get().decisions).toEqual([]);
        });

        it('turns Answer into a review comment that replaces the earlier pending one', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('The person');
            const stored: any = ctx();
            stored.reviewComments = [{ id: 'review-spec-biggest-unknown-old', doc: 'spec', anchor: { heading: null, blockText: 'b', line: 5 }, comment: 'Answer: the board', status: 'pending', createdAt: '2026-12-01T00:00:00Z' }];
            const written = captureWrite(stored);
            await createMessageHandlers(dir, deps(dir, 'spec', 'spec.md'))({ type: 'reviewChoice', field: 'unknown', choice: 'answer', lineNum: 5, lineContent: 'Who owns a filter?' });
            expect(written.get().reviewComments).toEqual([expect.objectContaining({ comment: 'Answer: The person', anchor: expect.objectContaining({ blockText: '- **Biggest unknown:** Who owns a filter?', line: 5 }) })]);
        });

        it('writes nothing when the text is cancelled, and puts the page back', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue(undefined);
            captureWrite(ctx());
            const d = deps(dir, 'spec', 'spec.md');
            await createMessageHandlers(dir, d)({ type: 'reviewChoice', field: 'unknown', choice: 'answer', lineNum: 5, lineContent: 'Who?' });
            expect(updateSpecContext).not.toHaveBeenCalled();
            expect(d.refreshContextIfDisplaying).toHaveBeenCalled();
        });

        it('writes nothing when the row line is gone', async () => {
            (vscode.window.showInputBox as jest.Mock).mockResolvedValue('why');
            captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir, 'plan', 'plan.md'))({ type: 'reviewChoice', field: 'mustnot', choice: 'overrule', lineNum: 99, lineContent: 'x' });
            expect(updateSpecContext).not.toHaveBeenCalled();
        });

        it('ignores a choice from a document with no review card', async () => {
            captureWrite(ctx());
            await createMessageHandlers(dir, deps(dir))({ type: 'reviewChoice', field: 'mustnot', choice: 'keep', lineNum: 6, lineContent: 'x' });
            expect(updateSpecContext).not.toHaveBeenCalled();
        });
    });
});
