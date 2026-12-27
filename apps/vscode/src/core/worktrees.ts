import * as fs from 'fs';
import * as path from 'path';
import type { GitRunner } from 'speckit-viewer/node/git';
import { getOpenProjects, samePath } from './projectRoot';

export const WORKTREES_TIMEOUT_MS = 1500;

/** Another checkout of the project's repository, and the label its specs carry. */
export interface Worktree {
    path: string;
    tag: string;
}

/** Entries of `git worktree list --porcelain -z`, without bare or prunable ones. */
export function parseWorktreeList(output: string): Worktree[] {
    const worktrees: Worktree[] = [];
    for (const record of output.split('\0\0')) {
        const fields = record.split('\0').filter(Boolean);
        const dir = fields.find(f => f.startsWith('worktree '))?.slice('worktree '.length);
        if (!dir || fields.some(f => f === 'bare' || f.startsWith('prunable'))) continue;
        const branch = fields.find(f => f.startsWith('branch '))?.slice('branch '.length).replace(/^refs\/heads\//, '');
        worktrees.push({ path: dir, tag: branch || path.basename(dir) });
    }
    return worktrees;
}

/** As git prints a path: symlinks followed, and on Windows the long name in the case it has on disk. */
function realPath(p: string): string {
    try {
        return fs.realpathSync.native(p);
    } catch {
        return path.resolve(p);
    }
}

/** The project's other worktrees that are not open projects themselves, at the project's subfolder inside each; none when git fails. */
export async function listOtherWorktrees(projectRoot: string, git: GitRunner): Promise<Worktree[]> {
    try {
        const [list, top] = await Promise.all([
            git(['worktree', 'list', '--porcelain', '-z'], projectRoot),
            git(['rev-parse', '--show-toplevel'], projectRoot),
        ]);
        const sub = path.relative(realPath(top.trim()), realPath(projectRoot));
        const listed = [projectRoot, ...getOpenProjects()].map(realPath);
        return parseWorktreeList(list)
            .map(w => ({ ...w, path: path.join(w.path, sub) }))
            .filter(w => fs.existsSync(w.path) && !listed.some(root => samePath(realPath(w.path), root)));
    } catch {
        return [];
    }
}

/** The other checkout a folder is in: outside the project, or under a nested worktree's own `.git`. Undefined inside the project. */
export function otherCheckoutOf(projectRoot: string, dir: string): string | undefined {
    for (let d = path.resolve(dir); ; d = path.dirname(d)) {
        if (samePath(d, projectRoot)) return undefined;
        if (fs.existsSync(path.join(d, '.git')) || path.dirname(d) === d) return d;
    }
}

/** The project's folder in the checkout a spec is in: the project itself, or its counterpart in another worktree. */
export function projectRootIn(projectRoot: string, dir: string): string {
    const checkout = otherCheckoutOf(projectRoot, dir);
    if (!checkout) return projectRoot;
    // The spec's own project says so itself, also when this window has another project of the same repository open.
    for (let d = path.resolve(dir); d.startsWith(checkout); d = path.dirname(d)) {
        if (fs.existsSync(path.join(d, '.specify'))) return d;
        if (samePath(d, checkout)) break;
    }
    let top = path.resolve(projectRoot);
    while (!fs.existsSync(path.join(top, '.git')) && path.dirname(top) !== top) top = path.dirname(top);
    const counterpart = path.join(checkout, path.relative(top, projectRoot));
    return fs.existsSync(counterpart) ? counterpart : checkout;
}

export function isInOtherCheckout(projectRoot: string, dir: string): boolean {
    return otherCheckoutOf(projectRoot, dir) !== undefined;
}

/** The label of the other checkout a folder is in, the same one its specs carry in the list; undefined inside the project. */
export async function otherWorktreeTag(projectRoot: string, dir: string, git: GitRunner): Promise<string | undefined> {
    const checkout = otherCheckoutOf(projectRoot, dir);
    if (!checkout) return undefined;
    const branch = await git(['branch', '--show-current'], checkout).catch(() => '');
    return branch.trim() || path.basename(checkout) || checkout;
}
