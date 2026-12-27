import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { StockWorkflowView, everyStep } from '../../../protocol/pipeline';
import { projectKind } from '../projectKind';
import { extraSteps, formatStockCommands, hookableSteps, readStockWorkflow, stockFileToOpen } from '../stockWorkflow';

function project(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'stock-workflow-'));
}

function write(root: string, rel: string, body: string): void {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body, 'utf8');
}

const WORKFLOW = [
    'schema_version: "1.0"',
    'workflow:',
    '  id: "speckit"',
    '  name: "Full SDD Cycle"',
    '  description: "Runs specify → plan with a review gate"',
    'steps:',
    '  - id: specify',
    '    command: speckit.specify',
    '  - id: review-spec',
    '    type: gate',
    '    message: "Review the generated spec before planning."',
    '  - id: plan',
    '    command: speckit.plan',
    '',
].join('\n');

const REGISTRY = [
    'installed:',
    '- git',
    'hooks:',
    '  before_specify:',
    '  - extension: git',
    '    command: speckit.git.feature',
    '    enabled: true',
    '    optional: false',
    '    description: Create feature branch before specification',
    '    condition: null',
    '  after_specify:',
    '  - extension: git',
    '    command: speckit.git.commit',
    '    enabled: false',
    '    optional: true',
    '    description: Auto-commit after specification',
    '    condition: "spec exists"',
    '',
].join('\n');

describe('the kind of project the builder opened on', () => {
    it('is companion when the spec-kit extension is installed in it', () => {
        const root = project();
        fs.mkdirSync(path.join(root, '.specify', 'extensions', 'companion'), { recursive: true });
        expect(projectKind(root)).toBe('companion');
    });

    it('is stock when there is a .specify and no companion extension', () => {
        const root = project();
        fs.mkdirSync(path.join(root, '.specify'), { recursive: true });
        expect(projectKind(root)).toBe('stock');
    });

    it('is neither when the folder has no Spec Kit', () => {
        expect(projectKind(project())).toBe('none');
    });
});

describe('the stock workflow read from a project', () => {
    it('reads the steps from the installed workflow, in order', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);

        const view = readStockWorkflow(root);

        expect(view.source).toBe('workflow');
        expect(view.workflow?.name).toBe('Full SDD Cycle');
        expect(view.steps.map(step => step.id)).toEqual(['specify', 'review-spec', 'plan']);
        expect(view.workflows).toEqual([{
            id: 'speckit',
            name: 'Full SDD Cycle',
            description: 'Runs specify → plan with a review gate',
            path: path.posix.join('.specify', 'workflows', 'speckit', 'workflow.yml'),
            drawn: true,
        }]);
    });

    it('says what each step writes, and that a gate writes nothing', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);

        const [specify, gate, plan] = readStockWorkflow(root).steps;

        expect(specify.writes).toEqual(['spec.md']);
        expect(gate.kind).toBe('gate');
        expect(gate.label).toBe('Review the generated spec before planning.');
        expect(gate.writes).toEqual([]);
        expect(plan.writes).toContain('plan.md');
    });

    it('reads each kind of step as itself, not as a review', () => {
        const root = project();
        write(root, '.specify/workflows/mixed/workflow.yml', [
            'workflow: { id: mixed }', 'steps:',
            '  - { id: ask, type: prompt, prompt: "Summarize it\\nin short" }',
            '  - { id: checks, type: shell, run: npm test }',
            '  - { id: which, type: if, condition: "{{ steps.checks.output.ok }}", then: [{ id: a, command: speckit.plan }], else: [{ id: b, command: speckit.tasks }] }',
            '  - { id: again, type: do-while, condition: "{{ inputs.more }}", max_iterations: 5, steps: [{ id: c, command: speckit.converge }] }',
            '  - { id: check, type: gate, message: Look, options: [Yes, Reject], on_reject: retry, show_file: spec.md }',
            '  - { id: many, type: fan-out, step: { id: each, command: speckit.plan } }',
            '  - { id: odd, type: shell, run: { toString: x }, message: { toString: x } }',
            '  - { id: script, type: shell, run: "set -e\\nrm -rf build" }',
            '  - { id: broken }', ''].join('\n'));
        expect(readStockWorkflow(root).steps.map(({ kind, label, runs, arms, gate }) => (
            { kind, label, runs, gate, holds: arms?.map(arm => `${arm.label}: ${arm.steps.map(step => step.id)}`) }))).toEqual([
            { kind: 'prompt', label: 'Ask your assistant', runs: 'Summarize it …' },
            { kind: 'shell', label: 'Run in the shell', runs: 'npm test' },
            { kind: 'branch', label: 'Pick one way', runs: 'steps.checks.output.ok', holds: ['Then: a', 'Otherwise: b'] },
            { kind: 'loop', label: 'Repeat, up to 5 times', runs: 'while inputs.more', holds: ['Each time: c'] },
            { kind: 'gate', label: 'Look', gate: { answers: ['Yes', 'Reject'], onReject: 'Reject asks you again', file: 'spec.md' } },
            { kind: 'other', label: 'Another kind of step', runs: 'fan-out', holds: ['For each item: each'] },
            { kind: 'shell', label: 'Run in the shell', runs: '' },
            { kind: 'shell', label: 'Run in the shell', runs: 'set -e …' },
            { kind: 'other', label: 'A step that names no command', runs: 'Spec Kit refuses this workflow' },
        ]);
    });

    it('stops at a fixed number of steps when a small file names one list over and over', () => {
        const root = project();
        const levels = Array.from({ length: 7 }, (_, at) => `  l${at + 1}: &l${at + 1} [${Array(12).fill(`{ id: s, type: while, steps: *l${at} }`).join(', ')}]`);
        write(root, '.specify/workflows/w/workflow.yml', [
            'workflow: { id: w }', 'x:', '  l0: &l0 [{ id: s, command: speckit.plan }]', ...levels, 'steps: *l7', ''].join('\n'));
        expect(everyStep(readStockWorkflow(root).steps)).toHaveLength(500);
    });

    it('takes a hook on a step inside a branch, and draws no lane for it outside the run', () => {
        const root = project();
        write(root, '.specify/workflows/w/workflow.yml', [
            'workflow: { id: w }', 'steps:',
            '  - { id: plan, command: speckit.plan }',
            '  - { id: which, type: switch, expression: "{{ inputs.size }}", cases: { small: [{ id: loop, type: while, condition: "true", steps: [{ id: fix, command: speckit.converge }] }] } }',
            ''].join('\n'));
        write(root, '.claude/commands/speckit.converge.md', '');
        expect(hookableSteps(root)).toEqual(['plan', 'converge']);
        expect(readStockWorkflow(root).extra).toEqual([]);
        const spelled = formatStockCommands(readStockWorkflow(root), command => command.replace(/\./g, '-'));
        expect(spelled.steps[1].arms![0].steps[0].arms![0].steps[0].command).toBe('speckit-converge');
    });

    it('names the registry step a new hook of a command step goes under, and none for a gate', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);

        const [specify, gate] = readStockWorkflow(root).steps;

        expect(specify.hookStep).toBe('specify');
        expect(gate.hookStep).toBeUndefined();
    });

    it('keys the bug steps on the events Spec Kit fires for them', () => {
        const root = project();
        write(root, '.specify/workflows/bugfix/workflow.yml', [
            'workflow: { id: bugfix }', 'steps:', '  - { id: assess, command: speckit.bug.assess }',
            '  - { id: fix, command: speckit.bug.fix }', '  - { id: test, command: speckit.bug.test }', ''].join('\n'));
        write(root, '.specify/extensions.yml', 'hooks:\n  before_bug_fix:\n  - command: house-note\n');
        write(root, '.claude/skills/speckit-clarify/SKILL.md', '');

        const view = readStockWorkflow(root);

        expect(view.steps.map(step => step.hookStep)).toEqual(['bug_assess', 'bug_fix', 'bug_test']);
        expect(view.steps[1].hooks[0]).toMatchObject({ step: 'bug_fix', command: 'house-note' });
        expect(view.extra).toEqual([]);
    });

    it('reads the GitHub extension\'s command as the step it fires', () => {
        const root = project();
        write(root, '.claude/skills/speckit-github-taskstoissues/SKILL.md', '');
        write(root, '.specify/extensions.yml', 'hooks:\n  before_taskstoissues:\n  - command: house-note\n');
        expect(extraSteps(root, []).map(step => [step.id, step.hooks.length])).toEqual([['taskstoissues', 1]]);
    });

    it('takes no hook on a step whose command fires none', () => {
        const root = project();
        write(root, '.specify/workflows/assess/workflow.yml',
            'workflow: { id: assess }\nsteps:\n  - { id: intake, command: speckit.assess.intake }\n');
        expect(readStockWorkflow(root).steps[0].hookStep).toBeUndefined();
        expect(hookableSteps(root)).toEqual([]);
    });

    it('offers clarify, converge and any hooked step beside a run that leaves them out', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);
        for (const name of ['specify', 'clarify', 'converge', 'analyze', 'checklist', 'companion-plan']) {
            write(root, `.claude/skills/speckit-${name}/SKILL.md`, '');
        }
        write(root, '.specify/extensions.yml', 'hooks:\n  after_analyze:\n  - command: house-note\n');

        expect(readStockWorkflow(root).extra!.map(step => step.id)).toEqual(['clarify', 'analyze', 'converge']);
        expect(hookableSteps(root)).toContain('converge');
        expect(extraSteps(root, ['specify', 'converge']).map(step => step.id)).toEqual(['clarify', 'analyze']);
    });

    it('attaches the registry hooks to their step, keeping a disabled one', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);
        write(root, '.specify/extensions.yml', REGISTRY);

        const specify = readStockWorkflow(root).steps[0];

        expect(specify.hooks).toHaveLength(2);
        expect(specify.hooks[0]).toMatchObject({
            when: 'before', step: 'specify', index: 0, enabled: true,
            description: 'Create feature branch before specification',
        });
        expect(specify.hooks[1]).toMatchObject({
            when: 'after', enabled: false, optional: true, conditional: true,
        });
    });

    it('falls back to the installed commands when there is no workflow file', () => {
        const root = project();
        fs.mkdirSync(path.join(root, '.specify'), { recursive: true });
        write(root, '.github/prompts/speckit.plan.prompt.md', 'plan');
        write(root, '.github/prompts/speckit.specify.prompt.md', 'specify');
        write(root, '.claude/skills/speckit-tasks/SKILL.md', 'tasks');
        write(root, '.claude/skills/speckit-companion-auto/SKILL.md', 'not stock');

        const view = readStockWorkflow(root);

        expect(view.source).toBe('commands');
        expect(view.workflow).toBeNull();
        expect(view.steps.map(step => step.id)).toEqual(['specify', 'plan', 'tasks']);
    });

    it('reports no hooks rather than failing on a registry it cannot read', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);
        write(root, '.specify/extensions.yml', 'hooks: [');

        const view = readStockWorkflow(root);

        expect(view.registry).toBeNull();
        expect(view.steps.every(step => step.hooks.length === 0)).toBe(true);
    });

    it('lists the templates it has, in run order, each with its path', () => {
        const root = project();
        fs.mkdirSync(path.join(root, '.specify'), { recursive: true });
        for (const file of ['spec-template.md', 'plan-template.md', 'house-template.md']) {
            write(root, `.specify/templates/${file}`, '# shape');
        }

        const view = readStockWorkflow(root);

        expect(view.templates.map(template => template.file))
            .toEqual(['spec-template.md', 'plan-template.md', 'house-template.md']);
        expect(view.templates[0]).toMatchObject({
            label: 'Spec',
            path: path.posix.join('.specify', 'templates', 'spec-template.md'),
            command: 'speckit.specify',
        });
        expect(view.templates[0].note).not.toContain('speckit');
        expect(view.templates[2]).toMatchObject({ label: 'house', command: '' });
    });

    it('says whether the constitution has been written, and names its command', () => {
        const root = project();
        fs.mkdirSync(path.join(root, '.specify'), { recursive: true });

        expect(readStockWorkflow(root).constitution)
            .toEqual({ command: 'speckit.constitution', written: false });

        write(root, '.specify/memory/constitution.md', '# Principles');
        expect(readStockWorkflow(root).constitution?.written).toBe(true);
    });

    it('draws the workflow it is asked for, and marks which one that is', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);
        write(root, '.specify/workflows/quick/workflow.yml', [
            'workflow:', '  id: "quick"', '  name: "Quick fix"',
            'steps:', '  - id: implement', '    command: speckit.implement', '',
        ].join('\n'));

        const drawn = readStockWorkflow(root, 'quick');

        expect(drawn.workflow?.id).toBe('quick');
        expect(drawn.steps.map(step => step.id)).toEqual(['implement']);
        expect(drawn.workflows.map(choice => [choice.id, choice.drawn]))
            .toEqual([['quick', true], ['speckit', false]]);
        // Asked for one that is not installed, it draws Spec Kit's own rather
        // than nothing: a board with no steps says the project has none.
        expect(readStockWorkflow(root, 'invented').workflow?.id).toBe('speckit');
    });
});

describe('how the board spells a command', () => {
    /** A project with a command in all three places the board names one. */
    function named(): string {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);
        write(root, '.specify/templates/spec-template.md', '# shape');
        write(root, '.specify/templates/plan-template.md', '# shape');
        return root;
    }

    const DOTTED = (command: string) => command;
    const DASHED = (command: string) => command.replace(/\./g, '-');

    /** The view as a reader sees it, with the file locations taken out. */
    function words(view: StockWorkflowView): string {
        return JSON.stringify(view, (key, value) => (key === 'path' ? undefined : value));
    }

    it.each([['dotted', DOTTED], ['dashed', DASHED]] as const)(
        'emits no command the %s formatter did not produce', (_host, format) => {
            const view = formatStockCommands(readStockWorkflow(named()), format);

            // A leading slash is the board's to draw, so a name carrying one is
            // a name baked into prose that no formatter ever saw.
            expect(words(view)).not.toContain('/speckit');
            for (const command of [
                ...view.steps.map(step => step.command),
                ...view.templates.map(template => template.command),
                view.constitution!.command,
            ].filter(Boolean)) {
                expect(command).toBe(format(command.replace(/-/g, '.')));
            }
        });

    it('leaves a dashed host no dotted name anywhere in the view', () => {
        const view = formatStockCommands(readStockWorkflow(named()), DASHED);

        expect(words(view)).not.toContain('speckit.');
        expect(view.constitution!.command).toBe('speckit-constitution');
        expect(view.steps[0].command).toBe('speckit-specify');
        expect(view.templates.find(template => template.file === 'spec-template.md')!.command)
            .toBe('speckit-specify');
    });

    it('leaves a gate and a template with no command alone', () => {
        const root = named();
        write(root, '.specify/templates/agent-file-template.md', '# context');

        const view = formatStockCommands(readStockWorkflow(root), DASHED);

        expect(view.steps.find(step => step.kind === 'gate')!.command).toBe('');
        expect(view.templates.find(t => t.file === 'agent-file-template.md')!.command).toBe('');
    });
});

describe('the files the board will open', () => {
    it('opens a path it drew', () => {
        const root = project();
        write(root, '.specify/templates/spec-template.md', '# shape');
        write(root, '.specify/extensions.yml', REGISTRY);
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);

        for (const rel of [
            path.posix.join('.specify', 'templates', 'spec-template.md'),
            path.posix.join('.specify', 'extensions.yml'),
            path.posix.join('.specify', 'workflows', 'speckit', 'workflow.yml'),
        ]) {
            expect(stockFileToOpen(root, rel)).toBe(path.join(root, rel));
        }
    });

    it('opens the constitution once it is written, and not before', () => {
        const root = project();
        fs.mkdirSync(path.join(root, '.specify'), { recursive: true });
        const rel = '.specify/memory/constitution.md';

        expect(readStockWorkflow(root).constitution).toEqual({ command: 'speckit.constitution', written: false });
        expect(stockFileToOpen(root, rel)).toBeNull();

        write(root, rel, '# Principles');
        expect(readStockWorkflow(root).constitution!.path).toBe(rel);
        expect(stockFileToOpen(root, rel)).toBe(path.join(root, rel));
    });

    it('refuses anything it did not draw', () => {
        const root = project();
        write(root, '.specify/templates/spec-template.md', '# shape');
        write(root, '.specify/companion.yml', 'steps: {}');
        write(root, 'package.json', '{}');

        for (const rel of [
            path.posix.join('.specify', 'companion.yml'),
            'package.json',
            path.posix.join('.specify', 'templates', '..', '..', 'package.json'),
            path.join('..', 'elsewhere', 'secrets.env'),
            '',
        ]) {
            expect(stockFileToOpen(root, rel)).toBeNull();
        }
    });
});

describe('whose each stock hook is', () => {
    it('marks an installed extension\'s hook as its, and a hand-written one as yours', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);
        write(root, '.specify/extensions.yml', [
            'installed:', '- git', 'hooks:', '  after_plan:',
            '  - extension: git', '    command: speckit.git.commit',
            '  - extension: house', '    command: house-note', '    prompt: Log it?',
            '    description: Log a house note', '',
        ].join('\n'));

        const plan = readStockWorkflow(root).steps[2];

        expect(plan.hooks.map(hook => [hook.command, hook.own, hook.prompt])).toEqual([
            ['speckit.git.commit', false, ''],
            ['house-note', true, 'Log it?'],
        ]);
    });

    it('counts an extension folder as installed even when the registry does not list it', () => {
        const root = project();
        write(root, '.specify/workflows/speckit/workflow.yml', WORKFLOW);
        write(root, '.specify/extensions/github/extension.yml', 'id: github\n');
        write(root, '.specify/extensions.yml', [
            'hooks:', '  before_specify:', '  - extension: github', '    command: speckit.github.label', '',
        ].join('\n'));

        expect(readStockWorkflow(root).steps[0].hooks[0].own).toBe(false);
    });
});

describe('which template layer is in force', () => {
    function layered(): string {
        const root = project();
        write(root, '.specify/templates/spec-template.md', '# Core spec\n');
        write(root, '.specify/templates/plan-template.md', '# Core plan\n');
        write(root, '.specify/templates/tasks-template.md', '# Core tasks\n');
        return root;
    }

    function template(root: string, file: string) {
        return readStockWorkflow(root).templates.find(t => t.file === file)!;
    }

    it('is core when nothing sits over it', () => {
        const root = layered();
        expect(template(root, 'spec-template.md')).toMatchObject({
            inForce: 'core',
            layers: [{ kind: 'core', source: '', strategy: 'replace',
                path: path.posix.join('.specify', 'templates', 'spec-template.md') }],
        });
    });

    it('is your override when there is one, over any preset', () => {
        const root = layered();
        write(root, '.specify/templates/overrides/spec-template.md', '# Ours\n');
        write(root, '.specify/presets/lean/templates/spec-template.md', '# Lean\n');

        const spec = template(root, 'spec-template.md');
        expect(spec.inForce).toBe('override');
        expect(spec.layers!.map(layer => layer.kind)).toEqual(['override', 'preset', 'core']);
        expect(spec.path).toBe(path.posix.join('.specify', 'templates', 'spec-template.md'));
    });

    it('is the preset with the lowest priority that replaces it', () => {
        const root = layered();
        write(root, '.specify/presets/lean/templates/plan-template.md', '# Lean\n');
        write(root, '.specify/presets/house/templates/plan-template.md', '# House\n');
        write(root, '.specify/presets/.registry', JSON.stringify({
            presets: { lean: { priority: 5 }, house: { priority: 1 } },
        }));

        expect(template(root, 'plan-template.md').layers!.map(layer => layer.source || layer.kind))
            .toEqual(['house', 'lean', 'core']);
    });

    it('skips a disabled preset', () => {
        const root = layered();
        write(root, '.specify/presets/lean/templates/plan-template.md', '# Lean\n');
        write(root, '.specify/presets/.registry', JSON.stringify({
            presets: { lean: { priority: 1, enabled: false } },
        }));
        expect(template(root, 'plan-template.md').inForce).toBe('core');
    });

    it('lists a preset that appends over the layer it composes onto', () => {
        const root = layered();
        write(root, '.specify/presets/rules/preset.yml', [
            'provides:', '  templates:', '  - type: template', '    name: tasks-template',
            '    file: extra/tasks-rules.md', '    strategy: append', '',
        ].join('\n'));
        write(root, '.specify/presets/rules/extra/tasks-rules.md', '## House rules\n');

        const tasks = template(root, 'tasks-template.md');
        expect(tasks.inForce).toBe('preset');
        expect(tasks.layers!.map(layer => [layer.kind, layer.source, layer.strategy])).toEqual([
            ['preset', 'rules', 'append'],
            ['core', '', 'replace'],
        ]);
    });

    it('is an extension\'s template when no preset or override provides one', () => {
        const root = layered();
        write(root, '.specify/extensions/house/templates/spec-template.md', '# House\n');
        expect(template(root, 'spec-template.md').layers![0]).toMatchObject({
            kind: 'extension', source: 'house',
        });
    });

    it('lists an override for a template core does not ship', () => {
        const root = layered();
        write(root, '.specify/templates/overrides/review-template.md', '# Review\n');

        const review = template(root, 'review-template.md');
        expect(review).toMatchObject({ inForce: 'override', label: 'review' });
        expect(review.path).toBe(path.posix.join('.specify', 'templates', 'overrides', 'review-template.md'));
        expect(stockFileToOpen(root, review.path)).not.toBeNull();
    });
});
