import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { registerProcessCreateCommands } from '../processCreateCommands';
import { processExtensionInfo } from '../../../speckit/processExtensions';

jest.mock('../../../speckit/processExtensions', () => ({
    processExtensionInfo: jest.fn(),
}));

const info = processExtensionInfo as jest.Mock;
const state = {
    mockReturnValue: (found: string, disabled = false) => info.mockReturnValue({ state: found, disabled, foreign: false }),
};
const provider = { show: jest.fn() };

function handlerFor(command: string): () => Promise<void> {
    const call = (vscode.commands.registerCommand as jest.Mock).mock.calls.find(c => c[0] === command);
    return call![1];
}

beforeEach(() => {
    jest.clearAllMocks();
    (vscode.window.showWarningMessage as jest.Mock).mockResolvedValue(undefined);
    (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [{ uri: { fsPath: '/ws' }, name: 'ws' }];
    registerProcessCreateCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, provider);
});

afterEach(() => {
    (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = undefined;
});

describe.each([
    ['speckit.bugs.create', 'bug', 'bug', "Starting a bug needs Spec Kit's bug extension."],
    ['speckit.ideas.create', 'idea', 'assess', "Assessing an idea needs Spec Kit's assess extension."],
])('%s', (command, kind, extensionId, warning) => {
    it.each(['present', 'unknown'])('opens the screen when the extension is %s', async found => {
        state.mockReturnValue(found);
        await handlerFor(command)();

        expect(info).toHaveBeenCalledWith('/ws', extensionId);
        expect(provider.show).toHaveBeenCalledWith(kind, '/ws');
        expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    });

    it('offers the install and opens nothing when the extension is missing', async () => {
        state.mockReturnValue('absent');
        await handlerFor(command)();

        expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(warning, 'Install');
        expect(provider.show).not.toHaveBeenCalled();
        expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
    });

    it('runs the install for its extension when Install is chosen', async () => {
        state.mockReturnValue('absent');
        (vscode.window.showWarningMessage as jest.Mock).mockResolvedValue('Install');
        await handlerFor(command)();

        expect(vscode.commands.executeCommand).toHaveBeenCalledWith('speckit.processes.installExtension', extensionId, '/ws');
        expect(provider.show).not.toHaveBeenCalled();
    });

    it('offers to turn a disabled extension on and opens nothing', async () => {
        state.mockReturnValue('present', true);
        (vscode.window.showWarningMessage as jest.Mock).mockResolvedValue('Turn it on');
        await handlerFor(command)();

        expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(`${warning} It is turned off.`, 'Turn it on');
        expect(vscode.commands.executeCommand).toHaveBeenCalledWith('speckit.processes.enableExtension', extensionId, '/ws');
        expect(provider.show).not.toHaveBeenCalled();
    });

    it('says a project folder is needed and opens nothing without one', async () => {
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = undefined;
        await handlerFor(command)();

        expect(vscode.window.showErrorMessage).toHaveBeenCalled();
        expect(info).not.toHaveBeenCalled();
        expect(provider.show).not.toHaveBeenCalled();
    });

    it('asks which project when several are open, and opens nothing when the person backs out', async () => {
        const roots = ['api', 'web'].map(name => fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`)));
        for (const root of roots) fs.mkdirSync(path.join(root, '.specify'));
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = roots.map(root => ({ uri: { fsPath: root }, name: path.basename(root) }));
        state.mockReturnValue('present');
        const pick = vscode.window.showQuickPick as jest.Mock;
        pick.mockResolvedValueOnce(undefined);
        await handlerFor(command)();
        expect(provider.show).not.toHaveBeenCalled();

        pick.mockImplementationOnce(async (items: Array<{ root: string }>) => items[1]);
        await handlerFor(command)();
        expect(provider.show).toHaveBeenCalledWith(kind, roots[1]);
        roots.forEach(root => fs.rmSync(root, { recursive: true }));
    });

    it('returns a promise so the command can be awaited', () => {
        state.mockReturnValue('present');
        expect(handlerFor(command)()).toBeInstanceOf(Promise);
    });
});
