import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

export interface TempProjects {
    /** Makes a folder holding the given sub-folders. */
    make(name: string, ...entries: string[]): string;
    open(...roots: string[]): void;
    dispose(): void;
}

/** Real folders on disk that a test can open as workspace folders. */
export function tempProjects(): TempProjects {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'projects-')));
    const open = (...roots: string[]): void => {
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = roots.length
            ? roots.map(root => ({ uri: vscode.Uri.file(root), name: path.basename(root) }))
            : undefined;
    };
    return {
        make(name, ...entries) {
            const root = path.join(base, name);
            fs.mkdirSync(root, { recursive: true });
            entries.forEach(entry => fs.mkdirSync(path.join(root, entry), { recursive: true }));
            return root;
        },
        open,
        dispose() {
            open();
            fs.rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
        },
    };
}

/** Points the mocked `workspace.fs` at the disk, for code that finds or deletes specs through it. */
export function useRealDisk(): void {
    const disk = vscode.workspace.fs as unknown as Record<'stat' | 'readDirectory' | 'delete', jest.Mock>;
    disk.stat.mockImplementation(async (uri: vscode.Uri) => fs.statSync(uri.fsPath));
    disk.readDirectory.mockImplementation(async (uri: vscode.Uri) => fs.readdirSync(uri.fsPath, { withFileTypes: true })
        .map(entry => [entry.name, entry.isDirectory() ? vscode.FileType.Directory : vscode.FileType.File]));
    disk.delete.mockImplementation(async (uri: vscode.Uri) => fs.rmSync(uri.fsPath, { recursive: true }));
}
