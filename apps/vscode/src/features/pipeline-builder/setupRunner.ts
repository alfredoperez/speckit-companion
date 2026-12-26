// Runs one Project setup change at a time in a terminal, and says how it went.
import { exec } from 'child_process';
import { promisify } from 'util';
import * as vscode from 'vscode';
import { CLI_WORD, SETUP_KINDS, SetupChange, SetupKind, SetupRequest, asksInTerminal, changeRuns } from '../../protocol/setup';
import { runInTerminal } from '../../core/utils/terminalUtils';

const execAsync = promisify(exec);

/** The kinds this `specify` has no command for. One that does not answer in time counts as there. */
export async function missingCommands(): Promise<SetupKind[]> {
    const answers = await Promise.all(SETUP_KINDS.map(kind => execAsync(`specify ${CLI_WORD[kind]} --help`, { timeout: 8000 })
        .then(() => [], (error: { code?: unknown; killed?: boolean }) => (error.code === 2 && !error.killed ? [kind] : []))));
    return answers.flat();
}

const SLOW_MS = 2 * 60 * 1000;

export class SetupRunner {
    change: SetupChange | null = null;
    /** Told after every step of a change, by the board that shows this project now. */
    onChange: () => void = () => undefined;
    private terminal: vscode.Terminal | undefined;
    private took: () => boolean = () => false;
    private done: () => void = () => undefined;
    private turn = 0;
    private slow: ReturnType<typeof setTimeout> | undefined;

    constructor(private readonly root: string) {}

    get busy(): boolean { return changeRuns(this.change); }

    /** `took` answers from the project's files whether the change is there; `done` runs once it is. */
    async run(
        request: SetupRequest, name: string, command: string, took: () => boolean, priority?: number,
        done: () => void = () => undefined,
    ): Promise<void> {
        if (this.busy) { return; }
        const change: SetupChange = { ...request, name, state: 'running', ...(priority && { priority }) };
        const turn = ++this.turn;
        const finish = (state: 'failed' | 'unchanged' | null) => { if (turn === this.turn) { this.finish(state); } };
        this.took = took;
        this.done = done;
        this.set(change);
        clearTimeout(this.slow);
        this.slow = setTimeout(() => {
            if (turn === this.turn && this.change?.state === 'running') { this.set({ ...this.change, state: 'slow' }); }
        }, SLOW_MS);
        try {
            if (!this.terminal || this.terminal.exitStatus) {
                this.terminal = vscode.window.createTerminal({ name: 'Spec Kit setup', cwd: this.root });
            }
            this.terminal.show(!asksInTerminal(request));
            const run = await runInTerminal(this.terminal, command);
            // Without shell integration nothing says when it ends, so `settle` answers from the files.
            if (!run.ended) {
                if (turn === this.turn && this.change) { this.set({ ...this.change, blind: true }); }
                return;
            }
            const code = await run.ended;
            // An answer of No in the terminal ends well and changes nothing.
            finish(code ? 'failed' : took() ? null : code === 0 ? 'unchanged' : 'failed');
        } catch {
            finish(took() ? null : 'failed');
        }
    }

    /** The project's files moved: a change whose terminal reports nothing is over once it is there. */
    settle(): void {
        if (this.busy && this.change?.blind && this.took()) { this.finish(null); }
    }

    /** Puts away a change that failed, or stops waiting for one nothing reports on. A command known to run keeps its turn. */
    clear(): void {
        if (this.busy) {
            if (!this.change?.blind) { return; }
            // It may still be at work or asking there, so the next change gets a terminal of its own.
            this.terminal = undefined;
        }
        this.turn += 1;
        clearTimeout(this.slow);
        this.set(null);
    }

    showTerminal(): void { this.terminal?.show(); }

    private finish(state: 'failed' | 'unchanged' | null): void {
        if (!this.busy) { return; }
        clearTimeout(this.slow);
        if (!state) { this.done(); }
        this.set(state && this.change ? { ...this.change, state } : null);
    }

    private set(change: SetupChange | null): void {
        this.change = change;
        this.onChange();
    }
}

const runners = new Map<string, SetupRunner>();

/** One runner a project, so a change survives showing another project and coming back. */
export function setupRunner(root: string): SetupRunner {
    const runner = runners.get(root) ?? new SetupRunner(root);
    runners.set(root, runner);
    return runner;
}
