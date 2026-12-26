import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { hookableSteps, readStockWorkflow, templateLayers } from '../stockWorkflow';

let root: string;
const write = (rel: string, body: string) => {
    const file = path.join(root, '.specify', rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
};
const overlay = (id: string, edits: string, more = '') => write(`workflows/overlays/speckit/${id}.yml`,
    `id: ${id}\nextends: speckit\n${more}\nedits:\n${edits}\n`);
const steps = () => readStockWorkflow(root).steps
    .map(step => [step.id, ...(step.overlay ? [`${step.overlay.change} by ${step.overlay.by}`] : [])].join(' '));

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'overlays-'));
    write('workflows/speckit/workflow.yml', [
        'workflow: { id: speckit, name: Main }', 'steps:', '  - { id: plan, command: speckit.plan }',
        '  - { id: tasks, command: speckit.tasks }',
        '  - { id: loop, type: while, condition: "true", steps: [{ id: build, command: speckit.implement }] }', ''].join('\n'));
});
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

describe('overlays on a workflow', () => {
    it('draws what each one adds, changes and removes, the lowest number winning', () => {
        overlay('late', '  - { remove: plan }\n  - { insert_after: tasks, step: { id: far, type: shell, run: a } }', 'priority: 20');
        overlay('first', '  - { replace: plan, step: { id: plan, command: speckit.specify } }\n'
            + '  - { operation: insert_after, anchor: tasks, step: { id: near, type: shell, run: b } }', 'priority: 1');
        expect(steps()).toEqual(['plan changed by first', 'tasks', 'near added by first', 'far added by late', 'loop']);
    });

    it('keeps a removed step in sight, with nothing to hook on it, and reaches inside a loop', () => {
        overlay('lean', '  - { remove: tasks }\n  - { remove: build }');
        expect(steps()).toEqual(['plan', 'tasks removed by lean', 'loop']);
        expect(hookableSteps(root)).not.toContain('tasks');
        expect(readStockWorkflow(root).steps[2].arms![0].steps[0].overlay).toEqual({ by: 'lean', change: 'removed' });
    });

    it.each([
        ['a step that is not there', '  - { remove: gone }', '', 'gone'],
        ['two edits where one destroys the other', '  - { remove: loop }\n  - { remove: build }', '', 'build'],
        ['a second step with the same id', '  - { insert_after: plan, step: { id: tasks, type: shell, run: a } }', '', 'tasks'],
        ['nothing left to run', '  - { remove: plan }\n  - { remove: tasks }\n  - { remove: loop }', '', 'every step'],
        ['more edits than a board can hold', '  - { insert_after: plan, step: { id: a, type: shell } }\n'.repeat(2001), '', '2000'],
        ['an edit it cannot read', '  - { insert_after: plan }', '', 'cannot read'],
    ])('says why Spec Kit refuses %s, and draws the file as it is', (_, edits, more, says) => {
        overlay('odd', edits, more);
        expect(readStockWorkflow(root).workflow!.problem).toContain(says);
        expect(steps()).toEqual(['plan', 'tasks', 'loop']);
    });

    it.each(['false', 'no', 'Off'])('leaves out one that is turned off with %s', word => {
        overlay('lean', '  - { remove: tasks }', `enabled: ${word}`);
        expect(steps()).toEqual(['plan', 'tasks', 'loop']);
    });
});

it("opens on Spec Kit's own workflow, and says when it is turned off", () => {
    write('workflows/bugfix/workflow.yml', 'workflow: { id: bugfix }\nsteps: [{ id: fix, command: speckit.bug.fix }]\n');
    write('workflows/workflow-registry.json', JSON.stringify({ workflows: { speckit: { enabled: false } } }));
    expect(readStockWorkflow(root).workflow).toMatchObject({ id: 'speckit', off: true });
});

it("uses the file an extension's manifest names for a template, before one that only has the right name", () => {
    write('extensions/house/extension.yml', 'provides:\n  templates: [{ name: spec-template, file: shapes/spec.md }]\n');
    write('extensions/house/shapes/spec.md', '');
    write('extensions/house/templates/spec-template.md', '');
    expect(templateLayers(root, 'spec-template')[0].path).toBe(path.join('.specify', 'extensions', 'house', 'shapes', 'spec.md'));
});
