import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { getConfiguredProviderType, getProviderDisplayName } from '../ai-providers/aiProvider';
import type { AIProviderType } from '../ai-providers/aiProvider';
import { detectHostIde } from '../ai-providers/ideChatProvider';
import { providerForAgent, resolveIntegrationProvider, resolveSpecKitAgent } from './specKitAgent';
import { parseIntegrationAgent } from './specKitUpgrade';
import { SETUP_ID_PATTERN } from '../protocol/setup';
import { getProjectRoot } from '../core/projectRoot';

const KEPT_KEY = 'speckit.integrationProviderKept';

/** Makes `target` the assistant Companion sends to, in the settings that hold the choice now. */
async function setProvider(target: AIProviderType): Promise<void> {
    const config = vscode.workspace.getConfiguration('speckit');
    const scope = config.inspect('aiProvider')?.workspaceValue !== undefined
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global;
    await config.update('aiProvider', target, scope);
}

/** The provider Companion would send to with this agent as the project's default: the one it uses now, one it can switch to, or none. */
export function followedProvider(agent: string): AIProviderType | undefined {
    const configured = getConfiguredProviderType();
    return resolveIntegrationProvider(configured, detectHostIde(), agent)
        ?? (resolveSpecKitAgent(configured, detectHostIde()) === agent && providerForAgent(agent) ? configured : undefined);
}

/** Sends to the project's new default agent from now on, when Companion can. */
export async function followIntegration(agent: string): Promise<void> {
    const target = resolveIntegrationProvider(getConfiguredProviderType(), detectHostIde(), agent);
    if (target) { await setProvider(target); }
}

function readIntegrationAgent(root: string, log: (message: string) => void): string | undefined {
    let text: string;
    try {
        text = fs.readFileSync(path.join(root, '.specify', 'integration.json'), 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            log('[integration] Could not read .specify/integration.json; no provider suggestion');
        }
        return undefined;
    }
    const agent = parseIntegrationAgent(text);
    if (!agent) { log('[integration] .specify/integration.json is not valid JSON or names no default integration; no provider suggestion'); }
    return agent;
}

function keptPairs(context: vscode.ExtensionContext): string[] {
    const value = context.workspaceState.get<unknown>(KEPT_KEY);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Says once that Companion has no way to send to the project's own agent, and where it sends instead. */
async function sayItCannotSend(context: vscode.ExtensionContext, configured: AIProviderType, agent: string): Promise<void> {
    const pair = `${agent}|none`;
    // A message draws links, and the name comes from a file of the project.
    if (agent === 'none' || !SETUP_ID_PATTERN.test(agent) || providerForAgent(agent) || resolveSpecKitAgent(configured, detectHostIde()) === agent || keptPairs(context).includes(pair)) { return; }
    await context.workspaceState.update(KEPT_KEY, [...keptPairs(context), pair]);
    void vscode.window.showInformationMessage(
        `This project is set up for "${agent}", and SpecKit Companion can't send to it. It keeps sending to ${getProviderDisplayName(configured)}.`);
}

/** Suggests the provider the project's Spec Kit integration names; only a Switch click changes the setting. */
export async function suggestIntegrationProvider(context: vscode.ExtensionContext, outputChannel: vscode.OutputChannel): Promise<void> {
    const log = (message: string) => outputChannel.appendLine(message);
    const root = getProjectRoot();
    if (!root) { return; }

    const agent = readIntegrationAgent(root, log);
    if (!agent) { return; }

    const configured = getConfiguredProviderType();
    const target = resolveIntegrationProvider(configured, detectHostIde(), agent);
    if (!target) {
        await sayItCannotSend(context, configured, agent);
        return;
    }

    const pair = `${agent}|${configured}`;
    if (keptPairs(context).includes(pair)) { return; }

    const configuredName = getProviderDisplayName(configured);
    const targetName = getProviderDisplayName(target);
    const switchLabel = `Switch to ${targetName}`;
    const keepLabel = `Keep ${configuredName}`;

    try {
        const choice = await vscode.window.showInformationMessage(
            `This project was set up with Spec Kit for ${targetName}, but SpecKit Companion is using ${configuredName}.`,
            switchLabel,
            keepLabel
        );
        if (choice === switchLabel) {
            await setProvider(target);
            log(`[integration] Switched speckit.aiProvider to ${target} to match project integration ${agent}`);
            return;
        }
        await context.workspaceState.update(KEPT_KEY, [...keptPairs(context), pair]);
    } catch {
        log('[integration] Could not apply the provider choice; the suggestion will show again');
    }
}
