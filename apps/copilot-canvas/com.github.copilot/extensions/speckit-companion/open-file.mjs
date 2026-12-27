// Opens a project file in the person's own editor.

import { execFileSync, spawn } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { delimiter, join, resolve, sep } from 'node:path';
import { editorCommands } from './spec-rules.mjs';

// Some editors exit only when their window closes, so one still running after this long has opened the file.
const OPENED_AFTER_MS = 3000;
// An app started from the Dock has none of the shell's PATH, where `code` and its kind live.
const PATH = [process.env.PATH, '/usr/local/bin', '/opt/homebrew/bin'].filter(Boolean).join(delimiter);

const refuse = (message, status) => { throw Object.assign(new Error(message), { status }); };

/** The first project file whose path ends with this one, for a document that names only `pay.ts`. */
function endingWith(root, filename) {
    const ending = filename.split(/[\\/]/).filter(part => part && part !== '.').join('/');
    if (/[*?[\]{}!]/.test(ending) || ending.split('/').includes('..')) return [];
    try {
        return execFileSync('git', ['-C', root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', `:(glob)**/${ending}`], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean).slice(0, 1);
    } catch {
        return [];
    }
}

/** The real path of a file a document names, looked for from the project root, the spec's folder, then by its ending. Refuses whatever is outside the project, through a symlink too. */
export function projectFile(root, specId, filename) {
    if (typeof filename !== 'string' || !filename.trim()) refuse('No file was named.', 400);
    const realRoot = realpathSync(root);
    let outside = false;
    const inside = path => {
        try {
            const file = realpathSync(path);
            if (!file.startsWith(realRoot + sep)) outside = true;
            else if (statSync(file).isFile()) return file;
        } catch { /* not there */ }
        return null;
    };
    const named = inside(resolve(root, filename)) ?? inside(resolve(root, specId, filename));
    if (named) return named;
    const [found] = outside ? [] : endingWith(root, filename);
    const file = found && inside(join(root, found));
    if (file) return file;
    return outside ? refuse(`${filename} is outside this project, so the board does not open it.`, 403) : refuse(`${filename} is not in this project.`, 404);
}

/** Start a program that outlives the board. True once it exits well or keeps running, false when it is not installed or fails. */
function start(bin, args, env) {
    return new Promise(done => {
        try {
            const child = spawn(bin, args, { env, detached: true, stdio: 'ignore' });
            const timer = setTimeout(done, OPENED_AFTER_MS, true);
            const end = ok => { clearTimeout(timer); done(ok); };
            child.on('error', () => end(false));
            child.on('exit', code => end(code === 0));
            child.unref();
        } catch {
            done(false);
        }
    });
}

/** Tries each editor command until one takes the file; answers with the program that did. */
export async function openInEditor(file, line, env = process.env) {
    const commands = editorCommands(file, { visual: env.VISUAL, editor: env.EDITOR, termProgram: env.TERM_PROGRAM, cursor: env.CURSOR_TRACE_ID }, line);
    for (const [bin, ...args] of [...commands, ['notepad', file]]) {
        if (await start(bin, args, { ...env, PATH })) return bin;
    }
    throw new Error('No editor command worked on this computer.');
}
