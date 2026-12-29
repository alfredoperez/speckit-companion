// How a project keeps its specs, read from git and the extension registry. Nothing is saved for it.
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { SpecKeeping, ignoreLines } from '../../protocol/setup';

/** Exit code and output of one git command; it never throws. */
function git(root: string, ...args: string[]): Promise<{ code: number; out: string }> {
    return new Promise(resolve => {
        execFile('git', args, { cwd: root, timeout: 5000, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } }, (error, out) =>
            resolve({ code: error ? (typeof error.code === 'number' ? error.code : 128) : 0, out }));
    });
}

const PLAIN = /^[A-Za-z0-9._][A-Za-z0-9._/-]*$/;

/** The configured spec folders as plain paths a `.gitignore` line and a command can hold, and those that are none. */
function specFolders(root: string, configured: string[]): { folders: string[]; unread: string[] } {
    const plain = new Set<string>();
    const unread: string[] = [];
    for (const setting of configured) {
        const folder = path.posix.normalize(setting.replace(/\/\*$/, '')).replace(/\/$/, '');
        const usable = PLAIN.test(folder) && folder !== '.' && !folder.startsWith('..');
        const link = usable && fs.lstatSync(path.join(root, folder), { throwIfNoEntry: false })?.isSymbolicLink();
        if (usable && !link) { plain.add(folder); } else { unread.push(setting); }
    }
    const there = [...plain].filter(folder => fs.existsSync(path.join(root, folder)));
    return { folders: there.length ? there : [...plain].slice(0, 1), unread };
}

export async function readKeeping(root: string, configured: string[], reconcile: boolean): Promise<SpecKeeping> {
    const { folders, unread } = specFolders(root, configured);
    const [inside, ...asked] = await Promise.all([
        git(root, 'rev-parse', '--is-inside-work-tree'),
        // Asked about a file that is not there, since git calls no committed file ignored.
        ...folders.map(folder => git(root, 'check-ignore', '-q', '--', `${folder}/new-spec/spec.md`)),
    ]);
    const committed = await Promise.all(folders.map(folder => git(root, 'ls-files', '--', folder)));
    const kept = folders.filter((_, index) => asked[index].code === 1);
    // Git answers neither way about a folder that is a repository of its own.
    const refused = inside.code === 0 ? folders.filter((_, index) => asked[index].code > 1) : [];
    const allIgnored = folders.length > 0 && asked.every(answer => answer.code === 0) && !unread.length;
    return {
        way: allIgnored ? 'constitution' : reconcile ? 'back' : 'forward',
        kept, ignored: folders.filter((_, index) => asked[index].code === 0), unread: [...unread, ...refused], git: inside.code === 0,
        tracked: folders.filter((_, index) => committed[index].out.trim() !== ''),
    };
}

/** Adds the spec folders git does not ignore yet to the project's `.gitignore`, the one file this ever changes. */
export function ignoreSpecs(root: string, kept: string[]): void {
    const file = path.join(root, '.gitignore');
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    // Git does not read a linked one, and the file it leads to may be outside the project.
    if (stat && !stat.isFile()) { throw new Error('.gitignore is not a plain file'); }
    const gap = stat?.size ? (fs.readFileSync(file, 'utf8').endsWith('\n') ? '\n' : '\n\n') : '';
    fs.appendFileSync(file, `${gap}${ignoreLines(kept)}\n`);
}
