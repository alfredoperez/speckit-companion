import * as vscode from 'vscode';
import { Commands } from '../../core/constants';
import { getOpenProjects, getProjectRoot, projectName } from '../../core/projectRoot';
import { processExtensionInfo, type ProcessExtensionId } from '../../speckit/processExtensions';
import type { ProcessCreateKind } from '../../protocol/processCreate';

const INSTALL = 'Install';
const TURN_ON = 'Turn it on';

const NEEDS: Record<ProcessCreateKind, { id: ProcessExtensionId; message: string }> = {
    bug: { id: 'bug', message: "Starting a bug needs Spec Kit's bug extension." },
    idea: { id: 'assess', message: "Assessing an idea needs Spec Kit's assess extension." },
};

/** Asks only while several projects are open; undefined when the person backs out. */
async function pickProject(window: string, question: string): Promise<string | undefined> {
    const projects = getOpenProjects();
    if (projects.length < 2) return window;
    const choice = await vscode.window.showQuickPick(
        projects.map(root => ({ label: projectName(root), description: root, root })),
        { placeHolder: question },
    );
    return choice?.root;
}

export function registerProcessCreateCommands(
    context: vscode.ExtensionContext,
    provider: { show(kind: ProcessCreateKind, root: string): void },
): void {
    const open = async (kind: ProcessCreateKind): Promise<void> => {
        const window = getProjectRoot();
        if (!window) {
            void vscode.window.showErrorMessage('Open a project folder to start a bug or an idea.');
            return;
        }
        const root = await pickProject(window, `Which project is the ${kind} for?`);
        if (!root) return;
        const { id, message } = NEEDS[kind];
        const extension = processExtensionInfo(root, id);
        if (extension.state === 'absent') {
            if (await vscode.window.showWarningMessage(message, INSTALL) === INSTALL) {
                await vscode.commands.executeCommand(Commands.processesInstallExtension, id, root);
            }
            return;
        }
        if (extension.disabled) {
            if (await vscode.window.showWarningMessage(`${message} It is turned off.`, TURN_ON) === TURN_ON) {
                await vscode.commands.executeCommand(Commands.processesEnableExtension, id, root);
            }
            return;
        }
        provider.show(kind, root);
    };

    context.subscriptions.push(
        vscode.commands.registerCommand(Commands.bugsCreate, () => open('bug')),
        vscode.commands.registerCommand(Commands.ideasCreate, () => open('idea')),
    );
}
