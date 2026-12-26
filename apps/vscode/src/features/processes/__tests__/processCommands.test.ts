import * as vscode from 'vscode';
import { registerProcessCommands } from '../processCommands';
import { runSpecifyExtensionAdd } from '../../../speckit/processExtensions';

jest.mock('../../../speckit/processExtensions', () => ({
    ...jest.requireActual('../../../speckit/processExtensions'),
    runSpecifyExtensionAdd: jest.fn(() => Promise.resolve('terminal')),
}));

const bugs = { refresh: jest.fn() };
const ideas = { refresh: jest.fn() };

function handlerFor(command: string): (...args: unknown[]) => unknown {
    const call = (vscode.commands.registerCommand as jest.Mock).mock.calls.find(c => c[0] === command);
    return call![1];
}

beforeEach(() => {
    jest.clearAllMocks();
    (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [{ uri: { fsPath: '/ws' }, name: 'ws' }];
    registerProcessCommands({ subscriptions: [] } as unknown as vscode.ExtensionContext, { bugs, ideas });
});

afterEach(() => {
    (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = undefined;
});

describe('the pane refresh commands', () => {
    it('refresh their own pane only', () => {
        handlerFor('speckit.bugs.refresh')();
        expect(bugs.refresh).toHaveBeenCalledTimes(1);
        expect(ideas.refresh).not.toHaveBeenCalled();

        handlerFor('speckit.ideas.refresh')();
        expect(ideas.refresh).toHaveBeenCalledTimes(1);
    });
});

describe('the install command', () => {
    it.each(['bug', 'assess'])('installs the %s extension in the project folder', async id => {
        await handlerFor('speckit.processes.installExtension')(id);
        expect(runSpecifyExtensionAdd).toHaveBeenCalledWith(id, '/ws');
    });

    it.each(['companion', 'bug; rm -rf ~', 'constructor', undefined, 42, { id: 'bug' }])(
        'does nothing for the unknown extension %p',
        async requested => {
            await handlerFor('speckit.processes.installExtension')(requested);
            expect(runSpecifyExtensionAdd).not.toHaveBeenCalled();
        },
    );

    it('hands back what the install returns, so the command can be awaited', async () => {
        await expect(handlerFor('speckit.processes.installExtension')('bug')).resolves.toBe('terminal');
    });
});

describe("a bug or idea row's menu", () => {
    const row = { label: 'Total is wrong', resourcePath: '/ws/.specify/bugs/total-wrong' };
    const remove = () => vscode.workspace.fs.delete as jest.Mock;

    beforeEach(() => {
        (vscode.workspace.fs as unknown as { delete: unknown }).delete = jest.fn().mockResolvedValue(undefined);
    });

    it('copies the folder path from the project root', async () => {
        await handlerFor('speckit.processes.copyPath')(row);
        expect(vscode.env.clipboard.writeText).toHaveBeenCalledWith('.specify/bugs/total-wrong');
    });

    it('deletes nothing until the person says so', async () => {
        (vscode.window.showWarningMessage as jest.Mock).mockResolvedValueOnce(undefined);
        await handlerFor('speckit.processes.delete')(row);
        expect(remove()).not.toHaveBeenCalled();

        await handlerFor('speckit.processes.delete')();
        expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(1);
    });

    it('deletes that folder and refreshes the panes', async () => {
        (vscode.window.showWarningMessage as jest.Mock).mockResolvedValueOnce('Delete');
        await handlerFor('speckit.processes.delete')(row);
        expect(remove()).toHaveBeenCalledWith(expect.objectContaining({ fsPath: row.resourcePath }), { recursive: true });
        expect(bugs.refresh).toHaveBeenCalled();
    });
});
