// How a project keeps its specs, read from git and the extension registry. Nothing is saved for it.
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { SpecKeeping } from '../../protocol/setup';

/** Exit code and output of one git command; it never throws. */
function git(root: string, ...args: string[]): Promise<{ code: number; out: string }> {
    return new Promise(resolve => {
        execFile('git', args, { cwd: root, timeout: 5000, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } }, (error, out) =>
            resolve({ code: error ? (typeof error.code === 'number' ? error.code : 128) : 0, out }));
    });
}

const PLAIN = /^[A-Za-z0-9._][A-Za-z0-9._/-]*$/;

/** The spec folders this project has, as plain paths a `.gitignore` line and a command can hold; the first one when it has none yet. */
function specFolders(root: string, configured: string[]): string[] {
    const plain = configured.map(folder => folder.replace(/\/\*$/, '')).filter(folder => PLAIN.test(folder) && !folder.split('/').includes('..'));
    const there = plain.filter(folder => fs.existsSync(path.join(root, folder)));
    return there.length ? there : plain.slice(0, 1);
}

export async function readKeeping(root: string, configured: string[], reconcile: boolean): Promise<SpecKeeping> {
    const folders = specFolders(root, configured);
    // Asked about a file that is not there, since git calls no committed file ignored.
    const asked = await Promise.all(folders.map(folder => git(root, 'check-ignore', '-q', '--', `${folder}/new-spec/spec.md`)));
    const kept = folders.filter((_, index) => asked[index].code !== 0);
    const tracked = folders.length ? (await git(root, 'ls-files', '--', ...folders)).out.trim() !== '' : false;
    return {
        way: folders.length && !kept.length ? 'constitution' : reconcile ? 'back' : 'forward',
        kept, tracked, folders, git: asked.every(answer => answer.code < 2),
    };
}

/** Adds the spec folders git does not ignore yet to the project's `.gitignore`, the one file this ever changes. */
export function ignoreSpecs(root: string, { kept }: SpecKeeping): void {
    const file = path.join(root, '.gitignore');
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    // Git does not read a linked one, and the file it leads to may be outside the project.
    if (stat && !stat.isFile()) { throw new Error('.gitignore is not a plain file'); }
    const gap = stat?.size ? (fs.readFileSync(file, 'utf8').endsWith('\n') ? '\n' : '\n\n') : '';
    fs.appendFileSync(file, `${gap}${ignoreLines(kept)}\n`);
}

const ignoreLines = (folders: string[]) => ['# Specs stay on this machine', ...folders.map(folder => `/${folder}/`)].join('\n');
