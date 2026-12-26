// A project's overlays on a workflow, merged into its steps the way `specify workflow run` merges them.
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { SETUP_ID_PATTERN } from '../../protocol/setup';

export type RawStep = Record<string, unknown>;
/** What an overlay did to a step. */
export interface OverlayMark { by: string; change: 'added' | 'changed' | 'removed' }

type Operation = 'insert_after' | 'insert_before' | 'replace' | 'remove';
interface Edit { operation: Operation; anchor: string; step?: RawStep }
interface Overlay { id: string; priority: number; edits: Edit[] }

const OPERATIONS: Operation[] = ['insert_after', 'insert_before', 'replace', 'remove'];
const MAX_BYTES = 1024 * 1024;
const MAX_PLACED = 2000;

export const isStep = (value: unknown): value is RawStep => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** The lists of steps a step holds that an overlay can reach. A fan-out's own step is a stamp, so it is not one. */
function heldLists(step: RawStep): unknown[][] {
    const cases = isStep(step.cases) ? Object.values(step.cases) : [];
    return [step.then, step.else, step.steps, step.default, ...cases].filter(Array.isArray);
}

/** Every step id a list holds. A list the file names twice is read once, so one that names itself ends too. */
function idsIn(steps: unknown[], seen = new Set<unknown>(), counts: (step: RawStep) => boolean = () => true): string[] {
    if (seen.has(steps)) { return []; }
    seen.add(steps);
    return steps.filter(isStep).filter(counts).flatMap(step => [
        ...(typeof step.id === 'string' ? [step.id] : []), ...heldLists(step).flatMap(list => idsIn(list, seen, counts)),
    ]);
}

function readEdit(raw: unknown): Edit | null {
    if (!isStep(raw)) { return null; }
    const short = OPERATIONS.filter(name => name in raw);
    const operation = short.length === 1 && !('operation' in raw) ? short[0] : short.length ? undefined
        : OPERATIONS.find(name => name === raw.operation);
    const anchor = operation && (short.length ? raw[operation] : raw.anchor);
    if (!operation || typeof anchor !== 'string' || !anchor) { return null; }
    if (operation === 'remove') { return raw.step === undefined || raw.step === null ? { operation, anchor } : null; }
    const step = raw.step;
    return isStep(step) && typeof step.id === 'string' && step.id && !step.id.includes(':') ? { operation, anchor, step } : null;
}

/** Every overlay in force, in the order Spec Kit applies them: the lowest priority number last, so it wins. Throws what Spec Kit would refuse. */
function readOverlays(dir: string, workflow: string): Overlay[] {
    if (!fs.existsSync(dir)) { return []; }
    if ([path.dirname(dir), dir].some(folder => fs.lstatSync(folder).isSymbolicLink())) { throw new Error('The overlays folder is a link'); }
    const found: Overlay[] = [];
    for (const name of fs.readdirSync(dir).filter(file => /\.ya?ml$/.test(file)).sort()) {
        const file = path.join(dir, name);
        const refuse = (why: string): never => { throw new Error(`${name} ${why}`); };
        const stat = fs.lstatSync(file);
        if (stat.isDirectory()) { continue; }
        if (!stat.isFile() || stat.size > MAX_BYTES) { refuse('is not a file it can read'); }
        let doc: unknown;
        try { doc = yaml.load(fs.readFileSync(file, 'utf8'), { json: true }); } catch { refuse('is not valid YAML'); }
        if (!isStep(doc)) { return refuse('is not an overlay'); }
        // Spec Kit's YAML also reads yes, no, on and off as true and false; this one leaves them as text.
        const enabled = doc.enabled === undefined || doc.enabled;
        if (enabled === false || /^(no|off)$/i.test(String(enabled))) { continue; }
        if (enabled !== true && !/^(yes|on)$/i.test(String(enabled))) { refuse('has an "enabled" that is not true or false'); }
        const { id, priority } = doc;
        if (typeof id !== 'string' || !SETUP_ID_PATTERN.test(id)) { return refuse('has no usable id'); }
        if (doc.extends !== workflow) { refuse(`is stored under ${workflow} and extends something else`); }
        if (found.some(overlay => overlay.id === id)) { refuse(`uses the id ${id} a second time`); }
        const edits = Array.isArray(doc.edits) ? doc.edits.map(readEdit) : [];
        if (!edits.length || edits.includes(null)) { refuse('has an edit it cannot read'); }
        const number = typeof priority === 'boolean' ? NaN : Math.trunc(Number(priority ?? 10));
        found.push({ id, priority: number >= 1 ? number : 10, edits: edits.filter((edit): edit is Edit => edit !== null) });
    }
    return found.sort((one, two) => two.priority - one.priority || (one.id < two.id ? -1 : 1));
}

type Placed = Edit & { by: string };

/** The edit that decides what becomes of the step: the last one, except that an insert does not undo its own overlay's replace. */
function fateOf(edits: Placed[]): Placed | undefined {
    const last = edits.at(-1);
    if (!last || !last.operation.startsWith('insert')) { return last; }
    const same = edits.filter(edit => edit.by === last.by);
    return same.some(edit => edit.operation === 'remove') ? last
        : same.filter(edit => edit.operation === 'replace').at(-1) ?? last;
}

/**
 * A workflow's steps with its overlays applied. A removed step stays in the list, marked, so the board can show it.
 * `problem` is why Spec Kit refuses to run it; the steps are then the file's own.
 */
export function withOverlays(root: string, workflow: string, steps: unknown[]): {
    steps: unknown[]; marks: Map<RawStep, OverlayMark>; problem?: string;
} {
    const marks = new Map<RawStep, OverlayMark>();
    try {
        const overlays = readOverlays(path.join(root, '.specify', 'workflows', 'overlays', workflow), workflow);
        const ids = new Set(idsIn(steps));
        const byAnchor = new Map<string, Placed[]>();
        for (const { id: by, edits } of overlays) {
            for (const edit of edits) {
                if (!ids.has(edit.anchor)) { throw new Error(`${by} names a step that is not there: ${edit.anchor}`); }
                byAnchor.set(edit.anchor, [...byAnchor.get(edit.anchor) ?? [], { ...edit, by }]);
            }
        }
        const place = ({ step, by }: Placed, change: OverlayMark['change']): RawStep => {
            if (marks.size >= MAX_PLACED) { throw new Error(`Overlays change more than ${MAX_PLACED} steps`); }
            const placed = { ...step };
            marks.set(placed, { by, change });
            return placed;
        };
        // A list the file names twice is merged once, which also bounds a file built to repeat itself.
        const merged = new Map<unknown[], unknown[]>();
        const walk = (list: unknown[]): unknown[] => {
            const known = merged.get(list);
            if (known) { return known; }
            merged.set(list, list);
            const result = merge(list);
            merged.set(list, result);
            return result;
        };
        const merge = (list: unknown[]): unknown[] => list.flatMap(step => {
            const edits = (isStep(step) && typeof step.id === 'string' && byAnchor.get(step.id)) || [];
            if (!isStep(step)) { return [step]; }
            const fate = fateOf(edits);
            if (fate?.operation === 'replace' || fate?.operation === 'remove') {
                const lost = heldLists(step).flatMap(held => idsIn(held)).find(id => byAnchor.has(id));
                if (lost) { throw new Error(`${fate.by} replaces or removes ${fate.anchor}, and another edit needs ${lost} inside it`); }
            }
            if (fate?.operation === 'remove') { return [place({ ...fate, step }, 'removed')]; }
            // Of several overlays, the one that wins lands closest to the step.
            const after = [...new Set(edits.map(edit => edit.by))].reverse()
                .flatMap(by => edits.filter(edit => edit.by === by && edit.operation === 'insert_after'));
            return [
                ...edits.filter(edit => edit.operation === 'insert_before').map(edit => place(edit, 'added')),
                fate?.operation === 'replace' ? place(fate, 'changed') : inside(step),
                ...after.map(edit => place(edit, 'added')),
            ];
        });
        const inside = (step: RawStep): RawStep => {
            if (!heldLists(step).length) { return step; }
            const held = Object.fromEntries(['then', 'else', 'steps', 'default']
                .flatMap(key => { const list = step[key]; return Array.isArray(list) ? [[key, walk(list)]] : []; }));
            const cases = isStep(step.cases) ? { cases: Object.fromEntries(Object.entries(step.cases)
                .map(([name, list]) => [name, Array.isArray(list) ? walk(list) : list])) } : {};
            return { ...step, ...held, ...cases };
        };
        if (!byAnchor.size) { return { steps, marks }; }
        const result = walk(steps);
        const runs = result.filter(step => marks.get(step as RawStep)?.change !== 'removed');
        if (!runs.length) { throw new Error('Overlays remove every step'); }
        const names = idsIn(runs, new Set(), step => marks.get(step)?.change !== 'removed');
        const twice = names.find((id, index) => names.indexOf(id) !== index);
        if (twice) { throw new Error(`Overlays leave two steps with the id ${twice}`); }
        return { steps: result, marks };
    } catch (error) {
        return { steps, marks: new Map(), problem: error instanceof Error ? error.message : String(error) };
    }
}
