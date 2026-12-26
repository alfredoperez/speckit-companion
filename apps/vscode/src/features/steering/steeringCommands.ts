import * as vscode from 'vscode';
import { SteeringManager } from './steeringManager';
import { SteeringExplorerProvider } from './steeringExplorerProvider';
import { Commands } from '../../core/constants';
import { reportSteeringOpened } from '../../core/telemetry';

/**
 * Register steering-related commands
 */
export function registerSteeringCommands(
    context: vscode.ExtensionContext,
    steeringManager: SteeringManager,
    steeringExplorer: SteeringExplorerProvider,
    outputChannel: vscode.OutputChannel
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.steering.open', async (uri: vscode.Uri) => {
            reportSteeringOpened();
            await vscode.commands.executeCommand('vscode.open', uri);
        }),

        vscode.commands.registerCommand('speckit.steering.create', async () => {
            await steeringManager.createCustom(steeringExplorer.project());
        }),

        vscode.commands.registerCommand('speckit.steering.refine', async (item: any) => {
            const uri = vscode.Uri.file(item.resourcePath);
            await steeringManager.refine(uri);
        }),

        vscode.commands.registerCommand('speckit.steering.delete', async (item: any) => {
            outputChannel.appendLine(`[Steering] Deleting: ${item.label}`);
            const result = await steeringManager.delete(item.label, item.resourcePath);
            if (!result.success && result.error) {
                vscode.window.showErrorMessage(result.error);
            }
        }),

        vscode.commands.registerCommand('speckit.steering.createUserRule', async () => {
            await steeringManager.createUserSteeringFile();
        }),

        vscode.commands.registerCommand('speckit.steering.createProjectRule', async () => {
            await steeringManager.createProjectSteeringFile(steeringExplorer.project());
        }),

        vscode.commands.registerCommand(Commands.steering.pickProject, () => steeringExplorer.pickProject()),

        vscode.commands.registerCommand('speckit.steering.refresh', async () => {
            outputChannel.appendLine('[Manual Refresh] Refreshing steering explorer...');
            steeringExplorer.refresh();
        }),

        // Agents refresh — merged into steering
        vscode.commands.registerCommand('speckit.agents.refresh', async () => {
            outputChannel.appendLine('[Manual Refresh] Refreshing steering explorer (agents)...');
            steeringExplorer.refresh();
        }),

        // Hooks refresh — merged into steering
        vscode.commands.registerCommand('speckit.hooks.refresh', async () => {
            outputChannel.appendLine('[Manual Refresh] Refreshing steering explorer (hooks)...');
            steeringExplorer.refresh();
        })
    );
}
