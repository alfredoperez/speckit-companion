// The workflow run a spec belongs to, read from the run's own folder, so one started anywhere looks the same.
import * as fs from 'fs';
import * as path from 'path';
import type { WorkflowRunView } from 'speckit-viewer/contract';
import { WORKFLOW_RUNS_DIR } from '../bugs/engineRuns';
import { Gate, gatesOf, isDoc, readDefinition } from './runDefinition';

type Doc = Record<string, unknown>;

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_WORDS = 240;
/** What may stand in a command: an id Spec Kit made, never a path or a flag. */
const RUN_ID = /^\w[\w-]*$/;

export interface SpecRun extends WorkflowRunView {
    stamp: number;
    /** Spec Kit is asking in a terminal now, so the answer has to be typed there. */
    asking: boolean;
    /** The input that answers this review and no other one. */
    verdictInput?: string;
}

const words = (value: unknown): string => (typeof value === 'string' ? value.trim().slice(0, MAX_WORDS) : '');
const time = (value: unknown): number => (typeof value === 'string' && Date.parse(value)) || 0;

function readJson(file: string): Doc | null {
    try {
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.size > MAX_BYTES) { return null; }
        const doc: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
        return isDoc(doc) ? doc : null;
    } catch { return null; }
}

/** The spec folder a run's steps report, or the one a review shows a file of. */
function specOf(root: string, state: Doc): string | null {
    const results = Object.values(isDoc(state.step_results) ? state.step_results : {}).filter(isDoc).map(result => result.output).filter(isDoc);
    const said = results.map(output => (isDoc(output.data) ? output.data.dir : undefined)).filter(dir => typeof dir === 'string' && dir).at(-1);
    if (typeof said === 'string') { return path.resolve(root, said); }
    const shown = results.map(output => output.show_file).filter(file => typeof file === 'string' && file).at(-1);
    if (typeof shown === 'string') { return path.dirname(path.resolve(root, shown)); }
    // Spec Kit's own workflow says neither; its first step points the project at the spec it made.
    const pointer = path.join(root, '.specify', 'feature.json');
    const dir = readJson(pointer)?.feature_directory;
    return typeof dir === 'string' && dir && fs.statSync(pointer).mtimeMs >= time(state.created_at) ? path.resolve(root, dir) : null;
}

/** Whether the log ends with this step starting, so nothing has answered it. */
function justStarted(folder: string, step: string): boolean {
    try {
        const last = JSON.parse(fs.readFileSync(path.join(folder, 'log.jsonl'), 'utf8').trimEnd().split('\n').at(-1) ?? '');
        return last.event === 'step_started' && last.step_id === step;
    } catch { return false; }
}

function gateAt(folder: string, step: string): { gate?: Gate; own: boolean; name: string } {
    const definition = readDefinition(path.join(folder, 'workflow.yml'));
    const gates = definition ? gatesOf(definition) : [];
    const gate = gates.find(one => one.id === step);
    return {
        gate, own: gates.filter(one => one.verdictInput === gate?.verdictInput).length === 1,
        name: words(isDoc(definition?.workflow) ? definition.workflow.name : ''),
    };
}

function viewOf(folder: string, state: Doc): SpecRun | null {
    const runId = path.basename(folder);
    const step = words(state.current_step_id);
    const status = words(state.status);
    if (!RUN_ID.test(runId) || !step || !['paused', 'failed', 'running'].includes(status)) { return null; }
    const { gate, own, name } = gateAt(folder, step);
    const result = isDoc(state.step_results) && isDoc(state.step_results[step]) ? state.step_results[step] : {};
    const output = isDoc(result.output) ? result.output : {};
    const common = { runId, step, workflow: name || words(state.workflow_id), stamp: time(state.updated_at), asking: false };
    if (status === 'failed') {
        return { ...common, state: 'failed', message: words(state.error) || words(result.error), choices: [] };
    }
    if (!gate || !gate.options.length || (status === 'running' && !justStarted(folder, step))) { return null; }
    return {
        ...common, state: 'review', asking: status === 'running', choices: gate.options,
        // The file's own words may hold a placeholder; the run fills it in once it stops.
        message: words(output.message) || (gate.message.includes('{{') ? '' : words(gate.message)),
        ...(Boolean(output.choice) && { rejected: true }), ...(own && gate.verdictInput && { verdictInput: gate.verdictInput }),
    };
}

const cache = new Map<string, { key: string; state: Doc | null }>();

function stateOf(folder: string): Doc | null {
    const file = path.join(folder, 'state.json');
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    const key = stat ? `${stat.mtimeMs}:${stat.size}` : 'missing';
    const hit = cache.get(folder);
    if (hit?.key === key) { return hit.state; }
    const state = readJson(file);
    cache.set(folder, { key, state });
    return state;
}

/** What the newest run of this spec waits for; null when it waits for nobody. */
export function readSpecRun(root: string, specDirectory: string): SpecRun | null {
    let folders: string[];
    try { folders = fs.readdirSync(path.join(root, WORKFLOW_RUNS_DIR)); } catch { return null; }
    const newest = folders.map(name => path.join(root, WORKFLOW_RUNS_DIR, name))
        .map(folder => ({ folder, state: stateOf(folder) }))
        .filter((run): run is { folder: string; state: Doc } => run.state !== null)
        .sort((one, two) => time(two.state.created_at) - time(one.state.created_at))
        .find(({ state }) => specOf(root, state) === path.resolve(specDirectory));
    return newest ? viewOf(newest.folder, newest.state) : null;
}
