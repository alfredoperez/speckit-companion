// Opens a project file in the person's own editor.

import { execFile } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { delimiter, join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { editorCommands } from './spec-rules.mjs';

const exec = promisify(execFile);
// An app started from the Dock has none of the shell's PATH, where `code` and its kind live.
const PATH = [process.env.PATH, '/usr/local/bin', '/opt/homebrew/bin'].filter(Boolean).join(delimiter);

const refuse = (message, status) => { throw Object.assign(new Error(message), { status }); };

/** The real path of a file a document names, looked for from the project root and then the spec's folder. Refuses whatever is outside the project, through a symlink too. */
export function projectFile(root, specId, filename) {
    if (typeof filename !== 'string' || !filename.trim()) refuse('No file was named.', 400);
    const realRoot = realpathSync(root);
    let outside = false;
    for (const base of [root, join(root, specId)]) {
        let file;
        try {
            file = realpathSync(resolve(base, filename));
        } catch {
            continue;
        }
        if (!file.startsWith(realRoot + sep)) outside = true;
        else if (statSync(file).isFile()) return file;
    }
    return outside ? refuse(`${filename} is outside this project, so the board does not open it.`, 403) : refuse(`${filename} is not in this project.`, 404);
}

/** Tries each editor command until one takes the file; answers with the program that did. */
export async function openInEditor(file, line, { env = process.env, run = exec } = {}) {
    for (const [bin, ...args] of editorCommands(file, { visual: env.VISUAL, editor: env.EDITOR, termProgram: env.TERM_PROGRAM, cursor: env.CURSOR_TRACE_ID }, line)) {
        try {
            await run(bin, args, { env: { ...env, PATH }, timeout: 10000, windowsHide: true });
            return bin;
        } catch { /* not installed here; the next one may be */ }
    }
    throw new Error('No editor command worked on this computer.');
}
