import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { nestedProjects, openNestedProjects } from '../nestedProjects';

describe('projects inside a repository', () => {
    let repo: string;
    const add = (...folders: string[]) => folders.forEach(folder => fs.mkdirSync(path.join(repo, folder), { recursive: true }));
    const found = () => nestedProjects(repo).map(folder => path.relative(repo, folder).split(path.sep).join('/')).sort();

    beforeEach(() => { repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'nested-'))); });
    afterEach(() => {
        fs.rmSync(repo, { recursive: true, force: true });
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = undefined;
    });

    it('finds the projects in its folders, and none in installed packages or hidden folders', () => {
        add('apps/web/.specify', 'services/billing/api/.specify', 'node_modules/kit/.specify', '.cache/x/.specify', 'docs');
        expect(found()).toEqual(['apps/web', 'services/billing/api']);
    });

    it('finds none when the repository is itself a project', () => {
        add('.specify', 'apps/web/.specify');
        expect(found()).toEqual([]);
    });

    it('adds the picked projects beside the folder that is open', async () => {
        add('apps/web/.specify', 'apps/api/.specify');
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [{ uri: { fsPath: repo }, name: 'repo' }];
        const update = jest.fn();
        (vscode.workspace as unknown as { updateWorkspaceFolders: unknown }).updateWorkspaceFolders = update;
        (vscode.window.showQuickPick as jest.Mock).mockImplementationOnce(async (items: Array<{ label: string }>) => items.filter(i => i.label.endsWith('web')));
        await openNestedProjects();
        expect(update).toHaveBeenCalledWith(1, 0, { uri: expect.objectContaining({ fsPath: path.join(repo, 'apps/web') }) });
    });
});
