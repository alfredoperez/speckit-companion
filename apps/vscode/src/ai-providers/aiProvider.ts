import * as vscode from 'vscode';
import * as fs from 'fs';
import { AIProviders, Timing } from '../core/constants';
import { runInTerminal } from '../core/utils/terminalUtils';
import { createTempFile } from '../core/utils/tempFileUtils';
import { detectShell, formatPromptFileSubstitution, Shell } from '../core/utils/shellDetection';
import { detectHostIde, HostIde } from '../core/utils/hostIde';
import { validateProviderRegistry } from './providerRegistry';
import { projectCommandFormat } from '../speckit/commandSeparator';
import { resolveSpecKitAgent } from '../speckit/specKitAgent';
import { detectHostIde as detectEditorHost } from './ideChatProvider';
import { getProjectRoot, getProjectRootForPath } from '../core/projectRoot';

const CMD_LINE_MAX = 8000;

export function buildPromptDispatchCommand(opts: {
    cliInvocation: string;
    flags: string;
    promptFilePath: string;
    promptText: string;
    shell?: Shell;
}): string {
    const shell = opts.shell ?? detectShell();

    if (shell === 'cmd') {
        const escaped = opts.promptText.replace(/"/g, '""').trim();
        const line = `${opts.cliInvocation} ${opts.flags}"${escaped}"`;
        if (line.length > CMD_LINE_MAX) {
            throw new Error(
                `Prompt is too long for cmd.exe (${line.length} > ${CMD_LINE_MAX} chars). ` +
                `Switch the VS Code default terminal to PowerShell or Git Bash.`
            );
        }
        return line;
    }

    const substitution = formatPromptFileSubstitution(shell, opts.promptFilePath);
    return `${opts.cliInvocation} ${opts.flags}"${substitution}"`;
}

/**
 * Dispatch a slash command to a terminal via a temp file so the full prompt
 * content is hidden from the terminal scrollback. The resulting line is:
 *
 *   <cliInvocation> "<slashCommand> $(cat "<tempfile>")"
 *
 * When `promptText` is empty, no temp file is created and the line becomes:
 *
 *   <cliInvocation> "<slashCommand>"
 *
 * If `slashCommand` is empty (e.g. Copilot has no slash commands), the inner
 * quoted form is just `$(cat …)` / nothing.
 */
export async function dispatchSlashCommandViaTempFile(opts: {
    context: vscode.ExtensionContext;
    outputChannel: vscode.OutputChannel;
    terminal: vscode.Terminal;
    cliInvocation: string;
    slashCommand: string;
    promptText: string;
    autoExecute: boolean;
    logPrefix?: string;
}): Promise<void> {
    const { context, outputChannel, terminal, cliInvocation, slashCommand, promptText, autoExecute } = opts;
    const logPrefix = opts.logPrefix ?? 'AIProvider';

    let line: string;
    let tempFilePath: string | null = null;

    if (promptText && promptText.length > 0) {
        tempFilePath = await createTempFile(context, promptText, 'prompt', true);
        const shell = detectShell();
        if (shell === 'cmd') {
            const escaped = promptText.replace(/"/g, '""').trim();
            const inner = slashCommand ? `${slashCommand} ${escaped}` : escaped;
            line = `${cliInvocation} "${inner}"`;
        } else {
            const subst = formatPromptFileSubstitution(shell, tempFilePath);
            const inner = slashCommand ? `${slashCommand} ${subst}` : subst;
            line = `${cliInvocation} "${inner}"`;
        }
    } else {
        line = slashCommand
            ? `${cliInvocation} "${slashCommand}"`
            : cliInvocation;
    }

    try {
        await runInTerminal(terminal, line, { autoExecute });
    } finally {
        if (tempFilePath) {
            const fileToClean = tempFilePath;
            setTimeout(async () => {
                try {
                    await fs.promises.unlink(fileToClean);
                    outputChannel.appendLine(`[${logPrefix}] Cleaned up prompt file: ${fileToClean}`);
                } catch (e) {
                    outputChannel.appendLine(`[${logPrefix}] Failed to cleanup temp file: ${e}`);
                }
            }, Timing.tempFileCleanupDelay);
        }
    }
}

/**
 * Result from executing an AI command
 */
export interface AIExecutionResult {
    exitCode: number | undefined;
    output?: string;
}

/**
 * Abstract interface for AI assistant providers.
 * Implementations can support different AI CLI tools (Claude Code, Gemini CLI, etc.)
 */
export interface IAIProvider {
    /**
     * The name of the AI provider (e.g., "Claude Code", "Gemini CLI")
     */
    readonly name: string;

    /**
     * The provider type identifier
     */
    readonly type: AIProviderType;

    /**
     * Check if the AI CLI is installed and available
     */
    isInstalled(): Promise<boolean>;

    /**
     * Execute a prompt in a visible terminal (split view)
     * @param prompt The prompt to send to the AI
     * @param title The terminal title
     * @param options Optional per-step dispatch overrides (model/effort) and the spec
     *                folder to pin. Providers that don't support them ignore it.
     * @returns The terminal instance, or undefined for providers that dispatch
     *          somewhere other than a terminal (e.g. the IDE Chat provider)
     */
    executeInTerminal(prompt: string, title?: string, options?: { model?: string; effort?: string; specDir?: string; projectRoot?: string }): Promise<vscode.Terminal | undefined>;

    /**
     * Execute a prompt in headless/background mode
     * @param prompt The prompt to send to the AI
     * @returns Execution result with exit code
     */
    executeHeadless(prompt: string): Promise<AIExecutionResult>;

    /**
     * Execute a slash command
     * @param command The slash command (e.g., "/speckit.specify")
     * @param title Optional terminal title
     * @param autoExecute If false, shows command but waits for user to press Enter (default: true)
     */
    executeSlashCommand(command: string, title?: string, autoExecute?: boolean, options?: { specDir?: string }): Promise<vscode.Terminal | undefined>;

    /**
     * Get the CLI permission flag for this provider based on the unified speckit.permissionMode setting.
     * Returns an empty string when no bypass flag applies.
     */
    getPermissionFlag(): string;
}

/**
 * Read the unified permission mode from settings.
 */
export function readPermissionMode(): 'interactive' | 'auto-approve' {
    const config = vscode.workspace.getConfiguration('speckit');
    return config.get<'interactive' | 'auto-approve'>('permissionMode', 'interactive');
}

/**
 * Supported AI provider types (derived from AIProviders constant)
 */
export type AIProviderType = typeof AIProviders[keyof typeof AIProviders];

/**
 * Provider configuration paths and patterns
 */
export interface ProviderPaths {
    /** Main steering file name (e.g., CLAUDE.md, GEMINI.md) */
    steeringFile: string;
    /** Global steering file name relative to user home, or null if provider has no global file */
    globalSteeringFile: string | null;
    /** Directory for additional steering files */
    steeringDir: string;
    /** Pattern for steering files in the directory */
    steeringPattern: string;
    /** Directory for agent definitions */
    agentsDir: string;
    /** User-home-relative directory for agent definitions; defaults to agentsDir */
    userAgentsDir?: string;
    /** Pattern for agent files */
    agentsPattern: string;
    /** Directory for skill definitions */
    skillsDir: string;
    /** User-home-relative directory for skill definitions; defaults to skillsDir */
    userSkillsDir?: string;
    /** Pattern for skill folders (each containing SKILL.md) */
    skillsPattern: string;
    /** Path to MCP config file (relative to the project, and to home unless userMcpConfigPath is set) */
    mcpConfigPath: string;
    /** User-home-relative path to the MCP config file; defaults to mcpConfigPath */
    userMcpConfigPath?: string;
    /** Workspace-relative provider config directory (e.g., '.claude', '.gemini') */
    configDir: string;
    /** Whether hooks are supported */
    supportsHooks: boolean;
    /** Human-readable provider name for UI display */
    displayName: string;
    /** How speckit commands are formatted: 'dot' = speckit.plan, 'dash' = speckit-plan */
    commandFormat: 'dot' | 'dash';
    /** Codicon string used in the provider QuickPick (e.g. '$(hubot)') */
    quickPickIcon: string;
    /** Description text shown in the provider QuickPick */
    quickPickDescription: string;
    /** Whether the CLI supports interactive permission prompting */
    supportsInteractivePermissions: boolean;
    /** Flag prepended to the CLI invocation when permission mode is 'auto-approve' (empty if none) */
    autoApproveFlag: string;
}

// Validated at module load via `validateProviderRegistry` (see below). The
// raw literal is named `_PROVIDER_PATHS_RAW` so that the exported binding
// users import is always the post-validation object — there is no path that
// reads the unvalidated form.
const _PROVIDER_PATHS_RAW: Record<AIProviderType, ProviderPaths> = {
    [AIProviders.CLAUDE]: {
        steeringFile: 'CLAUDE.md',
        globalSteeringFile: '.claude/CLAUDE.md',
        steeringDir: '.claude/steering',
        steeringPattern: '*.md',
        agentsDir: '.claude/agents',
        agentsPattern: '*.md',
        skillsDir: '.claude/skills',
        skillsPattern: '*/SKILL.md',
        mcpConfigPath: '.claude/settings.json',
        configDir: '.claude',
        supportsHooks: true,
        displayName: 'Claude Code',
        commandFormat: 'dash',
        quickPickIcon: '$(hubot)',
        quickPickDescription: 'Full feature support: steering, agents, hooks, and MCP',
        supportsInteractivePermissions: true,
        autoApproveFlag: '--permission-mode bypassPermissions ',
    },
    [AIProviders.OMP]: {
        steeringFile: 'AGENTS.md',
        globalSteeringFile: '.omp/agent/AGENTS.md',
        steeringDir: '',
        steeringPattern: 'AGENTS.md',
        agentsDir: '.omp/agents',
        userAgentsDir: '.omp/agent/agents',
        agentsPattern: '*.md',
        skillsDir: '.omp/skills',
        userSkillsDir: '.omp/agent/skills',
        skillsPattern: '*/SKILL.md',
        mcpConfigPath: '.omp/mcp.json',
        configDir: '.omp',
        supportsHooks: true,
        displayName: 'Oh My Pi',
        commandFormat: 'dot',
        quickPickIcon: '$(hubot)',
        quickPickDescription: 'Interactive terminal agent with steering, agents, skills, hooks, and MCP support',
        supportsInteractivePermissions: true,
        autoApproveFlag: '--auto-approve ',
    },
    [AIProviders.GEMINI]: {
        steeringFile: 'GEMINI.md',
        globalSteeringFile: '.gemini/GEMINI.md',
        steeringDir: '', // Gemini uses hierarchical GEMINI.md files
        steeringPattern: 'GEMINI.md',
        agentsDir: '', // Limited agent support
        agentsPattern: '',
        skillsDir: '', // Not supported
        skillsPattern: '',
        mcpConfigPath: '.gemini/settings.json',
        configDir: '.gemini',
        supportsHooks: false,
        displayName: 'Gemini CLI',
        commandFormat: 'dot',
        quickPickIcon: '$(sparkle)',
        quickPickDescription: 'Company license or paid API key only. For a personal Google account, pick Antigravity',
        supportsInteractivePermissions: true,
        autoApproveFlag: '',
    },
    [AIProviders.COPILOT]: {
        steeringFile: '.github/copilot-instructions.md',
        globalSteeringFile: null,
        steeringDir: '.github/instructions',
        steeringPattern: '*.instructions.md',
        agentsDir: '.github/agents',
        agentsPattern: '*.agent.md',
        skillsDir: '', // Not supported
        skillsPattern: '',
        mcpConfigPath: '.copilot/mcp-config.json',
        configDir: '.github',
        supportsHooks: false,
        displayName: 'GitHub Copilot CLI',
        commandFormat: 'dot',
        quickPickIcon: '$(github)',
        quickPickDescription: 'Steering, agents, and MCP support (no hooks)',
        supportsInteractivePermissions: false,
        autoApproveFlag: '--yolo ',
    },
    [AIProviders.CODEX]: {
        steeringFile: 'AGENTS.md',
        globalSteeringFile: null,
        steeringDir: '.codex',
        steeringPattern: 'AGENTS.md',
        agentsDir: '', // Codex uses AGENTS.md hierarchy, not separate agents
        agentsPattern: '',
        skillsDir: '.agents/skills',
        skillsPattern: '*/SKILL.md',
        mcpConfigPath: '~/.codex/config.toml', // Note: home directory, TOML format
        configDir: '.codex',
        supportsHooks: false,
        displayName: 'Codex CLI',
        commandFormat: 'dash',
        quickPickIcon: '$(terminal)',
        quickPickDescription: 'Steering, skills, and MCP support',
        supportsInteractivePermissions: true,
        autoApproveFlag: '',
    },
    [AIProviders.QWEN]: {
        steeringFile: 'QWEN.md',
        globalSteeringFile: '.qwen/QWEN.md',
        steeringDir: '.qwen/steering',
        steeringPattern: '*.md',
        agentsDir: '',
        agentsPattern: '',
        skillsDir: '',
        skillsPattern: '',
        mcpConfigPath: '.qwen/settings.json',
        configDir: '.qwen',
        supportsHooks: false,
        displayName: 'Qwen Code',
        commandFormat: 'dot',
        quickPickIcon: '$(hubot)',
        quickPickDescription: 'Steering and MCP support (no agents or hooks)',
        supportsInteractivePermissions: true,
        autoApproveFlag: '--yolo ',
    },
    [AIProviders.OPENCODE]: {
        steeringFile: 'AGENTS.md',
        globalSteeringFile: null,
        steeringDir: '',
        steeringPattern: 'AGENTS.md',
        agentsDir: '.opencode/agent',
        agentsPattern: '*.md',
        skillsDir: '',
        skillsPattern: '',
        mcpConfigPath: '.opencode/opencode.jsonc',
        configDir: '.opencode',
        supportsHooks: false,
        displayName: 'OpenCode',
        commandFormat: 'dot',
        quickPickIcon: '$(code)',
        quickPickDescription: 'Steering and agents support (AGENTS.md)',
        supportsInteractivePermissions: true,
        autoApproveFlag: '',
    },
    // IDE Chat dispatches the assembled prompt to the host editor's built-in
    // chat (Copilot / Cursor / Windsurf) instead of spawning a CLI in a
    // terminal. It owns no config directory and no steering/agents/skills
    // surface — steering sync is governed by the host editor and is out of
    // scope — so those fields are intentionally neutral/empty.
    [AIProviders.IDE_CHAT]: {
        steeringFile: '',
        globalSteeringFile: null,
        steeringDir: '',
        steeringPattern: '',
        agentsDir: '',
        agentsPattern: '',
        skillsDir: '',
        skillsPattern: '',
        mcpConfigPath: '',
        configDir: '',
        supportsHooks: false,
        displayName: 'IDE Chat',
        commandFormat: 'dot',
        quickPickIcon: '$(comment-discussion)',
        quickPickDescription: "Route prompts to the host editor's built-in AI chat (Copilot / Cursor / Windsurf)",
        supportsInteractivePermissions: true,
        autoApproveFlag: '',
    },
    // Claude in VS Code dispatches to the Claude Code GUI panel via the
    // extension's URI handler instead of spawning the CLI in a terminal. It
    // shares the same `.claude/` workspace setup as the terminal Claude provider
    // (steering, agents, skills, dash-form commands resolved from
    // `.claude/commands/`), so those fields mirror CLAUDE.
    [AIProviders.CLAUDE_VSCODE]: {
        steeringFile: 'CLAUDE.md',
        globalSteeringFile: '.claude/CLAUDE.md',
        steeringDir: '.claude/steering',
        steeringPattern: '*.md',
        agentsDir: '.claude/agents',
        agentsPattern: '*.md',
        skillsDir: '.claude/skills',
        skillsPattern: '*/SKILL.md',
        mcpConfigPath: '.claude/settings.json',
        configDir: '.claude',
        supportsHooks: true,
        displayName: 'Claude Code (VS Code)',
        commandFormat: 'dash',
        quickPickIcon: '$(window)',
        quickPickDescription: 'Open the Claude Code GUI panel and prefill the command (no terminal)',
        supportsInteractivePermissions: true,
        autoApproveFlag: '',
    },
    // Wibey in VS Code — dispatches to the Wibey VS Code chat panel
    // (wibey.wibey-vscode-extension) via WibeyPanelProvider's runtime
    // waterfall (probed in priority order every dispatch):
    //   1. wibey.sendPrompt(text) — preferred; requires issue #442 to be
    //      resolved in genaica/wibey-vscode-extension.
    //   2. URI handler (deep link) — vscode://<ext>/... via openExternal;
    //      falls through when no handler is registered.
    //   3. Clipboard fallback — copies the command + opens the panel; user
    //      presses ⌘V / Ctrl+V and Enter. Works today with v1.0.19.
    // Config paths mirror the CLI provider (both share .wibey/).
    [AIProviders.WIBEY_VSCODE]: {
        steeringFile: 'AGENTS.md',
        globalSteeringFile: null,
        steeringDir: '',
        steeringPattern: 'AGENTS.md',
        agentsDir: '.wibey/agents',
        agentsPattern: '*.md',
        skillsDir: '.wibey/skills',
        skillsPattern: '*/SKILL.md',
        mcpConfigPath: '.wibey/.mcp.json',
        configDir: '.wibey',
        supportsHooks: true,
        displayName: 'Wibey (VS Code)',
        commandFormat: 'dash',
        quickPickIcon: '$(window)',
        quickPickDescription: "Walmart's built-in AI coding assistant — opens the Wibey chat panel (no terminal)",
        supportsInteractivePermissions: true,
        autoApproveFlag: '',
    },
    // Wibey CLI — Walmart's first-party AI coding assistant.
    // Built on the Claude Agent SDK; uses `-p` for non-interactive dispatch
    // (same flag as the base CliTerminalProvider default). No CLI flag for
    // auto-approve — permission mode is managed via ~/.wibey/settings.json.
    // Steering lives at the project root (AGENTS.md), not in a subdirectory.
    // The companion wibey-vscode panel key is served by WibeyPanelProvider
    // (see the WIBEY_VSCODE entry above for its dispatch waterfall).
    [AIProviders.WIBEY]: {
        steeringFile: 'AGENTS.md',
        globalSteeringFile: null,
        steeringDir: '',
        steeringPattern: 'AGENTS.md',
        agentsDir: '.wibey/agents',
        agentsPattern: '*.md',
        skillsDir: '.wibey/skills',
        skillsPattern: '*/SKILL.md',
        mcpConfigPath: '.wibey/.mcp.json',
        configDir: '.wibey',
        supportsHooks: true,
        displayName: 'Wibey CLI',
        commandFormat: 'dash',
        quickPickIcon: '$(hubot)',
        quickPickDescription: "Walmart's built-in AI coding assistant — terminal mode with full SDD support",
        supportsInteractivePermissions: true,
        autoApproveFlag: '',
    },
    // Antigravity — Google's terminal agent, the `agy` CLI (successor to Gemini
    // CLI), dispatched interactively (`agy -i`). Its spec-kit commands install as
    // dash-named skills for the `agy` agent, so commandFormat is 'dash' (matching
    // the ide-chat Antigravity host). The project reads `.agents/`; the user's
    // own files sit under `~/.gemini/`.
    [AIProviders.ANTIGRAVITY]: {
        steeringFile: 'AGENTS.md',
        globalSteeringFile: '.gemini/AGENTS.md',
        steeringDir: '',
        steeringPattern: 'AGENTS.md',
        agentsDir: '.agents/agents',
        userAgentsDir: '.gemini/config/agents',
        agentsPattern: '*.md',
        skillsDir: '.agents/skills',
        userSkillsDir: '.gemini/config/skills',
        skillsPattern: '*/SKILL.md',
        mcpConfigPath: '.agents/mcp_config.json',
        userMcpConfigPath: '.gemini/config/mcp_config.json',
        configDir: '.agents',
        supportsHooks: true,
        displayName: 'Antigravity',
        commandFormat: 'dash',
        quickPickIcon: '$(rocket)',
        quickPickDescription: 'Steering, agents, skills, hooks, and MCP. The one for a personal Google account',
        supportsInteractivePermissions: true,
        autoApproveFlag: '--dangerously-skip-permissions ',
    },
};

/**
 * Validated provider paths. Each entry is checked at module load by
 * `validateProviderRegistry` — invalid configs (typo'd commandFormat,
 * autoApproveFlag without trailing space, malformed codicon, empty
 * displayName, steeringDir without steeringPattern) throw `ProviderRegistryError`
 * here, on activation, with the offending field named.
 */
export const PROVIDER_PATHS: Record<AIProviderType, ProviderPaths> =
    validateProviderRegistry(_PROVIDER_PATHS_RAW);

/**
 * Format a speckit command for the given provider.
 * Converts canonical dot format (speckit.specify) to provider-specific format.
 * E.g., for Claude/Codex: speckit.specify → speckit-specify,
 * speckit.companion.specify → speckit-companion-specify.
 */
export function formatCommandForProvider(command: string, providerType?: AIProviderType, root = getProjectRoot()): string {
    const config = vscode.workspace.getConfiguration('speckit');
    const userFormat = config.get<string>('commandFormat', 'auto');

    if (userFormat === 'dash') {
        return toDashCommand(command);
    }
    if (userFormat === 'dot') {
        return command;
    }

    // auto — what spec-kit recorded for the provider's agent, then the disk, then the table
    const type = providerType ?? getConfiguredProviderType();
    const commandFormat = projectCommandFormat(root, resolveSpecKitAgent(type, detectEditorHost()), PROVIDER_PATHS[type].skillsDir)
        ?? PROVIDER_PATHS[type].commandFormat;
    if (commandFormat === 'dash') {
        return toDashCommand(command);
    }
    return command;
}

/**
 * Dash form for the speckit family — every dot becomes a hyphen so namespaced
 * commands match their registered skill name (`speckit.companion.specify` →
 * `speckit-companion-specify`, not the malformed `speckit-companion.specify`).
 * Non-speckit custom commands keep their dots.
 */
function toDashCommand(command: string): string {
    return command.startsWith('speckit.') ? command.replace(/\./g, '-') : command;
}

/**
 * Leading-slash form of a command, with the provider's dot-or-dash convention
 * already applied to the name. Arguments are left alone — a path argument can
 * carry dots that must survive.
 */
export function toSlashCommand(command: string, providerType?: AIProviderType, root?: string): string {
    const body = command.startsWith('/') ? command.slice(1) : command;
    const space = body.indexOf(' ');
    const name = space === -1 ? body : body.slice(0, space);
    const rest = space === -1 ? '' : body.slice(space);
    return `/${formatCommandForProvider(name, providerType, root)}${rest}`;
}

/**
 * Check if the AI provider has been explicitly configured by the user.
 * Returns true if the setting exists at global, workspace, or folder level.
 * @returns True if provider has been explicitly set, false if using default
 */
export function isProviderConfigured(): boolean {
    const config = vscode.workspace.getConfiguration('speckit');
    const inspection = config.inspect<AIProviderType>('aiProvider');
    
    // Check if set at any level (global, workspace, or folder)
    return !!(inspection?.globalValue || inspection?.workspaceValue || inspection?.workspaceFolderValue);
}

/**
 * Get the configured AI provider type from settings
 */
export function getConfiguredProviderType(): AIProviderType {
    const config = vscode.workspace.getConfiguration('speckit');
    const configured = config.get<AIProviderType>('aiProvider', AIProviders.CLAUDE);
    // Guard against a stale or typo'd value (e.g. a renamed provider id left in
    // settings): an unknown key would make PROVIDER_PATHS[type] undefined and
    // throw at every call site. Fall back to the default provider instead.
    return configured in PROVIDER_PATHS ? configured : AIProviders.CLAUDE;
}

const KNOWN_PROVIDER_TYPES: readonly AIProviderType[] = Object.values(AIProviders);

export function coerceProviderType(value: unknown): AIProviderType | undefined {
    return KNOWN_PROVIDER_TYPES.find(type => type === value);
}

/**
 * Prompt user to select their AI provider and save the selection.
 * Shows a QuickPick with available providers and saves choice to global settings.
 * 
 * @returns The selected provider type, or undefined if user cancelled.
 * 
 * @remarks
 * When undefined is returned (user cancelled), the caller should handle this case
 * appropriately - typically by showing an error and preventing further initialization.
 * If the caller continues without handling the cancellation, the extension will fall
 * back to the default provider ('claude') from settings, which may trigger unwanted
 * permission flows.
 */
export async function promptForProviderSelection(): Promise<AIProviderType | undefined> {
    const items = (Object.keys(PROVIDER_PATHS) as AIProviderType[]).map(type => {
        const p = PROVIDER_PATHS[type];
        return {
            label: `${p.quickPickIcon} ${getProviderDisplayName(type)}`,
            description: p.quickPickDescription,
            value: type,
        };
    });
    const selection = await vscode.window.showQuickPick(
        items,
        {
            placeHolder: 'Select your AI coding assistant',
            title: 'SpecKit Companion - Choose AI Provider',
            ignoreFocusOut: true
        }
    );

    if (selection) {
        const config = vscode.workspace.getConfiguration('speckit');
        await config.update('aiProvider', selection.value, vscode.ConfigurationTarget.Global);
        return selection.value;
    }
    
    return undefined;
}

/**
 * Get the paths configuration for the current provider
 */
export function getProviderPaths(providerType?: AIProviderType): ProviderPaths {
    const type = providerType ?? getConfiguredProviderType();
    return PROVIDER_PATHS[type];
}

const IDE_CHAT_DISPLAY_NAMES: Record<HostIde, string> = {
    vscode: 'GitHub Copilot',
    cursor: 'Cursor Chat',
    windsurf: 'Windsurf Chat',
    unknown: 'IDE Chat',
};

/**
 * Returns the human-readable display name for the given provider type.
 * For IDE_CHAT, resolves the host editor at call-time; all other providers
 * return their static PROVIDER_PATHS displayName.
 */
export function getProviderDisplayName(type: AIProviderType): string {
    if (type === AIProviders.IDE_CHAT) {
        return IDE_CHAT_DISPLAY_NAMES[detectHostIde(vscode.env.uriScheme, vscode.env.appName)];
    }
    return PROVIDER_PATHS[type].displayName;
}

// The in-editor chat/panel providers — they dispatch into the host editor's chat,
// not a terminal, and already carry the in-editor install nudges. Every other
// provider dispatches to a VS Code terminal.
const EDITOR_DISPATCH_PROVIDERS: ReadonlySet<AIProviderType> = new Set<AIProviderType>([
    AIProviders.IDE_CHAT,
    AIProviders.CLAUDE_VSCODE,
    AIProviders.WIBEY_VSCODE,
]);

/**
 * Whether the provider dispatches spec-kit commands to a VS Code terminal (a
 * terminal-CLI) rather than the host editor's chat/panel. An unknown value
 * defaults to terminal so a newly-added CLI provider is covered without a code
 * change; the three editor providers are the only exclusions.
 */
export function providerDispatchesToTerminal(type: AIProviderType): boolean {
    return !EDITOR_DISPATCH_PROVIDERS.has(type);
}

/** An editor chat has no terminal to watch, so one that did not take the prompt throws, as a terminal that fails does. */
export function chatTook(took: boolean, chat: string): void {
    if (!took) throw new Error(`Nothing was sent, because ${chat} did not open.`);
}

/** The project a prompt about this path runs in: the path's own in a terminal, the window's in an editor panel, which cannot change folder. */
export function dispatchRoot(target: string | undefined): string | undefined {
    return providerDispatchesToTerminal(getConfiguredProviderType()) ? getProjectRootForPath(target) : getProjectRoot();
}

/** What a prompt adds when its chat is open in another folder than the project it is about: an editor panel stays in the window's folder. */
export function elsewhereNote(root: string | undefined): string {
    return !root || root === dispatchRoot(root) ? '' : ` Work on the project at ${root}, not on the folder this chat is open in. Paths are relative to that project.`;
}
