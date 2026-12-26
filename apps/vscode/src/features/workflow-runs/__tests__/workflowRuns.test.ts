import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { answerRun, startRun, withoutKeyboard } from '../runCommands';
import { inputsOf } from '../runDefinition';
import { readSpecRun } from '../specRuns';

const ran: string[] = [];
const typed: string[] = [];
jest.mock('../../../core/utils/terminalUtils', () => ({ runInTerminal: jest.fn(async (_terminal, command: string) => { ran.push(command); return {}; }) }));

let root: string;
const spec = () => path.join(root, 'specs', '001-a');
const DEFINITION = {
    workflow: { id: 'mini', name: 'Mini' },
    inputs: { spec: { type: 'string', required: true }, size: { enum: ['s', 'm'], default: 's' }, ok_spec: {}, ok_both: {} },
    steps: [{ id: 'one', type: 'if', then: [
        { id: 'review-spec', type: 'gate', message: 'Look at {{ x }}', options: ['approve', 'reject'], verdict_input: 'ok_spec' },
        { id: 'review-plan', type: 'gate', message: 'Look at the plan.', options: ['approve', '$(id)'], verdict_input: 'ok_both' },
        { id: 'review-code', type: 'gate', message: 'Look at the code.', options: ['approve', 'reject'], verdict_input: 'ok_both' },
    ] }],
};
const run = (id: string, state: object, log: object = {}) => {
    const folder = path.join(root, '.specify', 'workflows', 'runs', id);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'workflow.yml'), JSON.stringify(DEFINITION));
    fs.writeFileSync(path.join(folder, 'log.jsonl'), `${JSON.stringify(log)}\n`);
    fs.writeFileSync(path.join(folder, 'state.json'), JSON.stringify({
        workflow_id: 'mini', created_at: '2026-01-01T00:00:00Z', updated_at: new Date().toISOString(),
        step_results: { place: { output: { data: { dir: 'specs/001-a' } } } }, ...state,
    }));
};
const paused = (id: string, step: string, output: object = {}) => run(id, {
    status: 'paused', current_step_id: step,
    step_results: { place: { output: { data: { dir: 'specs/001-a' } } }, [step]: { output } },
});

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'runs-'));
    ran.length = 0;
    typed.length = 0;
    (vscode.window.createTerminal as jest.Mock).mockReturnValue({ show: jest.fn(), sendText: (text: string) => typed.push(text) });
    (vscode.env as { shell?: string }).shell = '/bin/zsh';
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('the run a spec waits on', () => {
    it("is the newest one of that spec, with the review's own words and answers", () => {
        paused('aaa', 'review-spec', { message: 'Look at it', choice: 'reject' });
        expect(readSpecRun(root, spec())).toMatchObject({
            runId: 'aaa', workflow: 'Mini', step: 'review-spec', state: 'review', message: 'Look at it', choices: ['approve', 'reject'], rejected: true,
        });
        expect(readSpecRun(root, path.join(root, 'specs', '002-b'))).toBeNull();
        run('bbb', { status: 'completed', current_step_id: 'x', created_at: '2026-01-02T00:00:00Z' });
        expect(readSpecRun(root, spec())).toBeNull();
    });

    it('is one that asks in a terminal only while nothing followed the question', () => {
        const state = { status: 'running', current_step_id: 'review-spec' };
        run('aaa', state, { event: 'step_started', step_id: 'review-spec' });
        expect(readSpecRun(root, spec())).toMatchObject({ asking: true, message: '' });
        run('aaa', { ...state, status: 'running', n: 1 }, { event: 'step_completed', step_id: 'review-spec' });
        expect(readSpecRun(root, spec())).toBeNull();
    });
});

describe('answering it', () => {
    const answer = (runId: string, step: string, choice?: string) => answerRun(root, spec(), { runId, step, choice });

    it('answers a review through its own input, once', async () => {
        paused('aaa', 'review-spec');
        expect(await answer('aaa', 'review-plan', 'approve')).toBe(false);
        expect(await answer('aaa', 'review-spec', 'maybe')).toBe(false);
        expect(await answer('aaa', 'review-spec', 'approve')).toBe(true);
        await answer('aaa', 'review-spec', 'approve');
        expect(ran).toEqual(['specify workflow resume aaa --input "ok_spec=approve" < /dev/null']);
    });

    it('types a number at the prompt when two reviews read one input, so neither passes the other', async () => {
        paused('bbb', 'review-plan');
        await answer('bbb', 'review-plan', '$(id)');
        expect([ran, typed]).toEqual([['specify workflow resume bbb'], ['2']]);
    });

    it('resumes a failed run', async () => {
        run('ccc', { status: 'failed', current_step_id: 'build', error: 'It broke' });
        expect(readSpecRun(root, spec())).toMatchObject({ state: 'failed', message: 'It broke' });
        expect(await answer('ccc', 'build')).toBe(true);
        expect(ran).toEqual(['specify workflow resume ccc < /dev/null']);
    });
});

describe('starting one', () => {
    const start = (values: object) => startRun(
        { globalStorageUri: { fsPath: root } } as unknown as vscode.ExtensionContext, root, 'mini', values as Record<string, unknown>);
    beforeEach(() => {
        fs.mkdirSync(path.join(root, '.specify', 'workflows', 'mini'), { recursive: true });
        fs.writeFileSync(path.join(root, '.specify', 'workflows', 'mini', 'workflow.yml'), JSON.stringify(DEFINITION));
    });

    it('asks for everything but the answers to its reviews', () => {
        expect(inputsOf(DEFINITION).map(input => input.name)).toEqual(['spec', 'size']);
    });

    it('never puts typed text in the command itself', async () => {
        await start({ spec: 'say "hi" $(id)', size: 's', ok_spec: 'approve' });
        expect(ran[0]).toMatch(/^specify workflow run mini --input "spec=\$\(cat ".*run-spec-\d+\.md"\)" < \/dev\/null$/);
        await expect(start({ spec: 'x', size: 'xl' })).rejects.toThrow('takes one of');
        await expect(start({ spec: ' ' })).rejects.toThrow('Fill in spec');
        (vscode.env as { shell?: string }).shell = '/bin/cmd.exe';
        await expect(start({ spec: '50%' })).rejects.toThrow('Command Prompt');
    });

    it('takes the keyboard away in each shell', () => {
        expect([withoutKeyboard('x', 'powershell'), withoutKeyboard('x', 'cmd')]).toEqual(['$null | x', 'x < NUL']);
    });
});
