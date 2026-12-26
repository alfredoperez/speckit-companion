import * as vscode from 'vscode';
import { SetupRunner } from '../../../src/features/pipeline-builder/setupRunner';
import { __fireShellExecutionEnd, createMockTerminal } from '../../__mocks__/vscode';

const request = { kind: 'preset', id: 'lean', verb: 'add' } as const;

async function start(options: { shellIntegration?: boolean } = {}) {
    const terminal = createMockTerminal(options);
    (vscode.window.createTerminal as jest.Mock).mockReturnValue(terminal);
    const runner = new SetupRunner('/project');
    let there = false;
    const running = runner.run(request, 'Lean', 'specify preset add lean', () => there);
    const end = async (code: number | undefined, took: boolean) => {
        there = took;
        for (let i = 0; i < 5; i++) { await Promise.resolve(); }
        __fireShellExecutionEnd(terminal, terminal.executions[0], code);
        await running;
    };
    return { runner, terminal, end, land: () => { there = true; } };
}

describe('one Project setup change at a time', () => {
    it('is over when the command ends and the files show it', async () => {
        const { runner, end } = await start();
        expect(runner.busy).toBe(true);
        await runner.run({ ...request, id: 'other' }, 'Other', 'specify preset add other', () => true);
        expect(runner.change?.id).toBe('lean');
        await end(0, true);
        expect(runner.change).toBeNull();
    });

    it('says a failed command failed, and one that ended well without a change changed nothing', async () => {
        const failed = await start();
        await failed.end(1, false);
        expect(failed.runner.change?.state).toBe('failed');
        const refused = await start();
        await refused.end(0, false);
        expect(refused.runner.change?.state).toBe('unchanged');
    });

    it('keeps the turn of a command that still runs, whatever is pressed', async () => {
        const { runner, terminal, end } = await start();
        for (let i = 0; i < 5; i++) { await Promise.resolve(); }
        runner.clear();
        await runner.run({ ...request, id: 'other' }, 'Other', 'specify preset add other', () => true);
        expect(terminal.__commands()).toEqual(['specify preset add lean']);
        await end(0, true);
        expect(runner.busy).toBe(false);
    });

    it('reads the files when the terminal reports nothing', async () => {
        jest.useFakeTimers();
        const shell = vscode.env.shell;
        Object.assign(vscode.env, { shell: '/bin/sh' });
        try {
            const { runner, land } = await start({ shellIntegration: false });
            runner.settle();
            expect(runner.busy).toBe(true);
            await jest.advanceTimersByTimeAsync(2 * 60 * 1000);
            expect(runner.change).toMatchObject({ state: 'slow', blind: true });
            land();
            runner.settle();
            expect(runner.change).toBeNull();
        } finally { Object.assign(vscode.env, { shell }); jest.useRealTimers(); }
    });
});
