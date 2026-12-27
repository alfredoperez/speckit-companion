// The board's rules with no IO, ported from the VS Code viewer and bundled into apps/claude-mod by its build.

import { countTaskCheckboxes, firstHeading as documentTitle, hasCheckboxLine, listTasks, phaseProgress } from './tasks.mjs';
import { CHECKS_RUNNING, DEFAULT_PIPELINE_STEPS, STATUSES, STEP_STATUS, checksStillRunning, checksSummary, clarificationsIn, coverageState, deriveStepHistory, deriveTimingSummary, deriveViewerState, formatElapsed, heroStats, isRoadmapParent, layoutSpecChain, linksOf, markMissingTests, nextSlice, planQuestionOf, requirementsCheckLine, slicesDone, specNumber } from './vendor/viewer-core.mjs';

export { CHECKS_RUNNING, checksSummary, countTaskCheckboxes, coverageState, listTasks, phaseProgress, formatElapsed, deriveViewerState, heroStats, layoutSpecChain, linksOf, markMissingTests, nextSlice, requirementsCheckLine, slicesDone, specNumber };

export const PIPELINE_STEPS = [...DEFAULT_PIPELINE_STEPS];
export const DEFAULT_SPEC_DIRS = ['specs', '.specify/specs'];

const STATUS_LABELS = {
    draft: 'Draft',
    specifying: 'Specifying',
    specified: 'Specified',
    planning: 'Planning',
    planned: 'Planned',
    tasking: 'Tasking',
    'ready-to-implement': 'Ready to Implement',
    implementing: 'Implementing',
    implemented: 'Implemented',
    completed: 'Completed',
    archived: 'Archived',
};

// How far along the pipeline each status puts a spec: steps finished, and the step in flight.
const STATUS_REACH = {
    draft: [0, null],
    specifying: [0, 'specify'],
    specified: [1, null],
    planning: [1, 'plan'],
    planned: [2, null],
    tasking: [2, 'tasks'],
    'ready-to-implement': [3, null],
    implementing: [3, 'implement'],
    implemented: [4, null],
    completed: [4, null],
    archived: [4, null],
};

const TERMINAL = new Set(['completed', 'archived']);
const NAMED_SPEC_SUFFIX = '.spec.md';

export function specStatusLabel(status) {
    if (!status) return 'No record';
    return (Object.hasOwn(STATUS_LABELS, status) ? STATUS_LABELS[status] : null) ?? status.split('-').filter(Boolean).map(p => p[0].toUpperCase() + p.slice(1)).join(' ');
}

/** `spec.md`, or the folder's own `<name>.spec.md` when the living-spec naming is in use. */
export function pickFeatureSpecName(folderName, fileNames) {
    const named = fileNames.filter(n => n.endsWith(NAMED_SPEC_SUFFIX)).sort();
    if (named.length > 0) {
        const own = folderName.replace(/^\d+-/, '') + NAMED_SPEC_SUFFIX;
        return named.includes(own) ? own : named[0];
    }
    return 'spec.md';
}

/** A folder holds a spec when it has a markdown file or a run record. */
export function isSpecFolder(fileNames) {
    return fileNames.some(n => n.endsWith('.md') || n === '.spec-context.json');
}

/** `speckit.specDirectories` from a workspace `settings.json` text, or null when it is unset or unreadable. */
export function parseSpecDirsSetting(raw) {
    const dirs = parseSettings(raw)?.['speckit.specDirectories'];
    return Array.isArray(dirs) && dirs.length > 0 ? dirs.filter(d => typeof d === 'string' && !/[*?[\]{}]/.test(d)) : null;
}

/** A workspace `settings.json`, which may hold comments and trailing commas, or null when it cannot be read. */
export function parseSettings(raw) {
    try {
        const settings = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'));
        return settings && typeof settings === 'object' ? settings : null;
    } catch {
        return null;
    }
}

/** The run record from its text, or null when missing, malformed, or not an object. */
export function parseSpecContext(text) {
    if (typeof text !== 'string') return null;
    try {
        const parsed = JSON.parse(text);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

const isStepLevel = entry => entry && entry.substep == null && entry.task == null;

/** not-started | in-progress | completed for each pipeline step, from the run record. */
export function deriveStepBadges(ctx) {
    const history = Array.isArray(ctx?.history) ? ctx.history : [];
    const [reached, inFlight] = (typeof ctx?.status === 'string' && Object.hasOwn(STATUS_REACH, ctx.status)) ? STATUS_REACH[ctx.status] : [0, null];
    const currentIdx = PIPELINE_STEPS.indexOf(ctx?.currentStep);
    const badges = {};
    const checksRunning = checksStillRunning(ctx);
    PIPELINE_STEPS.forEach((step, idx) => {
        const entries = history.filter(e => e?.step === step);
        // A build of one part ends its run and leaves the status, so implement is not done.
        const finished = !(step === 'implement' && ctx?.status === 'implementing') && entries.some(e => e.kind === 'complete' && isStepLevel(e));
        if (checksRunning && step === 'implement') {
            badges[step] = 'in-progress';
        } else if (finished || idx < reached || (currentIdx >= 0 && idx < currentIdx)) {
            badges[step] = 'completed';
        } else if (inFlight === step || (step === ctx?.currentStep && entries.length > 0 && !TERMINAL.has(ctx?.status))) {
            badges[step] = 'in-progress';
        } else {
            badges[step] = 'not-started';
        }
    });
    return badges;
}

/** The same badges read off the files alone, for a folder with no run record. */
export function deriveBadgesFromFiles(files, tasks) {
    const done = step => (files[step] ? 'completed' : 'not-started');
    let implement = 'not-started';
    if (tasks && tasks.total > 0) {
        if (tasks.checked === tasks.total) implement = 'completed';
        else if (tasks.checked > 0) implement = 'in-progress';
    }
    return { specify: done('spec'), plan: done('plan'), tasks: done('tasks'), implement };
}

function firstHeading(markdown) {
    const line = markdown?.split('\n').find(l => /^#\s+/.test(l));
    return line ? line.replace(/^#\s+/, '').replace(/^Feature Specification:\s*/i, '').trim() : null;
}

const FILE_STEPS = ['specify', 'plan', 'tasks'];
const DOC_OF_STEP = { specify: 'spec', plan: 'plan', tasks: 'tasks' };
const DONE_STATUS = Object.fromEntries(PIPELINE_STEPS.map(step => [step, STEP_STATUS[step].completed]));
const RUNNING_STATUS = Object.fromEntries(PIPELINE_STEPS.map(step => [step, STEP_STATUS[step].inFlight]));
// The title of a stock Spec Kit template nobody has filled in, such as `Implementation Plan: [FEATURE]`.
const UNFILLED_TITLE = /^[^[\]]*:\s*\[FEATURE(?: NAME)?\]$/;
const squash = text => text.replace(/\s+/g, ' ').trim();

/** Companion's context writer, relative to the project root: where it exists, its recorder owns the run record. */
export const CONTEXT_WRITER = '.specify/extensions/companion/scripts/write-context.py';

/** Whether a run record in this project can still advance; `exists` answers for a root-relative path, sync or async. */
export function recordLiveIn(exists) {
    return exists(CONTEXT_WRITER);
}

/** A document is written once it is not empty, not the template it was copied from, and for tasks holds at least one checkbox line. */
export function isWritten(kind, text, template = null) {
    if (typeof text !== 'string') return false;
    const body = squash(text);
    if (!body || UNFILLED_TITLE.test(documentTitle(text) ?? '') || (typeof template === 'string' && body === squash(template))) return false;
    return kind !== 'tasks' || hasCheckboxLine(text);
}

/** Which of the spec, plan and tasks files are written, from their texts and the project's templates. */
export function writtenDocs(texts, templates = {}) {
    return { spec: isWritten('spec', texts.spec, templates.spec), plan: isWritten('plan', texts.plan, templates.plan), tasks: isWritten('tasks', texts.tasks, templates.tasks) };
}

/** How far along a status is, for a writer that must never move a record backwards; -1 for a status it does not know. */
export function statusRank(status) {
    return STATUSES.indexOf(status);
}

/** The status a set of step badges amounts to. */
export function statusFromSteps(steps) {
    const running = PIPELINE_STEPS.find(step => steps[step] === 'in-progress');
    if (running) return RUNNING_STATUS[running];
    const last = [...PIPELINE_STEPS].reverse().find(step => steps[step] === 'completed');
    return last ? DONE_STATUS[last] : 'draft';
}

/** A row with one step shown as running: the step a caller knows is in flight, whatever the record or the files say. */
export function withRunningStep(row, step) {
    if (step === 'implement' && row.checksRunning) return row;
    if (step === 'converge') return { ...row, next: null, checksRunning: false, converging: true };
    const steps = { ...row.steps, [step]: 'in-progress' };
    const status = RUNNING_STATUS[step];
    return { ...row, planQuestion: null, checksRunning: false, next: null, steps, status, statusLabel: specStatusLabel(status), done: false };
}

/** Whether the files show a step finished: its document written, or for implement every task ticked. */
export function stepEvidence(row, step) {
    if (step === 'implement') return Boolean(row.tasks && row.tasks.total > 0 && row.tasks.checked === row.tasks.total);
    return Boolean(row.written?.[DOC_OF_STEP[step]]);
}

// Where Companion records the run, the record leads: a written document only finishes a step the record has no entry for and that is not past an open step.
function fillFromFiles(ctx, recorded, fromFiles) {
    const history = Array.isArray(ctx.history) ? ctx.history : [];
    const open = PIPELINE_STEPS.findIndex(step => recorded[step] === 'in-progress');
    const steps = { ...recorded };
    FILE_STEPS.forEach((step, idx) => {
        const untouched = recorded[step] === 'not-started' && !history.some(e => e?.step === step);
        if (untouched && (open === -1 || idx < open) && fromFiles[step] === 'completed') steps[step] = 'completed';
    });
    return steps;
}

// Where nothing can advance the record, the files lead: a written document finishes its step, and a step the record left open stays open only while no later step is done.
function filesLead(recorded, fromFiles) {
    const steps = {};
    for (const step of PIPELINE_STEPS) steps[step] = recorded[step] === 'completed' ? 'completed' : fromFiles[step];
    PIPELINE_STEPS.forEach((step, idx) => {
        const overtaken = PIPELINE_STEPS.slice(idx + 1).some(later => steps[later] !== 'not-started');
        if (recorded[step] === 'in-progress' && steps[step] === 'not-started' && !overtaken) steps[step] = 'in-progress';
    });
    return steps;
}

/** The record's badges checked against the files, or null when the record stands as it is. */
function reconcileSteps(ctx, recorded, fromFiles, recordLive) {
    const steps = recordLive ? fillFromFiles(ctx, recorded, fromFiles) : filesLead(recorded, fromFiles);
    return PIPELINE_STEPS.every(step => steps[step] === recorded[step]) ? null : steps;
}

/** Stock converge leaves one trace, a `Phase N: Convergence` section for what it found; with every task ticked, it ran and its work is built. */
function addedByConvergeAreBuilt(tasksText) {
    const phases = phaseProgress(tasksText ?? '');
    return phases.some(phase => /\bConvergence$/.test(phase.name)) && phases.every(phase => phase.checked === phase.total);
}

/** The step a finished run asks for next: tasks still open are built before converge checks the code. Null while a step runs, waits for a person, or the spec is complete. */
function nextStep({ done, planQuestion, converging, steps, tasks, paused }) {
    if (paused && tasks && tasks.checked < tasks.total) return 'implement';
    if (done || planQuestion || converging || PIPELINE_STEPS.some(step => steps[step] === 'in-progress')) return null;
    const pending = PIPELINE_STEPS.find(step => steps[step] !== 'completed');
    if (pending) return pending;
    return tasks && tasks.checked < tasks.total ? 'implement' : 'converge';
}

/** A build of one part of tasks.md ended: implement finished a run, and the spec is still implementing. */
function partBuilt(ctx) {
    try {
        return ctx?.status === 'implementing' && Boolean(stepTiming(ctx).implement?.completedAt);
    } catch {
        return false;
    }
}

function isConverging(ctx) {
    try {
        return phaseTimings(ctx).phases.some(phase => phase.step === 'converge' && phase.inFlight);
    } catch {
        return false;
    }
}

/** The board row for one spec folder; `files` names the documents that exist, `written` says which hold real content (existence when omitted). */
export function buildSpecRow({ id, ctx, specText, files, written = null, tasksText, planText = null, updatedAt, recordLive = true }) {
    const name = id.split('/').pop();
    const tasks = tasksText != null ? countTaskCheckboxes(tasksText) : null;
    const present = written ?? { spec: Boolean(files.spec), plan: Boolean(files.plan), tasks: Boolean(files.tasks) };
    const fromFiles = deriveBadgesFromFiles(present, tasks);
    const recorded = ctx ? deriveStepBadges(ctx) : null;
    const reconciled = ctx ? reconcileSteps(ctx, recorded, fromFiles, recordLive) : null;
    const steps = reconciled ?? recorded ?? fromFiles;
    const recordedStatus = typeof ctx?.status === 'string' ? ctx.status : null;
    const reached = reconciled && !TERMINAL.has(recordedStatus) ? statusFromSteps(steps) : recordedStatus;
    const status = !recordLive && reached === 'implemented' && addedByConvergeAreBuilt(tasksText) ? 'completed' : reached;
    const history = Array.isArray(ctx?.history) ? ctx.history : [];
    const lastActivity = history.reduce((max, e) => (typeof e?.at === 'string' && e.at > max ? e.at : max), '') || null;
    const done = status ? TERMINAL.has(status) : steps.implement === 'completed';
    // Read from the plan's own text, and only while the plan is the furthest step: a later one means somebody went on.
    const planQuestion = planText && !done && steps.tasks === 'not-started' ? planQuestionOf(planText) ?? null : null;
    const pendingReviews = Array.isArray(ctx?.reviewComments)
        ? ctx.reviewComments.filter(c => c?.status !== 'applied').length
        : 0;
    const converging = Boolean(ctx) && !done && isConverging(ctx);
    const checksRunning = steps.implement === 'in-progress' && checksStillRunning(ctx);
    const split = Boolean(ctx) && isRoadmapParent(ctx);

    return {
        id,
        name,
        number: name.match(/^(\d+)-/)?.[1] ?? null,
        local: name.startsWith('_'),
        title: (typeof ctx?.specName === 'string' && ctx.specName) || firstHeading(specText) || name,
        planQuestion,
        converging,
        checksRunning,
        split,
        next: split ? null : nextStep({ done, planQuestion, converging, steps, tasks, paused: partBuilt(ctx) }),
        openQuestions: specText ? clarificationsIn(specText).length : 0,
        workflow: typeof ctx?.workflow === 'string' ? ctx.workflow : null,
        source: typeof ctx?.source === 'string' ? ctx.source : null,
        branch: typeof ctx?.branch === 'string' ? ctx.branch : null,
        hasContext: ctx != null,
        status,
        statusLabel: planQuestion ? 'Waiting for you' : checksRunning ? CHECKS_RUNNING.label : specStatusLabel(status),
        currentStep: typeof ctx?.currentStep === 'string' ? ctx.currentStep : null,
        steps,
        tasks,
        files,
        written: present,
        done,
        pendingReviews,
        lastActivity,
        updatedAt: updatedAt ?? null,
    };
}

// The run record's last event is the real "last touched"; file times only mean something without one (a checkout resets them).
const sortKey = spec => spec.lastActivity ?? (spec.hasContext ? null : spec.updatedAt) ?? '';

/** Rows most recently touched first, in place. */
export function sortSpecs(rows) {
    return rows.sort((a, b) => sortKey(b).localeCompare(sortKey(a)) || b.name.localeCompare(a.name));
}

/** Find a spec by id (`specs/042-x`), folder name (`042-x`), or number (`042`). */
export function findSpec(specs, query) {
    const q = String(query ?? '').trim().replace(/\/+$/, '');
    if (!q) return null;
    return specs.find(s => s.id === q)
        ?? specs.find(s => s.name === q)
        ?? specs.find(s => s.number && s.number === q.padStart(s.number.length, '0'))
        ?? specs.find(s => s.name.toLowerCase().includes(q.toLowerCase()))
        ?? null;
}

/** The task in flight: started in the history and not finished since. */
export function currentTask(ctx) {
    const open = new Set();
    for (const entry of Array.isArray(ctx?.history) ? ctx.history : []) {
        if (typeof entry?.task !== 'string') continue;
        if (entry.kind === 'start') open.add(entry.task);
        else if (entry.kind === 'complete') open.delete(entry.task);
    }
    return [...open].pop() ?? null;
}

/** Each step's span and whether it counts as measured, derived exactly as the VS Code viewer derives it. */
export function stepTiming(ctx) {
    const history = (Array.isArray(ctx?.history) ? ctx.history : []).filter(entry => entry && typeof entry.step === 'string' && typeof entry.at === 'string');
    return deriveStepHistory(history, ctx?.currentStep, ctx?.status);
}

/** Each recorded phase's measured duration (or null), and the active total once every pipeline step was measured. */
export function phaseTimings(ctx) {
    const timing = stepTiming(ctx);
    const known = PIPELINE_STEPS.filter(s => timing[s]);
    const names = [...known, ...Object.keys(timing).filter(s => !PIPELINE_STEPS.includes(s))];
    const phases = names.map(step => {
        const entry = timing[step];
        const measured = entry.durationTrusted && entry.completedAt && !entry.folded;
        return {
            step,
            durationMs: measured ? Date.parse(entry.completedAt) - Date.parse(entry.startedAt) : null,
            inFlight: Boolean(entry.startedAt && !entry.completedAt),
        };
    });
    const summary = deriveTimingSummary(timing, PIPELINE_STEPS);
    const totalMs = summary.complete && summary.elapsedMs !== undefined ? summary.elapsedMs : null;
    return { phases, totalMs, measuredPhases: summary.measuredPhases, expectedPhases: summary.expectedPhases };
}

/** `12m active` once every step was measured, else how many were. */
export function timingSummaryText(timings) {
    return timings.totalMs != null
        ? `${formatElapsed(timings.totalMs)} active`
        : `Time recorded for ${timings.measuredPhases} of ${timings.expectedPhases} steps`;
}

const WINDOWED_EDITORS = ['code', 'code-insiders', 'codium', 'cursor', 'windsurf', 'zed', 'subl', 'mate', 'idea', 'webstorm', 'fleet'];
const GOTO_EDITORS = ['code', 'code-insiders', 'codium', 'cursor', 'windsurf'];

/** The commands that could open a file in an editor window, in the order to try them: $VISUAL or $EDITOR, the editor whose terminal this is, VS Code, then the system's text editor, which never runs the file. */
export function editorCommands(path, env = {}, line = null) {
    const commands = [];
    const nameOf = bin => bin.split(/[\\/]/).pop().replace(/\.(exe|cmd)$/i, '');
    const add = (bin, flags = []) => {
        if (commands.some(c => c[0] === bin)) return;
        commands.push([bin, ...flags, ...(line && GOTO_EDITORS.includes(nameOf(bin)) ? ['-g', `${path}:${line}`] : [path])]);
    };
    for (const set of [env.visual, env.editor]) {
        const [bin, ...flags] = String(set ?? '').trim().split(/\s+/);
        // vim and its kind need a terminal of their own, so only an editor with a window is run, and never told to wait.
        if (WINDOWED_EDITORS.includes(nameOf(bin))) add(bin, flags.filter(f => f !== '-w' && f !== '--wait'));
    }
    if (/vscode|cursor/i.test(env.termProgram ?? '')) add(env.cursor || /cursor/i.test(env.termProgram) ? 'cursor' : 'code');
    add('code');
    add('open', ['-t']);
    // A desktop launcher would start its program instead of showing its text.
    if (!/\.desktop$/i.test(path)) add('xdg-open');
    return commands;
}
