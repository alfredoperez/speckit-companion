import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { getProjectRoot, hasSpecKitMarker, isInWindow } from './projectRoot';

const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target']);
/** `apps/web` and `services/billing/api` are found; anything deeper is not worth the walk. */
const MAX_DEPTH = 3;
const MAX_FOLDERS = 2000;

/** Folders with Spec Kit files inside a repository that has none at its own root, nearest first. */
export function nestedProjects(root: string): string[] {
    if (hasSpecKitMarker(root)) return [];
    const found: string[] = [];
    let level = [root];
    let seen = 0;
    for (let depth = 0; depth < MAX_DEPTH && level.length > 0; depth++) {
        const next: string[] = [];
        for (const parent of level) {
            let entries: fs.Dirent[];
            try {
                entries = fs.readdirSync(parent, { withFileTypes: true });
            } catch {
                continue;
            }
            for (const entry of entries) {
                // A linked folder reports itself as a link, so a loop is never followed.
                if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP.has(entry.name)) continue;
                if (++seen > MAX_FOLDERS) return found;
                const folder = path.join(parent, entry.name);
                (hasSpecKitMarker(folder) ? found : next).push(folder);
            }
        }
        level = next;
    }
    return found;
}

/** Adds the repository's own projects to the window; with several, asks which. */
export async function openNestedProjects(): Promise<void> {
    const root = getProjectRoot();
    const projects = root ? nestedProjects(root).filter(folder => !isInWindow(folder)) : [];
    if (!root || projects.length === 0) {
        void vscode.window.showInformationMessage('This repository has no other Spec Kit projects to open.');
        return;
    }
    const picked = projects.length === 1
        ? projects
        : (await vscode.window.showQuickPick(
            projects.map(folder => ({ label: path.relative(root, folder), folder, picked: true })),
            { canPickMany: true, placeHolder: 'Which projects should this window open?' },
        ))?.map(item => item.folder) ?? [];
    if (picked.length === 0) return;
    const count = vscode.workspace.workspaceFolders?.length ?? 0;
    vscode.workspace.updateWorkspaceFolders(count, 0, ...picked.map(folder => ({ uri: vscode.Uri.file(folder) })));
}
