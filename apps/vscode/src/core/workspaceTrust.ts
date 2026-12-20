import * as vscode from 'vscode';
import { Views } from './constants';

/** Run `start` once the folder is trusted. Until then SpecKit only shows an empty Specs view, so its Restricted Mode notice appears. */
export async function startWhenTrusted(context: vscode.ExtensionContext, start: () => Promise<void>): Promise<void> {
    if (vscode.workspace.isTrusted) {
        return start();
    }
    // With no provider, VS Code replaces the notice with "There is no data provider registered".
    const emptySpecs = vscode.window.registerTreeDataProvider<vscode.TreeItem>(Views.explorer, {
        getChildren: () => [],
        getTreeItem: item => item,
    });
    context.subscriptions.push(
        emptySpecs,
        vscode.workspace.onDidGrantWorkspaceTrust(() => {
            emptySpecs.dispose();
            start().catch(err => {
                const detail = err instanceof Error ? err.message : String(err);
                void vscode.window.showErrorMessage(`SpecKit Companion failed to start: ${detail}. Reload the window to try again.`);
            });
        })
    );
}
