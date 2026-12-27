// The run record the board keeps where nothing else can: a step it sent, once that chat turn ended with the step's document written.

import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { PIPELINE_STEPS, deriveStepBadges, parseSpecContext, statusFromSteps, statusRank } from './spec-rules.mjs';
import { recordHandChecks } from './vendor/viewer-core.mjs';

const FILE = '.spec-context.json';
const FINISHED = new Set(['completed', 'archived']);
const LOCK_ABANDONED_MS = 30000;
/** What `recordStep` returns while another writer holds the record's lock. */
export const BUSY = 'busy';

// Python's `Path.resolve()`, as `specContextWriter.ts` has it: symlinks followed as far as the path exists, and on Windows the spelling on disk.
function realPath(target) {
    const real = process.platform === 'win32' ? realpathSync.native : realpathSync;
    const abs = resolve(target);
    const trailing = [];
    for (let head = abs; ;) {
        try {
            return join(real(head), ...trailing);
        } catch {
            const parent = dirname(head);
            if (parent === head) return abs;
            trailing.unshift(basename(head));
            head = parent;
        }
    }
}

function lockRoot() {
    try {
        if (process.platform !== 'win32' && statSync('/tmp').isDirectory()) return '/tmp';
    } catch { /* no /tmp: use what this process was given */ }
    return tmpdir();
}

/** Where the cross-process lock for one record lives; must match `specContextLockPath` and `spec_context._lock_path`. */
export function recordLockPath(target) {
    const key = createHash('sha256').update(realPath(target), 'utf8').digest('hex').slice(0, 32);
    return join(lockRoot(), 'speckit-companion-locks', `${key}.lock`);
}

function pidScope() {
    try {
        return `${hostname()}.${statSync('/proc/self/ns/pid').ino}`;
    } catch {
        return hostname();
    }
}

// A holder is gone only when its pid is from this scope and no longer exists; anything unanswerable is not "gone".
function ownerIsGone(owner) {
    const [pid, scope, nonce] = owner.split(':');
    if (nonce === undefined || scope !== pidScope() || !(Number(pid) > 0)) return false;
    try {
        process.kill(Number(pid), 0);
        return false;
    } catch (error) {
        return error.code === 'ESRCH';
    }
}

const read = (path) => {
    try {
        return readFileSync(path, 'utf8');
    } catch {
        return null;
    }
};

const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Take the lock the other writers take: a token to release it with, null to write unlocked, false when a live writer holds it. */
function acquireLock(target) {
    const lock = recordLockPath(target);
    try {
        mkdirSync(dirname(lock), { recursive: true });
    } catch {
        return null;
    }
    try {
        chmodSync(dirname(lock), 0o1777);
    } catch { /* not ours to change */ }
    const token = `${process.pid}:${pidScope()}:${randomBytes(8).toString('hex')}`;
    for (let attempt = 0, denied = 0; attempt < 2; attempt++) {
        try {
            writeFileSync(lock, token, { flag: 'wx' });
            return token;
        } catch (error) {
            // Windows answers EPERM for a lock that is being removed this moment. After a second it is a folder we may not write to.
            if (process.platform === 'win32' && error.code === 'EPERM' && denied++ < 50) {
                pause(20);
                attempt--;
                continue;
            }
            if (error.code !== 'EEXIST') return null;
        }
        const owner = read(lock);
        const abandoned = Date.now() - (statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) >= LOCK_ABANDONED_MS;
        if (owner === null || !(ownerIsGone(owner) || abandoned)) return false;
        try {
            // Tried once: by a second try, another writer may have taken the lock.
            if (read(lock) === owner) unlinkSync(lock);
        } catch { /* someone else reclaimed it first */ }
    }
    return false;
}

function releaseLock(target, token) {
    const lock = recordLockPath(target);
    try {
        // Windows refuses while another writer reads the lock. `rmSync` tries again, but only with `recursive`.
        if (token && read(lock) === token) rmSync(lock, { recursive: true, maxRetries: 10, retryDelay: 20 });
    } catch { /* already gone */ }
}

// Only a missing file means there is no record; any other read error means there may be one, so nothing is written.
function readRecord(target) {
    try {
        return { text: readFileSync(target, 'utf8') };
    } catch (error) {
        return error.code === 'ENOENT' ? { text: null } : { unreadable: true };
    }
}

const stepLevel = e => e && e.substep == null && e.task == null;
const entry = (step, kind, at) => ({ step, substep: null, kind, by: 'extension', at });
// A record moves only forward: never out of a finished or unknown status, never to a status or step it is already at or past.
const mayAdvance = (existing, step, status) => !FINISHED.has(existing.status) && statusRank(existing.status) >= 0 && statusRank(existing.status) < statusRank(status)
    && (step === 'converge' || PIPELINE_STEPS.indexOf(existing.currentStep) <= PIPELINE_STEPS.indexOf(step));

// The record with the step appended, or null when it must be left alone: unreadable, closed, mid-step, or already at or past this step.
function advanced(record, title, step, startedAt, endedAt) {
    if (record.unreadable) return null;
    const existing = parseSpecContext(record.text);
    if (record.text != null && !existing) return null;
    // Converge comes after the pipeline and is recorded only when it found nothing, which completes the spec.
    const status = step === 'converge' ? 'completed' : statusFromSteps({ [step]: 'completed' });
    const history = Array.isArray(existing?.history) ? existing.history : [];
    if (existing) {
        if (!mayAdvance(existing, step, status)) return null;
        // An open step would be closed by this one's start and so gain a time nobody measured. A clean converge still completes the spec, with no entry of its own.
        if (history.filter(stepLevel).at(-1)?.kind === 'start') return step === 'converge' ? { ...existing, status } : null;
    }
    const base = existing ?? { workflow: 'speckit', specName: title, selectedAt: startedAt };
    return { ...base, currentStep: step, status, history: [...history, entry(step, 'start', startedAt), entry(step, 'complete', endedAt)] };
}

// The record with the step it left open closed, or null when it must be left alone: unreadable, missing, not open on this step, or open on another.
function closed(record, step, startedAt, endedAt) {
    const existing = record.unreadable ? null : parseSpecContext(record.text);
    const status = statusFromSteps({ [step]: 'completed' });
    if (!existing || !mayAdvance(existing, step, status) || deriveStepBadges(existing)[step] !== 'in-progress') return null;
    const history = Array.isArray(existing.history) ? existing.history : [];
    const last = history.filter(stepLevel).at(-1);
    if (last?.kind === 'start' && last.step !== step) return null;
    // A start from before this send belongs to another run, so this one brings its own and the step reads as untimed.
    const mine = last?.kind === 'start' && Date.parse(last.at) >= Date.parse(startedAt);
    return { ...existing, currentStep: step, status, history: [...history, ...(mine ? [] : [entry(step, 'start', startedAt)]), entry(step, 'complete', endedAt)] };
}

/** Put `change(record)` in the spec's record under the writers' lock; false when it answers null, BUSY when a writer holds the lock. */
function updateRecord(root, id, change) {
    const dir = join(root, id);
    try {
        if (!realpathSync(dir).startsWith(realpathSync(root) + sep)) return false;
    } catch {
        return false;
    }
    const target = join(dir, FILE);
    const token = acquireLock(target);
    if (token === false) return BUSY;
    try {
        const next = change(readRecord(target));
        if (!next) return false;
        const temp = join(dir, `${FILE}.${process.pid}.tmp`);
        writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`);
        try {
            renameSync(temp, target);
        } catch (error) {
            rmSync(temp, { force: true });
            // Windows refuses while another program reads the record: the caller tries again.
            if (process.platform === 'win32' && ['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) return BUSY;
            throw error;
        }
        return true;
    } finally {
        releaseLock(target, token);
    }
}

/**
 * Append a step's start and finish to the spec's record, forward only and under the writers' lock; false when it must not be written, BUSY when a writer holds the lock.
 * With `closing`, for a project whose recorder owns the record: only finish a step the record still shows open.
 */
export function recordStep(root, { id, title }, step, startedAt, endedAt, { closing = false } = {}) {
    return updateRecord(root, id, record => (closing ? closed(record, step, startedAt, endedAt) : advanced(record, title, step, startedAt, endedAt)));
}

/** Note in an existing record what a person marked in verify.md, as VS Code does: the passed steps as checks, and how many still wait. */
export function recordChecks(root, id, steps) {
    return updateRecord(root, id, record => {
        const existing = record.unreadable ? null : parseSpecContext(record.text);
        return existing && recordHandChecks(existing, steps);
    });
}
