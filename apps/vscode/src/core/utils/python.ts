import type { ExecFileOptions } from 'child_process';

type Done = (err: Error | null, stdout: string, stderr: string) => void;

/** Run one of the bundled scripts, reading what it prints as UTF-8 on every system. */
export function execPython(args: string[], options: ExecFileOptions, done: Done): void {
    const { execFile } = require('child_process');
    // A project can hold an older copy of the scripts, which prints in the Windows code page unless told not to.
    const utf8 = { ...options, env: { ...process.env, PYTHONUTF8: '1' } };
    execFile('python3', args, utf8, (err: Error | null, stdout: string, stderr: string) => {
        const code = (err as { code?: unknown } | null)?.code;
        // python.org's Windows installer has no `python3`, and the Store's stand-in for it exits 9009.
        if (process.platform === 'win32' && (code === 'ENOENT' || code === 9009)) {
            execFile('python', args, utf8, done);
        } else {
            done(err, stdout, stderr);
        }
    });
}
