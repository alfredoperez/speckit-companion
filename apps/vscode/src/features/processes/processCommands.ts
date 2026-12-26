import * as path from 'path';
import * as vscode from 'vscode';
import { Commands } from '../../core/constants';
import { getOpenProjects, getProjectRoot, getProjectRootForPath, projectName } from '../../core/projectRoot';
import { NotificationUtils } from '../../core/utils/notificationUtils';
import { coerceProcessExtensionId, runSpecifyExtensionAdd, runSpecifyExtensionEnable } from '../../speckit/processExtensions';

interface ItemRow {
    label: string;
    resourcePath?: string;
}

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
        vscode.commands.registerCommand(Commands.processesCopyPath, async (row?: ItemRow) => {
            const root = getProjectRootForPath(row?.resourcePath);
            if (!row?.resourcePath || !root) return;
            const relative = path.relative(root, row.resourcePath).split(path.sep).join('/');
            await vscode.env.clipboard.writeText(relative);
            void NotificationUtils.showAutoDismissNotification(`Copied "${relative}"`);
        }),
        vscode.commands.registerCommand(Commands.processesDelete, async (row?: ItemRow) => {
            const root = getProjectRootForPath(row?.resourcePath);
            if (!row?.resourcePath || !root) return;
            const from = getOpenProjects().length > 1 ? ` from ${projectName(root)}` : '';
            const choice = await vscode.window.showWarningMessage(
                `Delete "${row.label}"${from}?`,
                { modal: true, detail: `This deletes the folder ${path.relative(root, row.resourcePath)} and every report in it. It cannot be undone.` },
                'Delete',
            );
            if (choice !== 'Delete') return;
            try {
                await vscode.workspace.fs.delete(vscode.Uri.file(row.resourcePath), { recursive: true });
            } catch (error) {
                void vscode.window.showErrorMessage(`Could not delete "${row.label}": ${error instanceof Error ? error.message : String(error)}`);
            }
            panes.bugs.refresh();
            panes.ideas.refresh();
        }),
    );
}
