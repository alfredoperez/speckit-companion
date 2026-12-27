import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { isSettledStatus, type HistoryEntry, type SpecContext } from '../../../core/types/specContext';
import { runInTerminal } from '../../../core/utils/terminalUtils';
import { watchStepDispatch } from '../dispatchFailure';
import { noteSpecDispatch } from '../specAssistant';
import { startStep } from '../stepLifecycle';
import { register, track, _resetForTests } from '../terminalStepTracker';
import { getFooterActions } from '../../spec-viewer/footerActions';
import { deriveStepHistory } from '../stepHistoryDerivation';
import { FooterActionIds, Timing } from '../../../core/constants';

const mock = vscode as unknown as {
    createMockTerminal: (o?: { name?: string; shellIntegration?: boolean }) => any;
    __fireShellExecutionEnd: (terminal: unknown, execution: unknown, exitCode: number | undefined) => void;
    __fireCloseTerminal: (terminal: unknown) => void;
};
const showErrorMessage = vscode.window.showErrorMessage as jest.Mock;

const at = (minute: number) => `2026-09-30T10:${String(minute).padStart(2, '0')}:00.000Z`;
const boundary = (step: HistoryEntry['step'], kind: 'start' | 'complete', minute: number): HistoryEntry =>
    ({ step, substep: null, kind, by: 'extension', at: at(minute) });

let specDir: string;

function writeRecord(ctx: Partial<SpecContext>): void {
    const full: SpecContext = { workflow: 'speckit', specName: 'Login', branch: 'main', currentStep: 'specify', status: 'draft', history: [], ...ctx };
    fs.writeFileSync(path.join(specDir, '.spec-context.json'), JSON.stringify(full, null, 2));
}

function readRecord(): SpecContext {
    return JSON.parse(fs.readFileSync(path.join(specDir, '.spec-context.json'), 'utf8'));
}

async function settle(): Promise<void> {
    for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve));
}

/** Resolves when the background report shows its error, which is after it has finished writing the record. */
function nextErrorShown(): Promise<void> {
    return new Promise(resolve => {
        showErrorMessage.mockImplementationOnce(() => {
            resolve();
            return Promise.resolve(undefined);
        });
    });
}

/** The viewer's approve path from a settled specify: watch, start plan, run its command. Returns the report's settlement. */
async function approvePlan(terminal: any): Promise<{ reported: Promise<void> }> {
    const watch = watchStepDispatch({ specDir, step: 'plan', fromStep: 'specify' });
    await startStep(specDir, 'plan', 'extension');
    watch.started();
    await runInTerminal(terminal, 'claude "/speckit-plan specs/012-login"');
    return { reported: watch.attach(terminal) };
}

beforeEach(() => {
    specDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dispatch-failure-'));
    showErrorMessage.mockReset();
});

afterEach(() => {
    fs.rmSync(specDir, { recursive: true, force: true });
});

describe('a step whose command fails before the run records anything', () => {
    beforeEach(() => {
        writeRecord({ currentStep: 'specify', status: 'specified', history: [boundary('specify', 'start', 0), boundary('specify', 'complete', 5)] });
    });

    it('stops showing the step as running, without recording it complete', async () => {
        const terminal = mock.createMockTerminal({ name: 'SpecKit - Claude Code' });
        const { reported } = await approvePlan(terminal);
        expect(readRecord().status).toBe('planning');

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        const ctx = readRecord();
        expect(ctx.status).toBe('specified');
        expect(ctx.currentStep).toBe('specify');
        expect(ctx.history.some(e => e.step === 'plan' && e.kind === 'complete')).toBe(false);
        // A settled status is the gate the viewer's in-flight check reads first; the rolled-back attempt derives no plan entry, so no timer or lock.
        expect(isSettledStatus(ctx.status)).toBe(true);
        expect(deriveStepHistory(ctx.history, ctx.currentStep, ctx.status).plan).toBeUndefined();
    });

    it('puts back the assistant the spec had, since the new one never ran', async () => {
        writeRecord({ ...readRecord(), assistant: 'codex' });
        const terminal = mock.createMockTerminal({ name: 'SpecKit - Claude Code' });
        const { reported } = await approvePlan(terminal);
        noteSpecDispatch(specDir, terminal, 'claude');
        const named = async (name: string) => { for (let i = 0; i < 100 && readRecord().assistant !== name; i++) await new Promise(resolve => setTimeout(resolve, 10)); };
        await named('claude');
        expect(readRecord().assistant).toBe('claude');

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;
        await named('codex');
        expect(readRecord()).toMatchObject({ assistant: 'codex', status: 'specified' });
    });

    it('keeps the dispatch start, because history only grows', async () => {
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        const before = readRecord().history;

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 1);
        await reported;

        const after = readRecord().history;
        expect(after.slice(0, before.length)).toEqual(before);
        expect(after.filter(e => e.step === 'plan')).toEqual([expect.objectContaining({ kind: 'start' })]);
    });

    it('offers the step forward again, so the user can retry', async () => {
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        const ctx = readRecord();
        const ids = getFooterActions(ctx, ctx.currentStep).map(a => a.id);
        expect(ids).toContain(FooterActionIds.APPROVE);
    });

    it('tells the user plainly that the command did not run, naming the terminal and the exit code', async () => {
        const terminal = mock.createMockTerminal({ name: 'SpecKit - Claude Code' });
        const { reported } = await approvePlan(terminal);
        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        expect(showErrorMessage).toHaveBeenCalledTimes(1);
        const [message, action] = showErrorMessage.mock.calls[0];
        expect(message).toContain('Plan did not run');
        expect(message).toContain('"SpecKit - Claude Code" terminal');
        expect(message).toContain('exited with code 127');
        expect(action).toBe('Show Terminal');
    });

    it('shows the terminal when the user asks to see it', async () => {
        showErrorMessage.mockResolvedValueOnce('Show Terminal');
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        terminal.show.mockClear();
        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;
        expect(terminal.show).toHaveBeenCalled();
    });

    it('records nothing when the failed terminal is later closed', async () => {
        _resetForTests();
        register({} as vscode.ExtensionContext);
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        track(terminal, specDir, 'plan');
        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;
        const afterFailure = readRecord().history.length;

        mock.__fireCloseTerminal(terminal);
        await settle();

        expect(readRecord().history).toHaveLength(afterFailure);
        expect(readRecord().history.some(e => e.step === 'plan' && e.kind === 'complete')).toBe(false);
    });
});

describe('a step whose command runs', () => {
    beforeEach(() => {
        writeRecord({ currentStep: 'specify', status: 'specified', history: [boundary('specify', 'start', 0), boundary('specify', 'complete', 5)] });
    });

    it('leaves the running state alone when the command exits cleanly', async () => {
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        const before = readRecord();

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 0);
        await reported;

        expect(readRecord()).toEqual(before);
        expect(showErrorMessage).not.toHaveBeenCalled();
    });

    it('leaves the record alone when the run had already recorded something before a non-zero exit', async () => {
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        const ctx = readRecord();
        writeRecord({ ...ctx, history: [...ctx.history, { step: 'plan', substep: 'research', kind: 'start', by: 'ai', at: at(9) }] });
        const recorded = readRecord();

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 130);
        await reported;

        expect(readRecord()).toEqual(recorded);
        expect(showErrorMessage).not.toHaveBeenCalled();
    });

    it('watches nothing when the user clicked Run and the command was typed without shell integration', async () => {
        jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
        try {
            const terminal = mock.createMockTerminal({ shellIntegration: false });
            const watch = watchStepDispatch({ specDir, step: 'plan', fromStep: 'specify' });
            await startStep(specDir, 'plan', 'extension');
            watch.started();
            const pending = runInTerminal(terminal, 'claude');
            await jest.advanceTimersByTimeAsync(120_000);
            const { command } = (vscode.window.createStatusBarItem as jest.Mock).mock.results.at(-1)!.value;
            (vscode.commands.registerCommand as jest.Mock).mock.calls.find(([id]) => id === command)![1]();
            await pending;
            await watch.attach(terminal);
        } finally {
            jest.useRealTimers();
        }
        await settle();
        expect(readRecord().status).toBe('planning');
        expect(showErrorMessage).not.toHaveBeenCalled();
    });
});

describe('a step whose command is not installed where it would run', () => {
    beforeEach(() => writeRecord({ currentStep: 'specify', status: 'specified', history: [boundary('specify', 'start', 0), boundary('specify', 'complete', 5)] }));

    it('is not left running, since nothing was sent', async () => {
        const watch = watchStepDispatch({ specDir, step: 'plan', fromStep: 'specify' });
        await startStep(specDir, 'plan', 'extension');
        watch.started();
        await watch.run(async () => null);
        expect(readRecord()).toMatchObject({ status: 'specified', currentStep: 'specify' });
    });
});

describe('re-running the step the run is on', () => {
    it('returns the step to the status it had, adding no history', async () => {
        writeRecord({
            currentStep: 'plan',
            status: 'planned',
            history: [boundary('specify', 'start', 0), boundary('specify', 'complete', 5), boundary('plan', 'start', 6), boundary('plan', 'complete', 20)],
        });
        const before = readRecord().history;
        const terminal = mock.createMockTerminal();

        const watch = watchStepDispatch({ specDir, step: 'plan' });
        await startStep(specDir, 'plan', 'extension');
        watch.started();
        expect(readRecord().status).toBe('planning');
        await runInTerminal(terminal, 'claude "/speckit-plan"');
        const reported = watch.attach(terminal);

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        const ctx = readRecord();
        expect(ctx.status).toBe('planned');
        expect(ctx.currentStep).toBe('plan');
        expect(ctx.history).toEqual(before);
    });
});

describe('a spec with no run record before the dispatch', () => {
    it('falls back to the step the click left, settled', async () => {
        const terminal = mock.createMockTerminal();
        const watch = watchStepDispatch({ specDir, step: 'plan', fromStep: 'specify' });
        await startStep(specDir, 'plan', 'extension');
        watch.started();
        await runInTerminal(terminal, 'claude');
        const reported = watch.attach(terminal);

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        const ctx = readRecord();
        expect(ctx.status).toBe('specified');
        expect(ctx.currentStep).toBe('specify');
        // A settled status is the gate the viewer's in-flight check reads first; the rolled-back attempt derives no plan entry, so no timer or lock.
        expect(isSettledStatus(ctx.status)).toBe(true);
        expect(deriveStepHistory(ctx.history, ctx.currentStep, ctx.status).plan).toBeUndefined();
    });
});

describe('limits on what counts as a command that never ran', () => {
    beforeEach(() => {
        writeRecord({ currentStep: 'specify', status: 'specified', history: [boundary('specify', 'start', 0), boundary('specify', 'complete', 5)] });
    });

    it('leaves the step alone when an interactive session exits with an error long after it started', async () => {
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        const later = Date.now() + Timing.dispatchFailureWindowMs + 1000;
        const now = jest.spyOn(Date, 'now').mockReturnValue(later);
        try {
            mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 130);
            await reported;
        } finally {
            now.mockRestore();
        }
        expect(readRecord().status).toBe('planning');
        expect(showErrorMessage).not.toHaveBeenCalled();
    });

    it('puts the run back when the dispatch itself throws, and lets the error through', async () => {
        const watch = watchStepDispatch({ specDir, step: 'plan', fromStep: 'specify' });
        await startStep(specDir, 'plan', 'extension');
        watch.started();

        await expect(watch.run(() => Promise.reject(new Error('Codex CLI is not installed')))).rejects.toThrow('not installed');

        const ctx = readRecord();
        expect(ctx.status).toBe('specified');
        expect(ctx.currentStep).toBe('specify');
    });

    it('puts the run back when its terminal is closed while the shell still holds the command', async () => {
        const terminal = mock.createMockTerminal({ name: 'SpecKit - Plan', shellIntegration: false });
        const watch = watchStepDispatch({ specDir, step: 'plan', fromStep: 'specify' });
        await startStep(specDir, 'plan', 'extension');
        watch.started();

        const dispatched = watch.run(async () => {
            await runInTerminal(terminal, 'claude "/speckit-plan specs/012-login"');
            return terminal;
        });
        await settle();
        mock.__fireCloseTerminal(terminal);

        await expect(dispatched).rejects.toThrow('closed before its command ran');
        expect(terminal.__typed()).toEqual([]);
        expect(readRecord().status).toBe('specified');
        expect(readRecord().currentStep).toBe('specify');
    });

    it('still puts the run back when the command fails right after a long wait for the user to answer the shell', async () => {
        const terminal = mock.createMockTerminal({ shellIntegration: false });
        const shown = nextErrorShown();
        const watch = watchStepDispatch({ specDir, step: 'plan', fromStep: 'specify' });
        await startStep(specDir, 'plan', 'extension');
        watch.started();
        const dispatched = watch.run(async () => {
            await runInTerminal(terminal, 'laude');
            return terminal;
        });
        await settle();

        const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 5 * 60_000);
        try {
            terminal.__activateShellIntegration();
            await dispatched;
            mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
            await shown;
        } finally {
            now.mockRestore();
        }

        expect(readRecord().status).toBe('specified');
        expect(showErrorMessage.mock.calls[0][0]).toContain('did not run');
    });

    it('watches the terminal a successful dispatch returns', async () => {
        const terminal = mock.createMockTerminal();
        const shown = nextErrorShown();
        const watch = watchStepDispatch({ specDir, step: 'plan', label: 'Plan it', fromStep: 'specify' });
        await startStep(specDir, 'plan', 'extension');
        watch.started();
        const returned = await watch.run(async () => {
            await runInTerminal(terminal, 'laude');
            return terminal;
        });
        expect(returned).toBe(terminal);

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await shown;

        expect(readRecord().status).toBe('specified');
        expect(showErrorMessage.mock.calls[0][0]).toContain('Plan it did not run');
    });
});

describe('a project-added step whose command never runs', () => {
    it('is put back without an earlier completion, so it gains no duration and plan can move forward again', async () => {
        writeRecord({ currentStep: 'plan', status: 'planned', history: [boundary('plan', 'start', 0), boundary('plan', 'complete', 5)] });
        const terminal = mock.createMockTerminal();
        const watch = watchStepDispatch({ specDir, step: 'review' });
        const ctx = readRecord();
        writeRecord({ ...ctx, currentStep: 'review' as never, history: [...ctx.history, { step: 'review' as never, substep: null, kind: 'start', by: 'extension', at: at(6) }] });
        watch.started();
        await runInTerminal(terminal, 'claude');
        const reported = watch.attach(terminal);

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        const after = readRecord();
        expect(after.currentStep).toBe('plan');
        expect(after.status).toBe('planned');
        expect(after.history).toHaveLength(3);
        const review = deriveStepHistory(after.history, after.currentStep, after.status).review;
        expect(review?.completedAt).toBe(review?.startedAt);
        expect(getFooterActions(after, after.currentStep).map(a => a.id)).toContain(FooterActionIds.APPROVE);
    });
});

describe('a first dispatch with no record and no step to fall back to', () => {
    it('still tells the user the command did not run', async () => {
        const terminal = mock.createMockTerminal();
        const watch = watchStepDispatch({ specDir, step: 'specify' });
        await startStep(specDir, 'specify', 'extension');
        watch.started();
        await runInTerminal(terminal, 'laude');
        const reported = watch.attach(terminal);

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        expect(showErrorMessage.mock.calls[0][0]).toContain('Specify did not run');
        expect(showErrorMessage.mock.calls[0][0]).not.toContain('no longer shown as running');
    });
});

describe('a record that disappeared while the command ran', () => {
    it('is not recreated', async () => {
        writeRecord({ currentStep: 'specify', status: 'specified', history: [boundary('specify', 'start', 0), boundary('specify', 'complete', 5)] });
        const terminal = mock.createMockTerminal();
        const { reported } = await approvePlan(terminal);
        fs.rmSync(path.join(specDir, '.spec-context.json'));

        mock.__fireShellExecutionEnd(terminal, terminal.executions[0], 127);
        await reported;

        expect(fs.existsSync(path.join(specDir, '.spec-context.json'))).toBe(false);
    });
});
