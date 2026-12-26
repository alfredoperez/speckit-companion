// Starts a workflow run, and answers the reviews it stops at.
import * as path from 'path';
import * as vscode from 'vscode';
import { Shell, detectShell, formatPromptFileSubstitution } from '../../core/utils/shellDetection';
import { createTempFile } from '../../core/utils/tempFileUtils';
import { runInTerminal } from '../../core/utils/terminalUtils';
import { SETUP_ID_PATTERN } from '../../protocol/setup';
import { inputsOf, readDefinition } from './runDefinition';
import { SpecRun, readSpecRun } from './specRuns';

/** Means the same to every shell between double quotes. */
const PLAIN = /^[\w .,:/@+=-]*$/;

/** With no keyboard attached, a review pauses the run instead of asking in the terminal. */
export function withoutKeyboard(command: string, shell: Shell): string {
    return shell === 'powershell' ? `$null | ${command}` : `${command} < ${shell === 'cmd' ? 'NUL' : '/dev/null'}`;
}
const HAS_NO_KEYBOARD = /^\$null \| |< (?:NUL|\/dev\/null)$/;

/** How long `specify workflow run` takes at most to write its run down. */
const FIRST_WRITE_MS = 15_000;

interface Asking { folder: string; startedAt: number; runId?: string }
const asking = new Map<vscode.Terminal, Asking>();

/** Remembers which terminals run a workflow that can ask there, so an answer pressed in the viewer finds it. */
export function watchRunTerminals(): vscode.Disposable[] {
    if (typeof vscode.window.onDidStartTerminalShellExecution !== 'function') { return []; }
    return [
        vscode.window.onDidStartTerminalShellExecution(({ terminal, execution, shellIntegration }) => {
            const line = execution.commandLine.value.trim();
            const command = /\bspecify workflow (run|resume) +(\S+)/.exec(line);
            if (command && !HAS_NO_KEYBOARD.test(line)) {
                asking.set(terminal, {
                    folder: shellIntegration.cwd?.fsPath ?? '', startedAt: Date.now(), ...(command[1] === 'resume' && { runId: command[2] }),
                });
            }
        }),
        vscode.window.onDidEndTerminalShellExecution(({ terminal }) => { asking.delete(terminal); }),
        vscode.window.onDidCloseTerminal(terminal => { asking.delete(terminal); }),
    ];
}

/** The terminal of this window that this very run asks in; none when it can't be told for sure. */
export function askingTerminal(root: string, run: Pick<SpecRun, 'runId' | 'createdAt'>): vscode.Terminal | undefined {
    const found = [...asking].filter(([, { folder, startedAt, runId }]) => folder === root && (runId !== undefined
        ? runId === run.runId : run.createdAt >= startedAt - 1000 && run.createdAt - startedAt < FIRST_WRITE_MS));
    return found.length === 1 ? found[0][0] : undefined;
}

async function runHere(root: string, command: string, stillWanted?: () => boolean): Promise<vscode.Terminal> {
    const terminal = vscode.window.createTerminal({ name: 'Spec Kit run', cwd: root });
    terminal.show(true);
    await runInTerminal(terminal, command, { stillWanted });
    return terminal;
}

/** What the file has to hold for the shell to hand the text over whole. */
function forFile(value: string, shell: Shell): string {
    if (shell !== 'powershell') { return value; }
    // Windows PowerShell 5.1 leaves quotes bare when it starts a program, and reads a file as UTF-8 only by its mark.
    const old = !/pwsh(?:\.exe)?$/i.test(vscode.env.shell ?? '');
    return `\ufeff${old ? value.replace(/(\\*)("|$)/g, (_all, slashes: string, quote: string) => slashes + slashes + (quote && '\\"')) : value}`;
}

/** Starts an installed workflow with what the form holds. Throws what the person has to change. */
export async function startRun(
    context: vscode.ExtensionContext, root: string, id: string, values: Record<string, unknown>,
): Promise<void> {
    const definition = SETUP_ID_PATTERN.test(id) ? readDefinition(path.join(root, '.specify', 'workflows', id, 'workflow.yml')) : null;
    if (!definition) { throw new Error('That workflow file could not be read.'); }
    const shell = detectShell();
    const flags: string[] = [];
    for (const input of inputsOf(definition)) {
        const value = typeof values[input.name] === 'string' ? (values[input.name] as string).trim() : input.initial;
        if (input.required && !value) { throw new Error(`Fill in ${input.name} first.`); }
        if (value === input.initial) { continue; }
        if (input.choices && !input.choices.includes(value)) { throw new Error(`${input.name} takes one of ${input.choices.join(', ')}.`); }
        if (PLAIN.test(value)) { flags.push(`--input "${input.name}=${value}"`); continue; }
        if (shell === 'cmd') { throw new Error('Command Prompt can only take plain letters, numbers and simple punctuation here. Make PowerShell the default terminal, or write it more simply.'); }
        // The shell reads the text from a file, so nothing in it is ever part of the command.
        const file = await createTempFile(context, forFile(value, shell), `run-${input.name}`, true);
        flags.push(`--input "${input.name}=${formatPromptFileSubstitution(shell, file)}"`);
    }
    await runHere(root, withoutKeyboard(['specify workflow run', id, ...flags].join(' '), shell));
}

const LEFT_KEY = 'speckit.leftWorkflowRuns';

/** The runs a person chose to go on without. */
export function leftRuns(context: vscode.ExtensionContext): string[] {
    return context.workspaceState.get<string[]>(LEFT_KEY, []);
}

export async function leaveRun(context: vscode.ExtensionContext, runId: string): Promise<void> {
    await context.workspaceState.update(LEFT_KEY, [...leftRuns(context), runId].slice(-50));
}

const RESEND_MS = 30_000;
const given = new Map<string, { stamp: number; at: number }>();

/** One press, one command: the run's files take a moment to say it moved on. */
function alreadyGiven(run: SpecRun): boolean {
    const last = given.get(run.runId);
    if (last?.stamp === run.stamp && Date.now() - last.at < RESEND_MS) { return true; }
    given.set(run.runId, { stamp: run.stamp, at: Date.now() });
    return false;
}

/** Gives an answer to the review it was pressed for, or resumes a failed run. False when the run is somewhere else by now. */
export async function answerRun(
    root: string, specDirectory: string, pressed: { runId: string; step: string; choice?: string },
): Promise<boolean> {
    const run = readSpecRun(root, specDirectory);
    if (!run || run.runId !== pressed.runId || run.step !== pressed.step) { return false; }
    const number = run.choices.indexOf(pressed.choice ?? '') + 1;
    if (run.state === 'failed' ? pressed.choice !== undefined : !number) { return false; }
    const terminal = run.asking ? askingTerminal(root, run) : undefined;
    if (run.asking && !terminal) { return false; }
    if (alreadyGiven(run)) { return true; }
    try {
        await give(root, run, number, terminal, () => {
            const now = readSpecRun(root, specDirectory);
            return now?.runId === run.runId && now.step === run.step && now.stamp === run.stamp;
        });
        return true;
    } catch {
        given.delete(run.runId);
        return false;
    }
}

async function give(root: string, run: SpecRun, number: number, terminal: vscode.Terminal | undefined, stillThere: () => boolean): Promise<void> {
    const resume = `specify workflow resume ${run.runId}`;
    const choice = run.choices[number - 1];
    // The option's number, never its words: they come from a workflow file, and a prompt that has closed hands them to the shell.
    if (terminal) {
        terminal.show(true);
        terminal.sendText(String(number), true);
    } else if (run.state === 'failed') {
        await runHere(root, withoutKeyboard(resume, detectShell()), stillThere);
    } else if (run.verdictInput && PLAIN.test(choice)) {
        await runHere(root, withoutKeyboard(`${resume} --input "${run.verdictInput}=${choice}"`, detectShell()), stillThere);
    } else {
        // No input of its own, so the review asks at the prompt, and the number waits there for it.
        (await runHere(root, resume, stillThere)).sendText(String(number), true);
    }
}
