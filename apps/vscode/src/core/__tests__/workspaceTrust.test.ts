import * as vscode from 'vscode';
import { startWhenTrusted } from '../workspaceTrust';

const { __grantWorkspaceTrust } = vscode as typeof vscode & { __grantWorkspaceTrust: () => void };
const workspace = vscode.workspace as { isTrusted: boolean };

describe('startWhenTrusted', () => {
    const registerTree = vscode.window.registerTreeDataProvider as jest.Mock;
    const releaseView = jest.fn();
    let context: vscode.ExtensionContext;
    let start: jest.Mock;

    beforeEach(() => {
        registerTree.mockReset().mockReturnValue({ dispose: releaseView });
        releaseView.mockReset();
        context = { subscriptions: [] } as Partial<vscode.ExtensionContext> as vscode.ExtensionContext;
        start = jest.fn().mockResolvedValue(undefined);
    });

    afterEach(() => {
        context.subscriptions.forEach(d => d.dispose());
        workspace.isTrusted = true;
    });

    it('starts at once in a trusted folder, with no stand-in Specs view', async () => {
        await startWhenTrusted(context, start);

        expect(start).toHaveBeenCalledTimes(1);
        expect(registerTree).not.toHaveBeenCalled();
    });

    it('shows only an empty Specs view before the folder is trusted', async () => {
        workspace.isTrusted = false;

        await startWhenTrusted(context, start);

        expect(start).not.toHaveBeenCalled();
        expect(registerTree).toHaveBeenCalledTimes(1);
        const [view, provider] = registerTree.mock.calls[0];
        expect(view).toBe('speckit.views.explorer');
        expect(provider.getChildren()).toEqual([]);
    });

    it('starts once when trust is granted, after letting go of the empty view', async () => {
        workspace.isTrusted = false;
        await startWhenTrusted(context, start);

        __grantWorkspaceTrust();

        expect(start).toHaveBeenCalledTimes(1);
        expect(releaseView.mock.invocationCallOrder[0]).toBeLessThan(start.mock.invocationCallOrder[0]);
    });

    it('says so when starting after trust fails', async () => {
        workspace.isTrusted = false;
        start.mockRejectedValue(new Error('no detector'));
        await startWhenTrusted(context, start);

        __grantWorkspaceTrust();
        await new Promise(setImmediate);

        expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('no detector'));
    });
});
