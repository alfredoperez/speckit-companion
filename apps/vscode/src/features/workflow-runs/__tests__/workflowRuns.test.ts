import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { answerRun, startRun, tellFailedRun, watchRunTerminals, withoutKeyboard } from '../runCommands';
import { gatesOf, inputsOf } from '../runDefinition';
import { readSpecRun } from '../specRuns';

let mockReady = () => undefined as void;
const ran: string[] = [];
const typed: string[] = [];
jest.mock('../../../core/utils/terminalUtils', () => ({ runInTerminal: jest.fn(async (_terminal, command: string, { stillWanted }: { stillWanted?: () => boolean }) => {
        mockReady();
        if (stillWanted && !stillWanted()) { throw new Error('moved on'); }
        ran.push(command);
        return {};
    }),
 }));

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
    mockReady = () => undefined;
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

it("finds Spec Kit's own run by the spec its step pointed at, never by a later one", () => {
    const pointer = path.join(root, '.specify', 'feature.json');
    run('aaa', { status: 'paused', current_step_id: 'review-spec', step_results: {} });
    const log = (at: string, event: string) => JSON.stringify({ event, step_id: 'specify', type: 'command', timestamp: at });
    fs.writeFileSync(path.join(root, '.specify', 'workflows', 'runs', 'aaa', 'log.jsonl'),
        [log('2026-01-01T00:00:00Z', 'step_started'), log('2026-01-01T00:10:00Z', 'step_completed')].join('\n'));
    fs.writeFileSync(pointer, JSON.stringify({ feature_directory: 'specs/001-a' }));
    fs.utimesSync(pointer, new Date(), new Date('2026-01-01T00:05:00Z'));
    expect(readSpecRun(root, spec())?.runId).toBe('aaa');
    fs.utimesSync(pointer, new Date(), new Date('2026-01-01T00:20:00Z'));
    expect(readSpecRun(root, spec())).toBeNull();
});

it('gives a review its input only when the run can put it to no other one', () => {
    const gate = (id: string) => ({ id, type: 'gate', verdict_input: 'ok' });
    const inputs = (steps: object[]) => gatesOf({ steps }).map(one => one.verdictInput);
    expect(inputs([{ id: 's', cases: { a: [gate('x')] }, default: [gate('y')] }])).toEqual(['ok', 'ok']);
    expect(inputs([gate('x'), { id: 's', then: [gate('y')] }])).toEqual([undefined, undefined]);
    expect(inputs([{ id: 'again', type: 'while', steps: [gate('x')] }])).toEqual([undefined]);
});

describe('answering it', () => {
    const told = vscode.window.showInformationMessage as jest.Mock;
    /** What the person is told, or nothing when the answer went out. */
    const answer = async (runId: string, step: string, choice?: string, stamp?: number) => {
        told.mockClear();
        await answerRun(root, spec(), { runId, step, choice, stamp });
        return told.mock.calls[0]?.[0];
    };
    const ELSEWHERE = expect.stringContaining('already answered, maybe in another window');

    it('answers a review through its own input, once', async () => {
        paused('aaa', 'review-spec');
        expect(await answer('aaa', 'review-plan', 'approve')).toEqual(ELSEWHERE);
        expect(await answer('aaa', 'review-spec', 'maybe')).toContain('was not given');
        expect(await answer('aaa', 'review-spec', 'approve')).toBeUndefined();
        await answer('aaa', 'review-spec', 'approve');
        expect(ran).toEqual(['specify workflow resume aaa --input "ok_spec=approve" < /dev/null']);
    });

    it('types a number at the prompt when two reviews read one input, so neither passes the other', async () => {
        paused('bbb', 'review-plan');
        await answer('bbb', 'review-plan', '$(id)');
        expect([ran, typed]).toEqual([['specify workflow resume bbb'], ['2']]);
    });

    it('gives nothing when the run moves on while the terminal starts, and can be pressed again', async () => {
        // Both steps' names are as long, so with one time the two files look the same.
        const pausedAtOnce = (step: string) => { paused('ddd', step); fs.utimesSync(path.join(root, '.specify/workflows/runs/ddd/state.json'), 1, 1); };
        pausedAtOnce('review-spec');
        mockReady = () => pausedAtOnce('review-plan');
        expect(await answer('ddd', 'review-spec', 'approve')).toEqual(ELSEWHERE);
        expect([ran, typed]).toEqual([[], []]);
        mockReady = () => undefined;
        expect(await answer('ddd', 'review-plan', 'approve')).toBeUndefined();
    });

    it('sends nothing when the run waits at the same review again, after another window turned it down', async () => {
        run('fff', { status: 'paused', current_step_id: 'review-spec', updated_at: '2026-01-01T00:01:00Z' });
        const shown = readSpecRun(root, spec())!;
        run('fff', { status: 'paused', current_step_id: 'review-spec', updated_at: '2026-01-01T00:02:00Z', n: 1 });
        expect(await answer('fff', 'review-spec', 'approve', shown.stamp)).toEqual(ELSEWHERE);
        expect(ran).toEqual([]);
        expect(await answer('fff', 'review-spec', 'approve', readSpecRun(root, spec())!.stamp)).toBeUndefined();
        expect(ran).toHaveLength(1);
    });

    it('types only into the terminal that very run asks in', async () => {
        const listen = vscode.window as unknown as Record<string, unknown>;
        const saved = { ...listen };
        let started: (event: unknown) => void = () => undefined;
        listen.onDidStartTerminalShellExecution = (heard: typeof started) => { started = heard; return { dispose: () => undefined }; };
        listen.onDidEndTerminalShellExecution = listen.onDidCloseTerminal = () => ({ dispose: () => undefined });
        watchRunTerminals();
        const terminal = { show: jest.fn(), sendText: (text: string) => typed.push(text) };
        started({ terminal, execution: { commandLine: { value: 'specify workflow resume other' } }, shellIntegration: { cwd: { fsPath: root } } });
        run('eee', { status: 'running', current_step_id: 'review-spec' }, { event: 'step_started', step_id: 'review-spec' });
        expect(await answer('eee', 'review-spec', 'reject')).toContain('was not given');
        started({ terminal, execution: { commandLine: { value: 'specify workflow resume eee' } }, shellIntegration: { cwd: { fsPath: root } } });
        expect(await answer('eee', 'review-spec', 'reject')).toBeUndefined();
        expect(typed).toEqual(['2']);
        Object.assign(listen, saved);
    });

    it('resumes a failed run', async () => {
        run('ccc', { status: 'failed', current_step_id: 'build', error: 'It broke' });
        expect(readSpecRun(root, spec())).toMatchObject({ state: 'failed', message: 'It broke' });
        expect(await answer('ccc', 'build')).toBeUndefined();
        expect(ran).toEqual(['specify workflow resume ccc < /dev/null']);
    });
});

describe('a run that failed before it wrote a spec', () => {
    const shown = vscode.window.showErrorMessage as jest.Mock;
    const failed = (id: string, more: object = {}) => run(id, { status: 'failed', current_step_id: 'specify', error: 'No key', step_results: {}, ...more });
    beforeEach(() => shown.mockReset());

    it('is told once, with a Resume that runs it again', async () => {
        failed('early');
        shown.mockResolvedValue('Resume');
        await tellFailedRun(root, 'early');
        await tellFailedRun(root, 'early');
        expect(shown.mock.calls).toEqual([['Mini failed at specify: No key', 'Resume']]);
        expect(ran).toEqual(['specify workflow resume early < /dev/null']);
    });

    it('says nothing for a run with a spec to show it on, a bug run, or one that did not fail', async () => {
        fs.mkdirSync(spec(), { recursive: true });
        fs.writeFileSync(path.join(spec(), 'spec.md'), '# A');
        failed('late', { step_results: { place: { output: { data: { dir: 'specs/001-a' } } } } });
        failed('bug', { workflow_id: 'bugfix' });
        failed('going', { status: 'running' });
        for (const id of ['late', 'bug', 'going', '../late']) { await tellFailedRun(root, id); }
        expect(shown).not.toHaveBeenCalled();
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
