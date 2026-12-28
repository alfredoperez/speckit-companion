/**
 * One place the builder's stories get their data from.
 *
 * Shaped like `pipeline-graph.py` emits it, with this repository's real ids,
 * names and hook text — so a story shows the widths and the wrapping the panel
 * actually has to survive rather than the ones a short placeholder would.
 */
import type { ProjectSetup, SetupItem } from '../../../../src/protocol/setup';
import type {
    PipelineChoices,
    PipelineGraph,
    PipelineHook,
    PipelineNode,
    PipelinePhase,
    PipelineStep,
    StockHook,
} from '../../../../src/protocol/pipeline';

export const NO_CHANGES = {
    added: [], removed: [], reordered: false, hooks: 0,
    decisions: [], replaced: [], phases: [],
};

export function node(
    id: string, name: string, over: Partial<PipelineNode> = {},
): PipelineNode {
    return {
        id, name, kind: 'control', reads: [], writes: [], mayWrite: [], hooks: [], pinned: '',
        variants: [], source: `/ext/nodes/${id}.md`, replaced: false, shipped: true, ...over,
    };
}

export function hook(over: Partial<PipelineHook> = {}): PipelineHook {
    return {
        when: 'before', type: 'prompt', summary: 'Check the CHANGELOG is updated.',
        anchor: 'draft-spec', index: 0, note: '', ...over,
    };
}

export function phase(
    name: string, nodes: PipelineNode[], hooks: PipelineHook[] = [],
): PipelinePhase {
    return { name, nodes, hooks };
}

export function step(
    name: string, phases: PipelinePhase[], over: Partial<PipelineStep> = {},
): PipelineStep {
    return {
        name,
        inSequence: name !== 'auto',
        own: false,
        after: '',
        stockHooks: [],
        hooks: [],
        dropped: [],
        addOns: [],
        offers: {},
        frame: { source: `/ext/nodes/${name}/_frame.md`, replaced: false },
        phases,
        decisions: [],
        artifacts: [],
        template: null,
        changes: { ...NO_CHANGES },
        ...over,
    };
}

export const CHOICES: PipelineChoices = {
    skills: ['create-pr', 'code-review', 'verify-code-review', 'speckit-companion-doctor'],
    nodes: ['debug-timing', 'house-review', 'timing'],
    // What a stock install's registries actually carry, so the guide capture
    // shows the picker rather than an empty one.
    commands: [
        { id: 'speckit.git.initialize', label: 'speckit.git.initialize',
          note: 'Sets up the git repository', usually: 'before constitution', from: 'git' },
        { id: 'speckit.git.feature', label: 'speckit.git.feature',
          note: 'Creates the feature branch', usually: 'before specify', from: 'git' },
        { id: 'speckit.git.commit', label: 'speckit.git.commit',
          note: 'Commits outstanding changes, with a prompt first', from: 'git' },
        { id: 'speckit.companion.after-implement', label: 'speckit.companion.after-implement',
          note: 'Per-task journaling on implement', usually: 'after implement',
          from: 'companion' },
    ],
    fragments: [
        { name: 'outcomes', section: 'User Scenarios & Testing', for: 'specify',
          summary: 'Observable outcomes instead of prioritized user stories.' },
        { name: 'ears-requirements', section: 'User Scenarios & Testing', for: 'specify',
          summary: 'Numbered requirements with WHEN/THEN/SHALL criteria.' },
        { name: 'stories-classic', section: 'User Scenarios & Testing', for: 'specify',
          summary: "Stock spec-kit's three P1/P2/P3 stories." },
    ],
    // What `pipeline-graph.py` emits for the presets that ship.
    presets: [
        {
            name: 'brownfield',
            label: 'Brownfield',
            summary: 'For changing a system that already exists. It works on its own branch, a full run\'s task list is challenged before it runs, and a person opens the result before it is called done.',
            size: 'larger',
            folds: [],
            alsoWrites: ['verify.md'],
            adds: ['Resolve the spec folder, on a branch', 'Review the task list for gaps', 'Verify it by hand'],
        },
        {
            name: 'classic',
            label: 'Classic spec-kit',
            summary: 'Every change, small ones too, gets a spec, a plan and a task list with exactly the sections of Spec Kit\'s own templates. Companion only adds things around them, such as the run record and the checks on the code.',
            size: 'larger',
            folds: [],
            alsoWrites: [],
            adds: ['Draft the spec from Spec Kit\'s template', 'Self-check the spec against Spec Kit\'s template', 'Finalise the spec for a full run', 'Hand off to plan', 'Write the plan from Spec Kit\'s template', 'Check against the constitution, in Spec Kit\'s plan', 'Write the design side files at any size', 'Write the task list from Spec Kit\'s template'],
        },
        {
            name: 'forward-specs',
            label: 'Forward specs',
            summary: 'For a change that follows an earlier finished spec. It finds that spec, asks before linking it, and reads its decisions before drafting.',
            size: '',
            folds: [],
            alsoWrites: [],
            adds: ['Find the spec this change follows'],
        },
        {
            name: 'more-checks',
            label: 'More checks',
            summary: 'For a change that needs a careful review. The spec and plan open with what to review first, open choices are asked, claims nobody checked are marked, and a person checks the result by hand before it is called done.',
            size: 'larger',
            folds: [],
            alsoWrites: ['verify.md'],
            adds: ['Open with what to review', 'List the open questions', 'Ask about an open choice', 'Name the approach and the ones not taken', 'List how to check it by hand', 'Mark claims nobody checked', 'Put tests where the area\'s tests live', 'Verify it by hand'],
        },
        {
            name: 'roadmap',
            label: 'Roadmap',
            summary: 'For a change too big for one spec. It proposes smaller specs, waits for your yes, and links each one to a roadmap.',
            size: '',
            folds: [],
            alsoWrites: [],
            adds: ['Split an oversized change'],
        },
        {
            name: 'turbo',
            label: 'Turbo',
            summary: 'For teams whose own agents and skills already check the work. One short spec with its approach and task list, then the code. No plan step, no tasks step and no approvals, unless the change is risky.',
            size: 'smaller',
            folds: ['plan', 'tasks'],
            alsoWrites: [],
            adds: ['Treat the change as small'],
        },
    ],
};

/** A step this project added: its own directory, placed after implement. */
export const OWN_STEP = step('review', [
    phase('review', [node('review-work', 'Review the change')]),
], { own: true, after: 'implement', artifacts: ['review.md'] });

export function graph(
    steps: PipelineStep[], over: Partial<PipelineGraph> = {},
): PipelineGraph {
    return {
        steps,
        workflows: { available: ['shipped'], active: '' },
        choices: CHOICES,
        configured: false,
        customised: false,
        warnings: [],
        counts: {
            steps: steps.length,
            phases: steps.reduce((n, s) => n + s.phases.length, 0),
            nodes: steps.reduce((n, s) => n + s.phases.reduce((m, p) => m + p.nodes.length, 0), 0),
            hooks: steps.reduce((n, s) => n + s.changes.hooks, 0),
            stockHooks: steps.reduce((n, s) => n + s.stockHooks.length, 0),
        },
        ...over,
    };
}

// ── This repository's real pipeline ─────────────────────

export const SPECIFY = step('specify', [
    phase('gather', [
        node('resolve-dir', 'Resolve the spec folder', {
            pinned: 'load-context, draft-spec has to run after it',
        }),
        node('load-context', 'Load context', {
            kind: 'investigate', reads: ['resolve-dir'],
        }),
    ]),
    phase('author', [
        node('draft-spec', 'Draft the spec', {
            kind: 'author', writes: ['spec.md'], reads: ['resolve-dir'],
            hooks: [hook({
                when: 'before', type: 'node', summary: 'debug-timing', anchor: 'draft-spec',
            })],
        }),
        node('quality-checklist', 'Write the quality checklist', {
            kind: 'gate', writes: ['checklists/requirements.md'], reads: ['draft-spec'],
        }),
    ]),
    phase('classify', [
        node('classify-size', 'Classify the change size', { reads: ['draft-spec'] }),
        node('persist-size', 'Record the size verdict', { reads: ['classify-size'] }),
    ]),
    phase('wrap-up', [
        node('branch', 'Create the feature branch'),
        node('finalize', 'Finalise the spec', { reads: ['branch'] }),
        node('handoff', 'Hand off to the next step'),
    ]),
], {
    artifacts: ['spec.md', 'checklists/requirements.md'],
    template: { file: 'spec-template.md', sections: [], sectionsAvailable: [], chosenBy: {} },
    changes: { ...NO_CHANGES, hooks: 1 },
    decisions: [{
        node: 'classify-size',
        verdicts: [
            { name: 'simple', folds: ['plan', 'tasks'], warns: '' },
            { name: 'normal', folds: [], warns: '' },
            { name: 'oversized', folds: [], warns: 'This change is large enough to split.' },
        ],
    }],
});

export const PLAN = step('plan', [
    phase('gather', [
        node('size-budget', 'Apply the size budget'),
        node('gather-context', 'Gather context', { kind: 'investigate' }),
    ]),
    phase('author', [
        node('plan-doc', 'Write the plan', {
            kind: 'author', writes: ['plan.md'], reads: ['gather-context'],
            pinned: 'it has to run after gather-context and before constitution-check, side-files',
        }),
    ]),
    phase('check', [
        node('constitution-check', 'Check against the constitution', {
            kind: 'gate', reads: ['plan-doc'],
        }),
    ]),
    phase('wrap-up', [
        node('side-files', 'Write the design side files', {
            kind: 'author', reads: ['plan-doc'],
        }),
        node('handoff', 'Hand off to the next step'),
    ]),
], {
    artifacts: ['plan.md', 'research.md', 'data-model.md', 'contracts/'],
    template: { file: 'plan-template.md', sections: [], sectionsAvailable: [], chosenBy: {} },
});

export const TASKS = step('tasks', [
    phase('gather', [node('size-budget', 'Apply the size budget')]),
    phase('author', [
        node('tasks-doc', 'Write the task list', { kind: 'author', writes: ['tasks.md'] }),
    ]),
    phase('check', [node('review-gaps', 'Review for gaps', { kind: 'gate' })]),
    phase('wrap-up', [node('handoff', 'Hand off to the next step')]),
], { artifacts: ['tasks.md'], template: { file: 'tasks-template.md', sections: [], sectionsAvailable: [], chosenBy: {} } });

export const IMPLEMENT = step('implement', [
    phase('execute', [
        node('implement-exec', 'Execute the tasks', { kind: 'author', writes: ['tasks.md'] }),
    ]),
    phase('wrap-up', [
        node('complete', 'Mark the spec complete', {
            hooks: [
                hook({
                    when: 'before', type: 'command', anchor: 'complete', index: 0,
                    summary: 'python3 .specify/extensions/companion/scripts/doctor.py --chat || true',
                }),
                hook({
                    when: 'before', type: 'prompt', anchor: 'complete', index: 1,
                    summary: 'Read the doctor report above and act on it by this rule. FIX IN '
                        + 'THIS RUN only what is this run\'s own unfinished bookkeeping.',
                }),
            ],
        }),
        node('handoff', 'Hand off at the end', {
            hooks: [
                hook({
                    when: 'after', type: 'prompt', anchor: 'handoff', index: 0,
                    summary: 'Before this spec is marked complete, self-review your full diff.',
                }),
                hook({
                    when: 'after', type: 'skill', anchor: 'handoff', index: 1,
                    summary: 'create-pr', note: 'Do not merge.',
                }),
            ],
        }),
    ]),
], { changes: { ...NO_CHANGES, hooks: 4 } });

export const AUTO = step('auto', [
    phase('orchestrate', [node('orchestrate', 'Run every step in order')]),
    phase('wrap-up', [node('handoff', 'Hand off at the end')]),
], { inSequence: false });

/** The hooks this repository's own spec-kit extensions register. */
export const STOCK: StockHook[] = [
    {
        when: 'before', extension: 'git', command: 'speckit.git.feature',
        description: 'Create feature branch before specification',
        optional: false, conditional: false,
    },
    {
        when: 'after', extension: 'git', command: 'speckit.git.commit',
        description: 'Auto-commit after specification', optional: true, conditional: false,
    },
    {
        when: 'after', extension: 'companion', command: 'speckit.companion.after-specify',
        description: 'Record specify completion into .spec-context.json',
        optional: false, conditional: true,
    },
];

/**
 * One lane carrying three of the project's own nodes, plus two swapped sections.
 *
 * No other fixture has more than one `yours` on a lane, so "a wall of purple"
 * could not be judged from any capture — which is what the mark was accused of
 * being.
 */
export const SPECIFY_THREE_YOURS = step('specify', [
    phase('gather', [
        node('resolve-dir', 'Resolve the spec folder', {
            pinned: 'load-context, draft-spec has to run after it',
        }),
        node('load-context', 'Load context', {
            kind: 'investigate', reads: ['resolve-dir'], replaced: true,
        }),
    ]),
    phase('author', [
        node('draft-spec', 'Draft the spec', {
            kind: 'author', writes: ['spec.md'], reads: ['resolve-dir'], replaced: true,
        }),
        node('quality-checklist', 'Write the quality checklist', {
            kind: 'gate', writes: ['checklists/requirements.md'], reads: ['draft-spec'],
            replaced: true,
        }),
    ]),
], {
    artifacts: ['spec.md', 'checklists/requirements.md'],
    template: {
        file: 'spec-template.md',
        sections: ['User Scenarios & Testing', 'Requirements'],
        sectionsAvailable: ['User Scenarios & Testing', 'Requirements', 'Success Criteria'],
        chosenBy: { 'User Scenarios & Testing': 'outcomes', Requirements: 'ears-requirements' },
    },
    changes: {
        ...NO_CHANGES,
        replaced: ['load-context', 'draft-spec', 'quality-checklist'],
    },
});

/**
 * A step declaring no phases at all.
 *
 * Every affordance for adding something lives in a phase header, so a step
 * without one had no way in: its name, `0 nodes`, and nothing else.
 */
export const NO_PHASES = step('doctor', [], { inSequence: false, own: true });

/** The whole pipeline, as this repository runs it. */
export const WHOLE = graph([AUTO, SPECIFY, PLAN, TASKS, IMPLEMENT], {
    configured: true,
    customised: true,
    workflows: { available: ['shipped', 'bugfix'], active: '' },
});

/** One row of Project setup. */
export function setupItem(over: Partial<SetupItem> & { id: string; name: string }): SetupItem {
    return { version: '1.0.0', description: '', author: '', enabled: true, facts: '', details: [], ...over };
}

export const SETUP: ProjectSetup = {
    cli: true, unsupported: [], registry: true,
    installed: {
        extension: [
            setupItem({
                id: 'git', name: 'Git Branching Workflow', version: '1.0.11', latest: '1.1.0', author: 'spec-kit-core',
                facts: '5 commands · 18 hooks', file: '.specify/extensions/git/extension.yml',
                description: 'Feature branch creation, numbering (sequential/timestamp), templating, validation, and Git remote detection',
                details: [
                    { label: 'Commands', value: 'speckit.git.feature, speckit.git.validate, speckit.git.remote, speckit.git.initialize, speckit.git.commit' },
                    { label: 'Priority', value: '10' },
                ],
            }),
            setupItem({
                id: 'companion', name: 'SpecKit Companion', version: '0.31.0', author: 'alfredoperez',
                facts: '23 commands · 16 hooks', file: '.specify/extensions/companion/extension.yml',
                description: 'Spec-driven development with live progress.',
            }),
            setupItem({
                id: 'bug', name: 'Bug Triage Workflow', version: '1.0.2', author: 'spec-kit-core', enabled: false,
                facts: '3 commands', file: '.specify/extensions/bug/extension.yml',
                description: 'Assess, fix, and validate bug reports against the codebase',
            }),
        ],
        bundle: [setupItem({ id: 'bugfix', name: 'bugfix', version: '1.0.3', facts: 'Brings extension bug 1.0.2, workflow bugfix 1.0.1', details: [{ label: 'Brings', value: 'extension bug 1.0.2, workflow bugfix 1.0.1' }] })],
        workflow: [
            setupItem({
                id: 'speckit', name: 'Full SDD Cycle', version: '1.0.2', facts: '6 steps',
                description: 'Runs specify → plan → tasks → implement with review gates',
                file: '.specify/workflows/speckit/workflow.yml',
                inputs: [
                    { name: 'spec', type: 'string', prompt: 'Describe what you want to build', initial: '', required: true },
                    { name: 'scope', type: 'string', prompt: 'Scope of the work', initial: 'full', choices: ['full', 'backend-only', 'frontend-only'] },
                ],
            }),
            setupItem({
                id: 'bugfix', name: 'Guided Bug Fix', version: '1.0.1', enabled: false, facts: '4 steps',
                description: 'Runs bug assess → human review gate → bug fix → bug test on a bug report',
                file: '.specify/workflows/bugfix/workflow.yml',
            }),
        ],
        preset: [
            setupItem({
                id: 'lean', name: 'Lean Workflow', version: '1.0.0', latest: '1.1.0', priority: 10, facts: '5 files · priority 10',
                description: 'Minimal core workflow commands - just the prompt, just the artifact',
                details: [
                    { label: 'Replaces', value: 'speckit.specify, speckit.plan, speckit.tasks' }, { label: 'From', value: 'Spec Kit' },
                ],
                warning: "Overlaps speckit.specify, speckit.plan: Companion's hooks or templates may be bypassed.",
                file: '.specify/presets/lean/preset.yml',
            }),
            setupItem({
                id: 'acme-house-style', name: 'Acme House Style', version: '1.2.0', enabled: false, priority: 20,
                facts: '1 file · priority 20', description: "The team's own spec template.",
                details: [{ label: 'Replaces', value: 'spec-template (wrap)' }, { label: 'From', value: 'a folder or an address' }],
                file: '.specify/presets/acme-house-style/preset.yml',
            }),
        ],
        assistant: [
            setupItem({
                id: 'claude', name: 'Claude Code', version: '', facts: 'Skills in .claude/skills · every file in place', isDefault: true, sends: 'Claude Code',
            }),
            setupItem({
                id: 'gemini', name: 'Gemini CLI', version: '', facts: 'Commands in .gemini/commands', sends: 'Gemini CLI', stale: true, edited: true,
                warning: '2 command files are missing. 1 command file is edited.',
                details: [
                    { label: 'Missing', value: '.gemini/commands/speckit.plan.toml, .gemini/commands/speckit.tasks.toml' },
                    { label: 'Edited', value: '.gemini/commands/speckit.specify.toml' },
                ],
            }),
            setupItem({ id: 'kimi', name: 'Kimi Code', version: '', facts: 'Skills in .kimi-code/skills · every file in place' }),
        ],
    },
    catalogs: {
        extension: {
            state: 'ready', failed: false,
            available: [
                setupItem({ id: 'assess', name: 'Product Assessment Workflow', version: '1.0.0', author: 'spec-kit-core', facts: '', description: 'Decide whether a proposed solution is worth building' }),
                setupItem({ id: 'agent-context', name: 'Coding Agent Context', version: '1.0.3', author: 'spec-kit-core', facts: '' }),
            ],
            listed: [
                setupItem({ id: 'ado', name: 'Spec Kit for Azure DevOps', version: '0.4.0', author: 'praveenlavu', facts: '6 commands · 2 hooks', repository: 'https://github.com/example/ado', archive: 'https://github.com/example/ado/archive/refs/tags/v0.4.0.zip' }),
                setupItem({ id: 'reconcile', name: 'Reconcile Extension', version: '1.3.1', author: 'stn1slv', facts: '1 command', repository: 'https://github.com/example/reconcile' }),
                setupItem({ id: 'jira', name: 'Jira Integration', version: '3.0.0', author: 'mbachorik', facts: '3 commands · 1 hook', repository: 'https://github.com/example/jira' }),
            ],
        },
        bundle: {
            state: 'ready', failed: false,
            available: [setupItem({
                id: 'assess', name: 'Assessment Bundle', author: 'GitHub', facts: '1 extension · 1 workflow',
                description: 'Decide whether an idea is worth building, with a human gate',
                details: [{ label: 'Brings', value: 'extension assess 1.0.0, workflow assess 1.0.0' }],
            })],
            listed: [setupItem({
                id: 'ado', name: 'Spec Kit for Azure DevOps', version: '0.4.0', author: 'praveenlavu',
                facts: '1 extension · 1 workflow', repository: 'https://github.com/example/ado',
            })],
        }, workflow: {
            state: 'ready', failed: false,
            available: [setupItem({
                id: 'assess', name: 'Guided Assessment', author: 'GitHub',
                description: 'Runs intake → research → define → validate → decide with a human gate',
            })],
            listed: [setupItem({
                id: 'pipeline', name: 'Parallel Pipeline', version: '1.2.0', author: 'example', repository: 'https://github.com/example/pipeline',
            })],
        },
        preset: {
            state: 'ready', failed: false,
            available: [setupItem({
                id: 'constitution-sync', name: 'Constitution Sync', version: '1.0.0', author: 'github',
                description: 'Keeps the templates in step with the constitution',
            })],
            listed: [
                ['a11y-governance', 'A11Y Governance', '0.4.7', 'Thorsten Hindermann'],
                ['canon-core', 'Canon Core', '0.2.0', 'Maxim Stupakov'],
                ['fiction-book', 'Fiction Book Writing', '1.9.0', 'Andreas Daumann'],
                ['pirate', 'Pirate Speak', '1.0.0', 'arunt14'],
                ['screenwriting', 'Screenwriting', '1.1.0', 'Andreas Daumann'],
                ['toc-navigation', 'Table of Contents Navigation', '1.0.0', 'Quratulain-bilal'],
                ['vscode-ask', 'VS Code Ask Questions', '1.0.0', 'fdcastel'],
            ].map(([id, name, version, author]) => setupItem({
                id, name, version, author, repository: `https://github.com/example/${id}`,
            })),
        },
        assistant: {
            state: 'ready', failed: false,
            available: [
                setupItem({ id: 'codex', name: 'Codex CLI', version: '', facts: 'Companion can send to it', sends: 'Codex CLI' }),
                setupItem({ id: 'copilot', name: 'GitHub Copilot', version: '', facts: 'Companion can send to it', sends: 'GitHub Copilot CLI' }),
                setupItem({ id: 'goose', name: 'Goose', version: '', facts: "Companion can't send to it" }),
            ],
            listed: [],
        },
    },
    change: null,
    keeping: { way: 'forward', kept: ['specs'], tracked: ['specs'], unread: [], git: true },
};
