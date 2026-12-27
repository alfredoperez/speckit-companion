import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';
import { AIProviders } from '../core/constants';
import { IAIProvider, AIExecutionResult, toSlashCommand } from './aiProvider';
import { dispatchProject, specPinEnv, type DispatchOptions } from './cliTerminalProvider';
import { runInTerminal } from '../core/utils/terminalUtils';
import { ensureCliInstalled } from '../core/utils/installUtils';
import { splitContextPreamble } from './promptBuilder';

const execAsync = promisify(exec);

/** A session keeps the spec it was started on, so another spec, or a command about no spec, gets a terminal of its own. */
function pinnedTo(terminal: vscode.Terminal, specDir: string | undefined): boolean {
    const pin = (from: { env?: vscode.TerminalOptions['env'] } | undefined) => from?.env?.SPECIFY_FEATURE_DIRECTORY;
    return pin(terminal.creationOptions as vscode.TerminalOptions | undefined) === pin(specPinEnv(specDir));
}

/** A terminal restored after a reload can't say its folder or its spec, which its shell still holds, so it is never reused. */
function runsIn(terminal: vscode.Terminal, root: string | undefined): boolean {
    const started = (terminal.creationOptions as vscode.TerminalOptions | undefined)?.cwd;
    return started !== undefined && (typeof started === 'string' ? started : started.fsPath) === root;
}

/**
 * Wibey CLI provider — dispatches SpecKit commands to the Wibey TUI.
 *
 * ## Dispatch strategy
 *
 * Wibey CLI is a TUI-first tool (interactive session with its own UI).
 * The headless `-p/-f` flags work but exit after each task, making the
 * experience feel disjointed. Instead, this provider follows the same
 * pattern as `GeminiCliProvider`:
 *
 *   1. **Reuse** the spec's "SpecKit - Wibey" terminal if one is open
 *      and Wibey is still running. Send the command directly to the TUI.
 *   2. **Create** a new terminal when none exists: start `wibey`
 *      interactively, wait for the TUI to initialise, then send the prompt.
 *
 * This keeps Wibey running after each task so the developer can continue
 * working inside the same session.
 *
 * ## Terminal reuse
 * VS Code exposes `vscode.window.terminals` — we scan for a terminal
 * whose name matches `TERMINAL_TITLE`, whose folder is the spec's project, that
 * was started on the same spec and whose `exitStatus` is undefined (i.e., the process is still alive). If found, we send text directly;
 * otherwise we boot a fresh session.
 *
 * Note: the `wibey-vscode` panel key is handled by `WibeyPanelProvider`.
 */
export class WibeyCliProvider implements IAIProvider {
    public readonly name = 'Wibey CLI';
    public readonly type = AIProviders.WIBEY;

    private static readonly TERMINAL_TITLE = 'SpecKit - Wibey';

    /**
     * Milliseconds to wait after `wibey` is launched before sending the
     * first prompt. Wibey's TUI needs to load its config, check for updates,
     * and render the input area before it can accept keystrokes.
     */
    private static readonly INIT_DELAY_MS = 6000;

    private context: vscode.ExtensionContext;
    private outputChannel: vscode.OutputChannel;

    constructor(context: vscode.ExtensionContext, outputChannel: vscode.OutputChannel) {
        this.context = context;
        this.outputChannel = outputChannel;
    }

    getPermissionFlag(): string {
        return ''; // Wibey permission mode is set interactively (SHIFT+TAB)
    }

    async isInstalled(): Promise<boolean> {
        try {
            await execAsync('wibey --version');
            return true;
        } catch {
            return false;
        }
    }

    private async ensureInstalled(): Promise<void> {
        await ensureCliInstalled(
            'Wibey CLI',
            'curl -sSL https://wibey.walmart.com/cli/setup | bash',
            'wibey --version',
            this.outputChannel,
        );
    }

    /**
     * Find the spec's live "SpecKit - Wibey" terminal, or create a new one.
     * Returns the terminal and whether it was just created (needs boot delay).
     */
    private findOrCreateTerminal(root: string | undefined, specDir: string | undefined): { terminal: vscode.Terminal; isNew: boolean } {
        const existing = vscode.window.terminals.find(
            t => t.name === WibeyCliProvider.TERMINAL_TITLE && t.exitStatus === undefined && runsIn(t, root) && pinnedTo(t, specDir),
        );
        if (existing) {
            this.outputChannel.appendLine('[WibeyCliProvider] Reusing existing Wibey terminal');
            return { terminal: existing, isNew: false };
        }
        this.outputChannel.appendLine('[WibeyCliProvider] Creating new Wibey terminal');
        const terminal = vscode.window.createTerminal({
            name: WibeyCliProvider.TERMINAL_TITLE,
            cwd: root,
            ...specPinEnv(specDir),
            location: { viewColumn: vscode.ViewColumn.Two },
        });
        return { terminal, isNew: true };
    }

    /**
     * Send a prompt to the Wibey TUI.
     *
     * - If the terminal is new: start `wibey` interactively, wait for the
     *   TUI to load (`INIT_DELAY_MS`), then send the prompt text + Enter.
     * - If the terminal already has Wibey running: send directly.
     *
     * The preamble (`.spec-context.json` bookkeeping injected by SpecKit) is
     * stripped from the visible command so the TUI input reads cleanly.
     */
    private async dispatch(prompt: string, options?: DispatchOptions): Promise<vscode.Terminal> {
        await this.ensureInstalled();

        const { terminal, isNew } = this.findOrCreateTerminal(dispatchProject(options), options?.specDir);
        terminal.show();

        // Strip the context-preamble injected by SpecKit so only the
        // actual command is sent to the Wibey TUI input.
        const { command: visibleCommand } = splitContextPreamble(prompt);

        if (isNew) {
            // Boot Wibey interactively, then send the command once the TUI is ready.
            await runInTerminal(terminal, 'wibey');

            const delay = WibeyCliProvider.INIT_DELAY_MS;
            setTimeout(() => {
                this.outputChannel.appendLine(
                    `[WibeyCliProvider] Sending prompt after ${delay}ms init delay:\n${visibleCommand}`,
                );
                terminal.sendText(visibleCommand, false);
            }, delay);
            setTimeout(() => terminal.sendText('', true), delay + 200);
        } else {
            // Wibey is already running — send text directly to the TUI input.
            this.outputChannel.appendLine(
                `[WibeyCliProvider] Sending prompt to existing session:\n${visibleCommand}`,
            );
            terminal.sendText(visibleCommand, false);
            setTimeout(() => terminal.sendText('', true), 200);
        }

        return terminal;
    }

    async executeInTerminal(prompt: string, _title?: string, options?: DispatchOptions): Promise<vscode.Terminal> {
        return this.dispatch(prompt, options);
    }

    async executeSlashCommand(
        command: string,
        _title?: string,
        _autoExecute?: boolean,
        options?: DispatchOptions,
    ): Promise<vscode.Terminal> {
        const slashCommand = toSlashCommand(command, undefined, dispatchProject(options));
        return this.dispatch(slashCommand, options);
    }

    /**
     * Headless execution — used by background tasks. Falls back to piping
     * through the Wibey CLI's `-p` flag (if available) or returns a stub
     * result. Most SpecKit flows use `executeInTerminal`; this path is
     * rarely hit in practice.
     */
    async executeHeadless(prompt: string): Promise<AIExecutionResult> {
        this.outputChannel.appendLine('[WibeyCliProvider] Headless execution requested — using interactive terminal fallback');
        await this.dispatch(prompt);
        return { exitCode: undefined };
    }
}
