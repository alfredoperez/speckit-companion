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

export interface Gate { id: string; options: string[]; message: string; verdictInput?: string }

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
    const gates: Gate[] = [];
    const lists: unknown[] = [definition.steps];
    const seen = new Set<unknown>();
    for (let index = 0; index < lists.length && seen.size < MAX_STEPS; index++) {
        const list = lists[index];
        if (!Array.isArray(list) || seen.has(list)) { continue; }
        seen.add(list);
        for (const step of list.filter(isDoc)) {
            if (step.type === 'gate' && typeof step.id === 'string') {
                const options = Array.isArray(step.options) ? step.options.filter((option): option is string => typeof option === 'string') : ['approve', 'reject'];
                gates.push({
                    id: step.id, options, message: text(step.message),
                    ...(typeof step.verdict_input === 'string' && NAME.test(step.verdict_input) && { verdictInput: step.verdict_input }),
                });
            }
            lists.push(step.then, step.else, step.steps, step.default, ...(isDoc(step.cases) ? Object.values(step.cases) : []));
        }
    }
    return gates;
}

/** What a run asks a person for: the file's inputs, without the ones a review reads its answer from. */
export function inputsOf(definition: Doc): RunInput[] {
    const verdicts = new Set(gatesOf(definition).map(gate => gate.verdictInput));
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
