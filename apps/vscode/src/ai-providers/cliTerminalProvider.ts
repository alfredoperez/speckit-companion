import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { ConfigManager } from '../core/utils/configManager';
import { AIProviderType, AIExecutionResult, IAIProvider, buildPromptDispatchCommand, toSlashCommand } from './aiProvider';
import { Timing } from '../core/constants';
import { getProjectRootForPath, isInWindow } from '../core/projectRoot';
import { runInTerminal, executeCommandInHiddenTerminal } from '../core/utils/terminalUtils';
import { createTempFile } from '../core/utils/tempFileUtils';
import { ensureCliInstalled } from '../core/utils/installUtils';
import { getPermissionFlagForProvider } from './permissionValidation';

const execAsync = promisify(exec);

/**
 * The dispatch unit a concrete provider produces for the base class to run.
 *
 * `commandLine` is the exact text that will be sent to the terminal (or to
 * `executeCommandInHiddenTerminal` in headless mode). `tempFiles` are the
 * paths the base class will unlink after `Timing.tempFileCleanupDelay`.
 */
export interface DispatchPlan {
    commandLine: string;
    tempFiles: string[];
}

/**
 * Modes the base class can run a dispatch in.
 *
 * `terminal` — visible split-view terminal, command sent with autoExecute=true.
 * `slash` — same as `terminal` but `autoExecute` is honoured (so callers can
 *           show the command without pressing Enter).
 * `headless` — background terminal, captured exit code; uses the
 *              `background-prompt` temp-file prefix.
 */
export type DispatchMode = 'terminal' | 'slash' | 'headless';

/** Per-dispatch overrides that a step can carry (Claude-provider only today). */
export interface DispatchOptions {
    /** Claude Code model, emitted as `--model <model>`. */
    model?: string;
    /** Claude Code reasoning effort, emitted as `--effort <effort>`. */
    effort?: string;
    /** The spec this dispatch works on; pinned as `SPECIFY_FEATURE_DIRECTORY` so the terminal never falls back to `.specify/feature.json`. */
    specDir?: string;
    /** The open project a dispatch without a spec yet runs in. */
    projectRoot?: string;
}

/** The project a dispatch runs in: its spec's, else the one it names, else the window's. Refuses a named one that left the window. */
export function dispatchProject(options: DispatchOptions | undefined): string | undefined {
    if (options?.specDir || !options?.projectRoot) return getProjectRootForPath(options?.specDir);
    if (!isInWindow(options.projectRoot)) throw new Error(`${path.basename(options.projectRoot)} is no longer open in this window.`);
    return options.projectRoot;
}

/** Terminal env that pins the spec, as a workspace-relative forward-slash path every resolver accepts. */
export function specPinEnv(specDir: string | undefined): { env?: Record<string, string> } {
    if (!specDir) return {};
    const root = getProjectRootForPath(specDir);
    const rel = root && path.isAbsolute(specDir) ? path.relative(root, specDir) : specDir;
    const inside = rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
    const pin = inside ? rel : specDir;
    return pin && rel !== '' ? { env: { SPECIFY_FEATURE_DIRECTORY: pin.split(path.sep).join('/') } } : {};
}

export interface DispatchContext {
    mode: DispatchMode;
    /** Raw prompt as received by the public method. */
    prompt: string;
    /** Original `command` arg when called via `executeSlashCommand` (else null). */
    slashCommand: string | null;
    /** Resolved CLI path (config override or default). */
    cliPath: string;
    /** Cached permission flag string for this dispatch. */
    permissionFlag: string;
    /** Optional per-step dispatch overrides (model/effort). Providers that don't support them ignore it. */
    dispatchOptions?: DispatchOptions;
}

/**
 * Shared workflow for terminal-CLI AI providers.
 *
 * Owns the per-dispatch dance every CLI provider was independently
 * reimplementing — `ensureInstalled` → write temp file(s) → build the shell
 * line → create terminal → `runInTerminal` (waits for the shell) → schedule
 * cleanup. Concrete providers only have to supply (1) static identity
 * (name, cli binary, install hint, log prefix) and (2) a `prepareDispatch`
 * hook that returns the exact `commandLine` + the temp files to clean up.
 *
 * This is intentionally narrow: it does not cover Gemini's "start
 * interactively, then sendText the prompt separately" pattern. Gemini stays
 * outside this hierarchy because forcing it through would require enough
 * hooks to defeat the abstraction.
 */
export abstract class CliTerminalProvider implements IAIProvider {
    public abstract readonly name: string;
    public abstract readonly type: AIProviderType;

    /** The bare CLI binary name used for install verification and dispatch. */
    protected abstract readonly cliBinary: string;
    /** `displayName` shown when the CLI isn't found, plus how to get it: a copyable `installCommand` (package-manager CLIs) OR an `installUrl` to open (download-based tools). `null` skips the install check entirely. */
    protected abstract readonly installHint:
        | { displayName: string; installCommand: string }
        | { displayName: string; installUrl: string }
        | null;
    /** Default title for the visible terminal. */
    protected abstract readonly defaultTerminalTitle: string;
    /** Terminal name for the hidden background terminal in headless mode. */
    protected abstract readonly headlessTerminalName: string;
    /** Short log tag, e.g. `"Qwen"`, `"Copilot"`. */
    protected abstract readonly logPrefix: string;

    protected readonly context: vscode.ExtensionContext;
    protected readonly outputChannel: vscode.OutputChannel;
    protected readonly configManager: ConfigManager;

    constructor(context: vscode.ExtensionContext, outputChannel: vscode.OutputChannel) {
        this.context = context;
        this.outputChannel = outputChannel;
        this.configManager = ConfigManager.getInstance();
        this.configManager.loadSettings();
    }

    // ─── IAIProvider surface ────────────────────────────────────────────────

    async isInstalled(): Promise<boolean> {
        try {
            await execAsync(`${this.cliBinary} --version`);
            return true;
        } catch {
            return false;
        }
    }

    getPermissionFlag(): string {
        return getPermissionFlagForProvider(this.type);
    }

    async executeInTerminal(prompt: string, title?: string, options?: DispatchOptions): Promise<vscode.Terminal> {
        return this.runVisible({ mode: 'terminal', prompt, slashCommand: null, dispatchOptions: options }, title ?? this.defaultTerminalTitle, true);
    }

    async executeSlashCommand(command: string, title?: string, autoExecute: boolean = true, options?: DispatchOptions): Promise<vscode.Terminal> {
        const slashCommand = toSlashCommand(command, undefined, dispatchProject(options));
        return this.runVisible(
            { mode: 'slash', prompt: slashCommand, slashCommand, dispatchOptions: options },
            title ?? this.defaultTerminalTitle,
            autoExecute,
        );
    }

    async executeHeadless(prompt: string): Promise<AIExecutionResult> {
        return this.runHeadless({ mode: 'headless', prompt, slashCommand: null });
    }

    // ─── Hooks for subclasses ───────────────────────────────────────────────

    /**
     * Build the command line and collect the temp files that need cleanup.
     *
     * The default implementation handles the "direct prompt-file dispatch"
     * pattern (Copilot, Qwen, OpenCode): write `ctx.prompt` to a temp file
     * and invoke `<cli> <flags>"$(cat <tempFile>)"`. Subclasses with more
     * complex needs (Claude's system prompt, Codex's skill template) override
     * this entirely.
     */
    protected async prepareDispatch(ctx: Omit<DispatchContext, 'cliPath' | 'permissionFlag'>): Promise<DispatchPlan> {
        const cliPath = this.cliBinary;
        const permissionFlag = this.getPermissionFlag();
        const promptText = this.preprocessPrompt(ctx);
        const filePrefix = ctx.mode === 'headless' ? 'background-prompt' : 'prompt';
        const tempFilePath = await createTempFile(this.context, promptText, filePrefix, this.convertTempFilePathForWSL);

        const commandLine = buildPromptDispatchCommand({
            cliInvocation: cliPath,
            flags: `${permissionFlag}${this.cliPromptFlag()}`,
            promptFilePath: tempFilePath,
            promptText,
        });

        return { commandLine, tempFiles: [tempFilePath] };
    }

    /**
     * Whether to convert the temp prompt-file path to WSL form before handing
     * it to the CLI. Defaults to `true` — the right behavior for CLIs invoked
     * via WSL (most of them). Override to `false` for CLIs that run natively
     * on Windows (notably the `gh copilot` extension) where WSL-style paths
     * like `/mnt/c/…` are unreadable.
     */
    protected readonly convertTempFilePathForWSL: boolean = true;

    /**
     * Override to transform the prompt before it hits the temp file. Default
     * is identity; Copilot uses this to strip the leading `/`.
     */
    protected preprocessPrompt(ctx: Omit<DispatchContext, 'cliPath' | 'permissionFlag'>): string {
        return ctx.prompt;
    }

    /**
     * The prompt-input flag inserted between permissionFlag and the
     * `"$(cat …)"` substitution. Default is `-p `, which fits Copilot and
     * Qwen. Override for CLIs that take the prompt differently — OpenCode
     * returns `run ` so the message is passed positionally to its `run`
     * subcommand.
     */
    protected cliPromptFlag(): string {
        return '-p ';
    }

    // ─── Shared workflow ────────────────────────────────────────────────────

    private async ensureInstalled(): Promise<void> {
        const hint = this.installHint;
        if (!hint) return;
        await ensureCliInstalled(
            hint.displayName,
            'installCommand' in hint ? hint.installCommand : undefined,
            `${this.cliBinary} --version`,
            this.outputChannel,
            'installUrl' in hint ? hint.installUrl : undefined,
        );
    }

    private async runVisible(
        ctx: Omit<DispatchContext, 'cliPath' | 'permissionFlag'>,
        title: string,
        autoExecute: boolean,
    ): Promise<vscode.Terminal> {
        try {
            await this.ensureInstalled();

            const plan = await this.prepareDispatch(ctx);

            const terminal = vscode.window.createTerminal({
                name: title,
                cwd: dispatchProject(ctx.dispatchOptions),
                location: { viewColumn: vscode.ViewColumn.Two },
                ...specPinEnv(ctx.dispatchOptions?.specDir),
            });
            terminal.show();

            try {
                await runInTerminal(terminal, plan.commandLine, { autoExecute });
            } finally {
                this.scheduleCleanup(plan.tempFiles);
            }
            return terminal;
        } catch (error) {
            this.outputChannel.appendLine(`[${this.logPrefix}] ERROR: ${error}`);
            vscode.window.showErrorMessage(`Failed to run ${this.name}: ${error}`);
            throw error;
        }
    }

    private async runHeadless(ctx: Omit<DispatchContext, 'cliPath' | 'permissionFlag'>): Promise<AIExecutionResult> {
        await this.ensureInstalled();
        this.outputChannel.appendLine(`[${this.logPrefix}] Invoking ${this.name} in headless mode`);
        // Echo the prompt body to the output channel — temp files get
        // unlinked after `Timing.tempFileCleanupDelay`, so without this echo
        // there is no post-hoc way to inspect what was sent when debugging
        // "background dispatch did the wrong thing." The pre-refactor
        // executeHeadless on each provider had this exact pattern.
        this.outputChannel.appendLine(`========================================`);
        this.outputChannel.appendLine(ctx.prompt);
        this.outputChannel.appendLine(`========================================`);

        const plan = await this.prepareDispatch(ctx);

        // The hidden-terminal helper handles cleanup of the primary temp file
        // via its own `tempFilePath` arg. Any *additional* temp files (e.g.
        // Claude's system-prompt file) are cleaned up via the `cleanupFn` hook.
        const [primary, ...extras] = plan.tempFiles;
        const extraCleanup = extras.length === 0
            ? undefined
            : async () => {
                for (const p of extras) {
                    try {
                        await fs.promises.unlink(p);
                        this.outputChannel.appendLine(`[${this.logPrefix}] Cleaned up file: ${p}`);
                    } catch (e) {
                        this.outputChannel.appendLine(`[${this.logPrefix}] Failed to cleanup ${p}: ${e}`);
                    }
                }
            };

        return executeCommandInHiddenTerminal({
            commandLine: plan.commandLine,
            cwd: dispatchProject(ctx.dispatchOptions),
            terminalName: this.headlessTerminalName,
            outputChannel: this.outputChannel,
            logPrefix: this.logPrefix,
            tempFilePath: primary,
            cleanupFn: extraCleanup,
            logCommandOnFailure: true,
        });
    }

    private scheduleCleanup(tempFiles: string[]): void {
        if (tempFiles.length === 0) return;
        setTimeout(async () => {
            for (const p of tempFiles) {
                try {
                    await fs.promises.unlink(p);
                    this.outputChannel.appendLine(`[${this.logPrefix}] Cleaned up prompt file: ${p}`);
                } catch (e) {
                    this.outputChannel.appendLine(`[${this.logPrefix}] Failed to cleanup temp file: ${e}`);
                }
            }
        }, Timing.tempFileCleanupDelay);
    }
}
