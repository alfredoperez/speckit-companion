import * as vscode from 'vscode';
import { Commands } from '../../core/constants';
import { getProjectRoot } from '../../core/projectRoot';
import { coerceProcessExtensionId, runSpecifyExtensionAdd, runSpecifyExtensionEnable } from '../../speckit/processExtensions';

interface Refreshable {
    refresh(): void;
}

/** The project a row names, else the window's. */
const projectOf = (project: unknown): string | undefined => (typeof project === 'string' ? project : getProjectRoot());

export function registerProcessCommands(
    context: vscode.ExtensionContext,
    panes: { bugs: Refreshable; ideas: Refreshable },
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand(Commands.bugsRefresh, () => panes.bugs.refresh()),
        vscode.commands.registerCommand(Commands.ideasRefresh, () => panes.ideas.refresh()),
        vscode.commands.registerCommand(Commands.processesInstallExtension, (requested?: unknown, project?: unknown) => {
            const id = coerceProcessExtensionId(requested);
            return id ? runSpecifyExtensionAdd(id, projectOf(project)) : undefined;
        }),
        vscode.commands.registerCommand(Commands.processesEnableExtension, (requested?: unknown, project?: unknown) => {
            const id = coerceProcessExtensionId(requested);
            return id ? runSpecifyExtensionEnable(id, projectOf(project)) : undefined;
        }),
    );
}
