// The workflow run a spec belongs to, read from the run's own folder, so one started anywhere looks the same.
import * as fs from 'fs';
import * as path from 'path';
import type { WorkflowRunView } from 'speckit-viewer/contract';
import { BUGFIX_WORKFLOW, WORKFLOW_RUNS_DIR, readJson } from 'speckit-viewer/node/bugs/engineRuns';
import { Gate, gatesOf, isDoc, readDefinition } from './runDefinition';

type Doc = Record<string, unknown>;

const MAX_WORDS = 240;
/** What may stand in a command: an id Spec Kit made, never a path or a flag. */
const RUN_ID = /^\w[\w-]*$/;

export interface SpecRun extends WorkflowRunView {
    stamp: number;
    createdAt: number;
    /** Spec Kit is asking in a terminal now, so the answer has to be typed there. */
    asking: boolean;
    /** The input that answers this review and no other one. */
    verdictInput?: string;
}

const words = (value: unknown): string => (typeof value === 'string' ? value.trim().slice(0, MAX_WORDS) : '');
const time = (value: unknown): number => (typeof value === 'string' && Date.parse(value)) || 0;

const readDoc = (file: string): Doc | null => { const doc = readJson(file); return isDoc(doc) ? doc : null; };

/** Every line of the run's log. */
function logOf(folder: string): Doc[] {
    try {
        return fs.readFileSync(path.join(folder, 'log.jsonl'), 'utf8').trimEnd().split('\n').map(line => JSON.parse(line)).filter(isDoc);
    } catch { return []; }
}

/** Whether a command step of the run was at work at this moment. */
function atWork(folder: string, moment: number): boolean {
    let began = 0;
    for (const event of logOf(folder)) {
        if (event.event === 'step_started') { began = event.type === 'command' ? time(event.timestamp) : 0; }
        else if (event.event === 'step_completed' && began) {
            if (moment >= began && moment <= time(event.timestamp)) { return true; }
            began = 0;
        }
    }
    return false;
}

/** The spec folder a run's steps report, or the one a review shows a file of. */
function specOf(root: string, folder: string, state: Doc): string | null {
    const results = Object.values(isDoc(state.step_results) ? state.step_results : {}).filter(isDoc).map(result => result.output).filter(isDoc);
    const said = results.map(output => (isDoc(output.data) ? output.data.dir : undefined)).filter(dir => typeof dir === 'string' && dir).at(-1);
    if (typeof said === 'string') { return path.resolve(root, said); }
    const shown = results.map(output => output.show_file).filter(file => typeof file === 'string' && file).at(-1);
    if (typeof shown === 'string') { return path.dirname(path.resolve(root, shown)); }
    // Spec Kit's own workflow says neither; its first step points the project at the spec it made.
    // A pointer moved at any other time names somebody else's spec, so then the run has none.
    const pointer = path.join(root, '.specify', 'feature.json');
    const dir = readDoc(pointer)?.feature_directory;
    return typeof dir === 'string' && dir && atWork(folder, fs.statSync(pointer).mtimeMs) ? path.resolve(root, dir) : null;
}

/** Whether the log ends with this step starting, so nothing has answered it. */
function justStarted(folder: string, step: string): boolean {
    const last = logOf(folder).at(-1);
    return last?.event === 'step_started' && last.step_id === step;
}

function gateAt(folder: string, step: string): { gate?: Gate; name: string } {
    const definition = readDefinition(path.join(folder, 'workflow.yml'));
    // From its second round on, a loop names a step `loop:step:1`.
    const parts = step.split(':');
    return {
        gate: definition ? gatesOf(definition).filter(gate => parts.includes(gate.id)).at(-1) : undefined,
        name: words(isDoc(definition?.workflow) ? definition.workflow.name : ''),
    };
}

function viewOf(folder: string, state: Doc): SpecRun | null {
    const runId = path.basename(folder);
    const step = words(state.current_step_id);
    const status = words(state.status);
    if (!RUN_ID.test(runId) || !step || !['paused', 'failed', 'running'].includes(status)) { return null; }
    const { gate, name } = gateAt(folder, step);
    const result = isDoc(state.step_results) && isDoc(state.step_results[step]) ? state.step_results[step] : {};
    const output = isDoc(result.output) ? result.output : {};
    const common = { runId, step, workflow: name || words(state.workflow_id), stamp: time(state.updated_at), createdAt: time(state.created_at), asking: false };
    if (status === 'failed') {
        return { ...common, state: 'failed', message: words(state.error) || words(result.error), choices: [] };
    }
    if (!gate || !gate.options.length || (status === 'running' && !justStarted(folder, step))) { return null; }
    return {
        ...common, state: 'review', asking: status === 'running', choices: gate.options,
        // The file's own words may hold a placeholder; the run fills it in once it stops.
        message: words(output.message) || (gate.message.includes('{{') ? '' : words(gate.message)),
        ...(Boolean(output.choice) && { rejected: true }), ...(gate.verdictInput && { verdictInput: gate.verdictInput }),
    };
}

const cache = new Map<string, { key: string; state: Doc | null }>();

function stateOf(folder: string): Doc | null {
    const file = path.join(folder, 'state.json');
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    const key = stat ? `${stat.mtimeMs}:${stat.size}` : 'missing';
    const hit = cache.get(folder);
    if (hit?.key === key) { return hit.state; }
    const state = readDoc(file);
    cache.set(folder, { key, state });
    return state;
}

/** Two writes in one instant can leave a run's file with the same time and size, so a person's press never trusts what was read before. */
export const forgetRuns = (): void => cache.clear();

/** What the newest run of this spec waits for; null when it waits for nobody. */
export function readSpecRun(root: string, specDirectory: string): SpecRun | null {
    let folders: string[];
    try { folders = fs.readdirSync(path.join(root, WORKFLOW_RUNS_DIR)); } catch { return null; }
    const newest = folders.map(name => path.join(root, WORKFLOW_RUNS_DIR, name))
        .map(folder => ({ folder, state: stateOf(folder) }))
        .filter((run): run is { folder: string; state: Doc } => run.state !== null)
        .sort((one, two) => time(two.state.created_at) - time(one.state.created_at))
        .find(({ folder, state }) => specOf(root, folder, state) === path.resolve(specDirectory));
    return newest ? viewOf(newest.folder, newest.state) : null;
}

/** A failed run no spec page can show, because it wrote no spec document. A bug run has the bug's own page. */
export function readFailedRun(root: string, runId: string): SpecRun | null {
    if (!RUN_ID.test(runId)) { return null; }
    const folder = path.join(root, WORKFLOW_RUNS_DIR, runId);
    const state = stateOf(folder);
    if (!state || state.workflow_id === BUGFIX_WORKFLOW) { return null; }
    const run = viewOf(folder, state);
    if (run?.state !== 'failed') { return null; }
    const spec = specOf(root, folder, state);
    try { return spec && fs.readdirSync(spec).some(name => name.endsWith('.md')) ? null : run; } catch { return run; }
}
