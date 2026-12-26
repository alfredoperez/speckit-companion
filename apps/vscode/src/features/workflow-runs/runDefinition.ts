// What a workflow file asks for and where it stops for a person. The run form and the review buttons both read it.
import * as fs from 'fs';
import * as yaml from 'js-yaml';
import type { RunInput } from '../../protocol/setup';

type Doc = Record<string, unknown>;

const MAX_BYTES = 1024 * 1024;
const MAX_STEPS = 500;
const NAME = /^[A-Za-z_][\w-]*$/;

export const isDoc = (value: unknown): value is Doc => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => (['string', 'number', 'boolean'].includes(typeof value) ? String(value).trim() : '');

export interface Gate {
    id: string;
    options: string[];
    message: string;
    /** The input that answers this review and no other: a run keeps it, so it would pass each one that reads it. */
    verdictInput?: string;
}

type Arms = Map<Doc, string>;
interface Found extends Gate { reads?: string; arms: Arms; loops: boolean }

/** Whether a run can only ever reach one of the two: they are in different ways through one branch. */
const exclusive = (one: Arms, two: Arms) => [...one].some(([step, arm]) => two.has(step) && two.get(step) !== arm);

export function readDefinition(file: string): Doc | null {
    try {
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.size > MAX_BYTES) { return null; }
        const doc = yaml.load(fs.readFileSync(file, 'utf8'));
        return isDoc(doc) ? doc : null;
    } catch { return null; }
}

/** Every review in the file, inside branches and loops too. A list the file repeats is read once. */
export function gatesOf(definition: Doc): Gate[] {
    return foundIn(definition).map(({ reads, arms, loops, ...gate }, index, all) => ({
        ...gate,
        ...(reads && !loops && all.every((other, at) => at === index || other.reads !== reads || exclusive(arms, other.arms)) && { verdictInput: reads }),
    }));
}

function foundIn(definition: Doc): Found[] {
    const gates: Found[] = [];
    const lists: Array<{ list: unknown; arms: Arms; loops: boolean }> = [{ list: definition.steps, arms: new Map(), loops: false }];
    const seen = new Set<unknown>();
    for (let index = 0; index < lists.length && seen.size < MAX_STEPS; index++) {
        const { list, arms, loops } = lists[index];
        if (!Array.isArray(list) || seen.has(list)) { continue; }
        seen.add(list);
        for (const step of list.filter(isDoc)) {
            if (step.type === 'gate' && typeof step.id === 'string') {
                const options = Array.isArray(step.options) ? step.options.filter((option): option is string => typeof option === 'string') : ['approve', 'reject'];
                gates.push({
                    id: step.id, options, message: text(step.message), arms, loops,
                    ...(typeof step.verdict_input === 'string' && NAME.test(step.verdict_input) && { reads: step.verdict_input }),
                });
            }
            const ways: Array<[string, unknown]> = [
                ['then', step.then], ['else', step.else], ['default', step.default],
                ...(isDoc(step.cases) ? Object.entries(step.cases).map(([name, way]): [string, unknown] => [`case ${name}`, way]) : []),
            ];
            lists.push({ list: step.steps, arms, loops: true });
            for (const [arm, way] of ways) { lists.push({ list: way, arms: new Map(arms).set(step, arm), loops }); }
        }
    }
    return gates;
}

/** What a run asks a person for: the file's inputs, without the ones a review reads its answer from. */
export function inputsOf(definition: Doc): RunInput[] {
    const verdicts = new Set(foundIn(definition).map(gate => gate.reads));
    return Object.entries(isDoc(definition.inputs) ? definition.inputs : {}).flatMap(([name, input]): RunInput[] => {
        if (!NAME.test(name) || verdicts.has(name) || !isDoc(input)) { return []; }
        const type = input.type === 'number' || input.type === 'boolean' ? input.type : 'string';
        const choices = type === 'boolean' ? ['true', 'false'] : Array.isArray(input.enum) ? input.enum.map(text) : [];
        return [{
            name, type, prompt: text(input.prompt), initial: text(input.default),
            ...(input.required === true && { required: true }), ...(choices.length && { choices }),
        }];
    });
}
