/**
 * Writer for `.spec-context.json`.
 *
 * Guarantees:
 * - Read-modify-write to preserve unknown top-level fields (FR-013).
 * - Atomic rename (temp-file + rename) on POSIX + Windows.
 * - Append-only `history` array (FR-005, FR-012): helpers refuse to
 *   rewrite existing entries.
 *
 * `stepHistory` is NOT persisted: the viewer derives per-step timing from
 * `history[]` on every render. See ViewerState.stepHistory.
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
    completedStatusForStep,
    HistoryEntry,
    HistoryEntryBy,
    inFlightStatusForStep,
    isSideStep,
    SpecContext,
    StepName,
} from '../../core/types/specContext';
import { SPEC_CONTEXT_FILENAME, normalizeSpecContext } from './specContextReader';
import { entryKind, hasStepStart, isStepLevelEntry, lastEntryIsCompletionFor } from './historyHelpers';

/**
 * The cross-process write lock the capture scripts also take (#629). The lock is
 * the lock file's existence, created O_CREAT|O_EXCL and holding `<pid>:<nonce>`.
 * A waiter reclaims it only from a holder that is provably gone or has stopped
 * touching it; a working holder is waited for however long it works.
 */
/**
 * Mutable so tests can shrink the wait without a real clock — e.g. shrinking
 * `abandonedMs` in a `beforeAll` to exercise reclaim without a 30s sleep.
 */
export const lockTiming = {
    pollMs: 10,
    /** A holder touches its lock this often, so "old" means abandoned, not busy. */
    refreshMs: 5_000,
    /** Untouched for this long: nobody is coming back for it. */
    abandonedMs: 30_000,
    /** The last bound. Only a holder that keeps touching a lock it never releases reaches it. */
    maxWaitMs: 60_000,
};

let warnedLockUnavailable = false;

function warnLockUnavailable(target: string, reason: unknown): void {
    if (warnedLockUnavailable) {
        return;
    }
    warnedLockUnavailable = true;
    console.warn(
        `[spec-context] No cross-process write lock for ${target} (${reason}). Writes from the editor and the command line can overwrite each other.`
    );
}

/** Python's `Path.resolve()`: symlinks followed as far as the path exists, and on Windows the spelling on disk. */
function realPath(target: string): string {
    const real = process.platform === 'win32' ? fs.realpathSync.native : fs.realpathSync;
    const abs = path.resolve(target);
    const trailing: string[] = [];
    let head = abs;
    for (;;) {
        try {
            return path.join(real(head), ...trailing);
        } catch {
            const parent = path.dirname(head);
            if (parent === head) {
                return abs;
            }
            trailing.unshift(path.basename(head));
            head = parent;
        }
    }
}

/**
 * Where the lock for one `.spec-context.json` lives — deliberately in the temp
 * directory, never beside the record, which is the user's file. Must stay
 * identical to `spec_context._lock_path`; `crossProcessContextLock.spec.ts`
 * pins the two against each other.
 */
/**
 * Where every lock lives, whatever temporary directory this process was given.
 *
 * Both halves read the same environment variable, so they agree whenever their
 * environments do — and silently stop sharing a lock when they do not, which is
 * a lost write with nothing to say it happened. A fixed root is the only way two
 * processes that never meet can be sure they queue on one file. Must match
 * `_lock_path` in `spec_context.py`.
 */
function lockRoot(): string {
    if (process.platform !== 'win32') {
        try {
            if (fs.statSync('/tmp').isDirectory()) return '/tmp';
        } catch {
            /* no /tmp: fall through to whatever this process was given */
        }
    }
    return os.tmpdir();
}

export function specContextLockPath(target: string): string {
    const key = crypto
        .createHash('sha256')
        .update(realPath(target), 'utf8')
        .digest('hex')
        .slice(0, 32);
    return path.join(lockRoot(), 'speckit-companion-locks', `${key}.lock`);
}

/**
 * Sticky and world-writable, the way `/tmp` itself is: on a shared host the
 * first user to create the directory must not lock every other user out of
 * locking. `mkdir`'s mode is masked by the umask, so it is set explicitly; not
 * owning an existing directory is fine, the chmod simply fails.
 */
async function ensureLockDir(target: string, dir: string): Promise<boolean> {
    try {
        await fs.promises.mkdir(dir, { recursive: true });
    } catch (err) {
        warnLockUnavailable(target, `${dir} is not usable: ${(err as Error)?.message ?? err}`);
        return false;
    }
    await fs.promises.chmod(dir, 0o1777).catch(() => undefined);
    return true;
}

/** The lock file's contents, or null when it cannot be read (gone, or not ours to read). */
async function readLockOwner(lock: string): Promise<string | null> {
    try {
        return await fs.promises.readFile(lock, 'utf-8');
    } catch {
        return null;
    }
}

/**
 * True only when the token's owner is provably dead. A lock file is not
 * released by the OS the way an `flock` is, so a crashed writer's lock has to be
 * recognised — but "still working" and "gone" must never be confused, or the
 * reclaim becomes the lost write it exists to prevent.
 */
/**
 * Where this process's pids are meaningful.
 *
 * A pid only says anything to a reader that numbers processes the same way.
 * The scope is written into the lock token so a reader can tell whether its
 * pid check applies at all. Must match `_pid_scope` in `spec_context.py` —
 * the two halves read each other's lock files.
 */
let cachedScope: string | undefined;
export function pidScope(): string {
    if (cachedScope !== undefined) return cachedScope;
    try {
        cachedScope = `${os.hostname()}.${fs.statSync('/proc/self/ns/pid').ino}`;
    } catch {
        try {
            cachedScope = os.hostname();
        } catch {
            cachedScope = 'unknown';
        }
    }
    return cachedScope;
}

function lockOwnerIsGone(owner: string): boolean {
    // A token from another pid scope is unanswerable: two containers sharing
    // one temp dir number processes differently, and there every live holder
    // reads as dead. Unanswerable is never "gone".
    const parts = owner.split(':');
    if (parts.length < 3 || parts[1] !== pidScope()) {
        return false;
    }
    const pid = Number(parts[0]);
    if (!Number.isInteger(pid) || pid <= 0) {
        return false;
    }
    try {
        process.kill(pid, 0);
        return false;
    } catch (err) {
        return (err as NodeJS.ErrnoException)?.code === 'ESRCH';
    }
}

/**
 * Remove the lock, but only while it still carries the token we saw.
 *
 * An unreadable owner is not a reason to reclaim. It means the file was
 * replaced or momentarily unreadable, and deleting it there would drop a lock
 * another process now legitimately holds — the lost write this exists to stop.
 */
async function reclaimLock(lock: string, owner: string | null, mine = false): Promise<void> {
    if (owner === null) return;
    try {
        if ((await readLockOwner(lock)) !== owner) {
            return;
        }
        // Windows refuses while a waiter reads the lock. Only our own is tried again (`rm` does, but only with `recursive`): by the next try, another waiter may have taken the one we saw.
        await (mine ? fs.promises.rm(lock, { recursive: true, maxRetries: 10, retryDelay: 20 }) : fs.promises.unlink(lock));
    } catch {
        /* someone else got there first, or it is not ours to remove */
    }
}

/** True when nothing has touched the lock for longer than a working holder would leave it. */
async function lockIsAbandoned(lock: string): Promise<boolean> {
    try {
        const { mtimeMs } = await fs.promises.stat(lock);
        return Date.now() - mtimeMs >= lockTiming.abandonedMs;
    } catch {
        return false;
    }
}

const refreshTimers = new Map<string, NodeJS.Timeout>();

/**
 * Touch the lock while we hold it, so age means abandoned rather than busy —
 * a holder this process cannot see as alive (another pid namespace) is then
 * still never reclaimed out from under its work. The timer is unref'd so it
 * cannot hold the host open, and stops the moment the lock stops being ours.
 */
function startLockRefresh(lock: string, token: string): void {
    const timer = setInterval(() => {
        void (async () => {
            if ((await readLockOwner(lock)) !== token) {
                stopLockRefresh(lock);
                return;
            }
            const now = new Date();
            await fs.promises.utimes(lock, now, now).catch(() => stopLockRefresh(lock));
        })();
    }, lockTiming.refreshMs);
    timer.unref?.();
    refreshTimers.set(lock, timer);
}

function stopLockRefresh(lock: string): void {
    const timer = refreshTimers.get(lock);
    if (timer) {
        clearInterval(timer);
        refreshTimers.delete(lock);
    }
}

/** Returns our token, or null when the write should proceed unlocked. */
async function acquireContextLock(target: string): Promise<string | null> {
    const lock = specContextLockPath(target);
    if (!(await ensureLockDir(target, path.dirname(lock)))) {
        return null;
    }
    const token = `${process.pid}:${pidScope()}:${crypto.randomBytes(8).toString('hex')}`;
    const giveUpAt = Date.now() + lockTiming.maxWaitMs;
    let deniedSince: number | undefined;
    for (;;) {
        try {
            await fs.promises.writeFile(lock, token, { flag: 'wx' });
            startLockRefresh(lock, token);
            return token;
        } catch (err) {
            const code = (err as NodeJS.ErrnoException)?.code;
            // Windows answers EPERM for a lock that is being removed this moment. After a second it is a folder we may not write to.
            if (process.platform === 'win32' && code === 'EPERM') {
                deniedSince ??= Date.now();
                if (Date.now() - deniedSince < 1000) {
                    await new Promise(resolve => setTimeout(resolve, lockTiming.pollMs));
                    continue;
                }
            }
            if (code !== 'EEXIST') {
                warnLockUnavailable(target, (err as Error)?.message ?? err);
                return null;
            }
        }
        const owner = await readLockOwner(lock);
        if (owner !== null && lockOwnerIsGone(owner)) {
            await reclaimLock(lock, owner);
            continue;
        }
        if (await lockIsAbandoned(lock)) {
            console.warn(
                `[spec-context] Reclaimed a write lock untouched for ${lockTiming.abandonedMs}ms on ${target}.`
            );
            await reclaimLock(lock, owner);
            continue;
        }
        if (Date.now() >= giveUpAt) {
            console.warn(
                `[spec-context] Waited ${lockTiming.maxWaitMs}ms for the write lock on ${target}; recording without it.`
            );
            return null;
        }
        await new Promise(resolve => setTimeout(resolve, lockTiming.pollMs));
    }
}

async function releaseContextLock(target: string, token: string | null): Promise<void> {
    if (token) {
        const lock = specContextLockPath(target);
        stopLockRefresh(lock);
        await reclaimLock(lock, token, true);
    }
}

export async function writeSpecContext(
    specDir: string,
    ctx: SpecContext
): Promise<void> {
    const target = path.join(specDir, SPEC_CONTEXT_FILENAME);
    const token = await acquireContextLock(target);
    try {
        await publishSpecContext(target, ctx);
    } finally {
        await releaseContextLock(target, token);
    }
}

async function publishSpecContext(target: string, ctx: SpecContext): Promise<void> {
    // Read existing for unknown-field preservation + append-only enforcement.
    //
    // Belt-and-suspenders: distinguish "file genuinely missing" (ENOENT on
    // stat) from "file present but read/parse failed". The former is a
    // legitimate first-write; the latter would be a silent clobber of real
    // lifecycle history, so we refuse to write at all and let the caller
    // surface the error.
    let existing: Record<string, unknown> | null = null;
    let fileExists = true;
    try {
        await fs.promises.stat(target);
    } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
            fileExists = false;
        } else {
            throw err;
        }
    }
    if (fileExists) {
        let raw: string;
        try {
            raw = await fs.promises.readFile(target, 'utf-8');
        } catch (err) {
            throw new Error(
                `refusing to write spec-context.json: existing file at ${target} is unreadable (${(err as Error)?.message ?? err}). Aborting to avoid clobbering lifecycle history.`,
            );
        }
        try {
            existing = JSON.parse(raw);
        } catch (err) {
            throw new Error(
                `refusing to write spec-context.json: existing file at ${target} is not valid JSON (${(err as Error)?.message ?? err}). Aborting to avoid clobbering lifecycle history.`,
            );
        }
    }

    if (existing) {
        // The canonical log lives under `history`, but legacy files may only
        // carry the old `transitions` field. Treat whichever is present as
        // the prior log for append-only checking, so a buggy mutator can't
        // silently drop legacy entries on the migration write.
        // Normalize the prior log (e.g. back-fill `kind`) so the comparison
        // is apples-to-apples against the already-normalized in-memory ctx.
        const priorLog = normalizeSpecContext(existing).history;
        assertAppendOnly(priorLog, ctx.history);
    }

    // Strip legacy `stepHistory` / `transitions` fields if present — `history`
    // is the only persisted record, and the writer never re-emits the old
    // names so files migrate themselves on the next write.
    const cleanedExisting: Record<string, unknown> = { ...(existing ?? {}) };
    delete cleanedExisting.stepHistory;
    delete cleanedExisting.transitions;

    const merged: Record<string, unknown> = { ...cleanedExisting, ...ctx };
    delete merged.stepHistory;
    delete merged.transitions;
    const json = JSON.stringify(merged, null, 2);

    await atomicWrite(target, json);
}

async function atomicWrite(target: string, content: string): Promise<void> {
    const dir = path.dirname(target);
    await fs.promises.mkdir(dir, { recursive: true });
    const tmp = path.join(dir, `.${path.basename(target)}.${process.pid}.${Date.now()}.tmp`);
    await fs.promises.writeFile(tmp, content, 'utf-8');
    try {
        await fs.promises.rename(tmp, target);
        return;
    } catch {
        // Fall through to Windows fallbacks.
    }
    try {
        fs.renameSync(tmp, target);
        return;
    } catch {
        // Last-resort: copy + unlink. On success the write landed; don't throw.
        await fs.promises.copyFile(tmp, target);
        try {
            await fs.promises.unlink(tmp);
        } catch {
            /* leftover temp is non-fatal */
        }
    }
}

function assertAppendOnly(prev: HistoryEntry[], next: HistoryEntry[]): void {
    if (next.length < prev.length) {
        throw new Error('history is append-only; cannot shrink');
    }
    for (let i = 0; i < prev.length; i++) {
        if (JSON.stringify(prev[i]) !== JSON.stringify(next[i])) {
            throw new Error(
                `history is append-only; entry at index ${i} was modified`
            );
        }
    }
}

// ---------- Pure draft mutators (used by skills / callers to build ctx) ----------

export function appendHistory(ctx: SpecContext, t: HistoryEntry): SpecContext {
    // Plain append — the writer records every lifecycle boundary (step-started,
    // step-completed, substep) faithfully. Redundant *display* rows (an
    // implement loop's repeated `phase1`, which is written directly to the
    // JSON by the skill and never flows through here) are collapsed downstream:
    // `dedupeConsecutive` in stepHistoryDerivation feeds the viewer, and
    // PhasesCard de-dups rows. De-duping here would wrongly drop legitimate
    // start/complete boundaries that can share (step, substep, from).
    return {
        ...ctx,
        history: [...ctx.history, t],
    };
}

/** Whether the latest run of a side step has a start and no finish yet. */
function sideStepIsOpen(history: readonly HistoryEntry[], step: StepName): boolean {
    const last = [...history].reverse().find(e => e.step === step && isStepLevelEntry(e));
    return last !== undefined && entryKind(last) === 'start';
}

export function setStepStarted(
    ctx: SpecContext,
    step: StepName,
    by: HistoryEntryBy,
    at: string = new Date().toISOString(),
    dedupe = true
): SpecContext {
    if (isSideStep(step)) {
        return sideStepIsOpen(ctx.history, step) ? ctx : appendHistory(ctx, { step, substep: null, kind: 'start', by, at });
    }
    // A step the project added carries no lifecycle status, so the spec keeps
    // the one it has; the history entry is still what records the step ran.
    const advanced: SpecContext = {
        ...ctx,
        currentStep: step,
        status: inFlightStatusForStep(step) ?? ctx.status,
    };
    // Idempotent per (step, substep=null) like the Python writer: skip a redundant start but still realign currentStep/status; forceStatus opts out via dedupe=false to re-stamp a recovery boundary.
    // After a build of one part, the next one is a run of its own (`_part_built` in the Python writer).
    const nextPart = step === 'implement' && ctx.status === 'implementing' && lastEntryIsCompletionFor(ctx.history, step);
    if (dedupe && !nextPart && hasStepStart(ctx.history, step, null)) {
        return advanced;
    }
    const entry: HistoryEntry = { step, substep: null, kind: 'start', by, at };
    return appendHistory(advanced, entry);
}

export function setStepCompleted(
    ctx: SpecContext,
    step: StepName,
    by: HistoryEntryBy,
    at: string = new Date().toISOString()
): SpecContext {
    const entry: HistoryEntry = { step, substep: null, kind: 'complete', by, at };
    if (isSideStep(step)) {
        return sideStepIsOpen(ctx.history, step) ? appendHistory(ctx, entry) : ctx;
    }
    return appendHistory(
        {
            ...ctx,
            status: completedStatusForStep(step) ?? ctx.status,
        },
        entry
    );
}

export function setSubstepStarted(
    ctx: SpecContext,
    step: StepName,
    substep: string,
    by: HistoryEntryBy,
    at: string = new Date().toISOString()
): SpecContext {
    const entry: HistoryEntry = { step, substep, kind: 'start', by, at };
    return appendHistory(ctx, entry);
}

export function setSubstepCompleted(
    ctx: SpecContext,
    step: StepName,
    substep: string,
    by: HistoryEntryBy,
    at: string = new Date().toISOString()
): SpecContext {
    const entry: HistoryEntry = { step, substep, kind: 'complete', by, at };
    return appendHistory(ctx, entry);
}

/** @deprecated Renamed to `appendHistory`. */
export const appendTransition = appendHistory;



/**
 * Per-target write chains. Each `.spec-context.json` gets its own promise so
 * its read-modify-write runs strictly one at a time (FR-001). Keyed by the
 * resolved target path, so different specs keep independent chains and run
 * concurrently (FR-002). The stored tail never rejects, so a failed write
 * releases the queue instead of poisoning it (FR-004).
 */
const writeChains = new Map<string, Promise<unknown>>();

/**
 * Convenience wrapper: take an existing raw file (or missing), apply a
 * draft-mutation callback, and persist atomically.
 *
 * Serialized per target path: two concurrent updates to the same spec run one
 * after the other, so the later one reads the state the earlier one wrote and
 * can't drop its `history` entry.
 */
export async function updateSpecContext(
    specDir: string,
    mutate: (ctx: SpecContext) => SpecContext,
    fallback: SpecContext
): Promise<SpecContext> {
    const target = path.join(specDir, SPEC_CONTEXT_FILENAME);
    // Chain key is the RESOLVED absolute path, so two specDir strings that reach
    // the same file (relative vs absolute, `..` segments) share one queue.
    const key = path.resolve(target);
    // The get+set below runs synchronously before any await, so two concurrent
    // callers can't interleave here: the second reads the first's tail as its
    // prior and chains behind it. `prior` never rejects (see `tail`), so a
    // failed predecessor still lets us run.
    const prior = writeChains.get(key) ?? Promise.resolve();
    const result = prior.then(() =>
        runSpecContextUpdate(target, mutate, fallback)
    );
    const tail = result.then(
        () => undefined,
        () => undefined
    );
    writeChains.set(key, tail);
    // Self-clean once this is the last write to settle, so the map doesn't grow
    // unbounded across specs. A newer write for the same target replaces `tail`,
    // in which case we leave its entry alone.
    void tail.then(() => {
        if (writeChains.get(key) === tail) {
            writeChains.delete(key);
        }
    });
    return result;
}

async function runSpecContextUpdate(
    target: string,
    mutate: (ctx: SpecContext) => SpecContext,
    fallback: SpecContext
): Promise<SpecContext> {
    // The lock spans read → mutate → publish, as the capture script's does, so a
    // script write can't land in the middle and be overwritten by the copy read
    // before it. It publishes directly rather than through `writeSpecContext`,
    // which would take the same lock again and deadlock behind itself.
    const token = await acquireContextLock(target);
    try {
        let current: SpecContext;
        try {
            const raw = await fs.promises.readFile(target, 'utf-8');
            current = normalizeSpecContext(JSON.parse(raw));
        } catch {
            current = fallback;
        }
        const next = mutate(current);
        // Back-fill the per-spec profile pin when the context never recorded one (the
        // spec-kit capture script creates the file without a profile). Seed it from the
        // project default carried by the fallback so the spec keeps a single shape
        // through the pipeline; an existing pin is never overwritten.
        if (!next.profile && fallback.profile) {
            next.profile = fallback.profile;
        }
        await publishSpecContext(target, next);
        return next;
    } finally {
        await releaseContextLock(target, token);
    }
}
