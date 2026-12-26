import * as vscode from 'vscode';
import { PROJECT_SETUP_COMMAND, Views } from './constants';

const MANAGE_TRUST = 'Manage Workspace Trust';

/** Run `start` once the folder is trusted. Until then SpecKit shows an empty Specs view, so its Restricted Mode notice appears, and Project setup says it has to wait. */
export async function startWhenTrusted(context: vscode.ExtensionContext, start: () => Promise<void>): Promise<void> {
    if (vscode.workspace.isTrusted) {
        return start();
    }
    // With no provider, VS Code replaces the notice with "There is no data provider registered".
    const emptySpecs = vscode.window.registerTreeDataProvider<vscode.TreeItem>(Views.explorer, {
        getChildren: () => [],
        getTreeItem: item => item,
    });
    const setupCommand = vscode.commands.registerCommand(PROJECT_SETUP_COMMAND, async () => {
        const choice = await vscode.window.showWarningMessage(
            'Project setup needs a trusted folder. Trust this one first, then open it again.', MANAGE_TRUST);
        if (choice === MANAGE_TRUST) { await vscode.commands.executeCommand('workbench.trust.manage'); }
    });
    const setupRow = new vscode.TreeItem('Project setup');
    setupRow.description = 'Trust this folder first';
    setupRow.iconPath = new vscode.ThemeIcon('package');
    setupRow.command = { command: PROJECT_SETUP_COMMAND, title: 'Open Project setup' };
    const settings = vscode.window.registerTreeDataProvider<vscode.TreeItem>(Views.settings, {
        getChildren: () => [setupRow],
        getTreeItem: item => item,
    });
    const standIns = [emptySpecs, settings, setupCommand];
    context.subscriptions.push(
        ...standIns,
        vscode.workspace.onDidGrantWorkspaceTrust(() => {
            standIns.forEach(standIn => standIn.dispose());
            start().catch(err => {
                const detail = err instanceof Error ? err.message : String(err);
                void vscode.window.showErrorMessage(`SpecKit Companion failed to start: ${detail}. Reload the window to try again.`);
            });
        })
    );
}
