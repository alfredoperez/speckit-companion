/**
 * Every situation the Workflow Builder can be in, side by side.
 *
 * The panel is hard to review from a running extension: reaching a state means
 * editing `companion.yml`, rebuilding, and hoping the state you wanted is the
 * one you got. Half of these — a broken configuration, a build mid-flight, a
 * node nothing can be dragged past — are awkward or slow to reach on purpose.
 *
 * So each one is a story. What they are FOR is the review: a state that reads
 * badly here reads badly in the panel.
 */
import type { Meta, StoryObj } from '@storybook/preact';
import { BrokenPipeline } from '../BrokenPipeline';
import { Canvas } from '../Canvas';
import { DecisionForm } from '../DecisionForm';
import { BuildBar } from '../BuildBar';
import { Header } from '../Header';
import { StockBoard } from '../StockBoard';
import { ExtraLanes } from '../StockLanes';
import type {
    PipelineGraph,
    PipelineHook,
    PipelineNode,
    PipelinePhase,
    PipelineRepair,
    PipelineStep,
    StockHookRow,
    StockStepRow,
    StockTemplate,
    StockWorkflowView,
} from '../../../../src/protocol/pipeline';

// ── Fixtures ────────────────────────────────────────────
// Shaped like `pipeline-graph.py` emits them. The ids, names and hook text are
// this repository's real pipeline, so the stories show the widths and the
// wrapping the panel actually has to survive.

const NO_CHANGES = {
    added: [], removed: [], reordered: false, hooks: 0, decisions: [], replaced: [],
    phases: [],
};

function node(id: string, name: string, over: Partial<PipelineNode> = {}): PipelineNode {
    return {
        id, name, kind: 'control', reads: [], writes: [], mayWrite: [], hooks: [], variants: [],
        source: `/ext/nodes/${id}.md`, replaced: false, shipped: true, pinned: '', ...over,
    };
}

function phase(name: string, nodes: PipelineNode[], hooks: PipelineHook[] = []): PipelinePhase {
    return { name, nodes, hooks };
}

function step(name: string, phases: PipelinePhase[], over: Partial<PipelineStep> = {}): PipelineStep {
    return {
        name, inSequence: name !== 'auto', own: false, after: '',
        stockHooks: [], dropped: [], addOns: [], offers: {}, phases,
        hooks: [],
        frame: { source: `/ext/nodes/${name}/_frame.md`, replaced: false },
        decisions: [], artifacts: [], template: null,
        changes: { ...NO_CHANGES }, ...over,
    };
}

function graph(steps: PipelineStep[], over: Partial<PipelineGraph> = {}): PipelineGraph {
    return {
        steps,
        workflows: { available: ['shipped'], active: '' },
        choices: { skills: [], nodes: [], commands: [], fragments: [], presets: [] },
        configured: false,
        customised: false,
        warnings: [],
        counts: {
            steps: steps.length,
            phases: steps.reduce((n, s) => n + s.phases.length, 0),
            nodes: steps.reduce((n, s) => n + s.phases.reduce((m, p) => m + p.nodes.length, 0), 0),
            // Counted, not zeroed. Hardcoding these produced a capture whose
            // header said `nothing attached` above a lane drawing five hooks.
            hooks: steps.reduce((n, s) => n + s.changes.hooks, 0),
            stockHooks: steps.reduce((n, s) => n + s.stockHooks.length, 0),
        },
        ...over,
    };
}

/** The shipped `specify` step, as it really is. */
const SPECIFY = step('specify', [
    phase('gather', [
        node('resolve-dir', 'Resolve the spec folder', { kind: 'control' }),
        node('load-context', 'Load context', { kind: 'investigate', reads: ['resolve-dir'] }),
    ]),
    phase('author', [
        node('draft-spec', 'Draft the spec', { kind: 'author', writes: ['spec.md'], reads: ['resolve-dir'] }),
        node('quality-checklist', 'Quality checklist', {
            kind: 'gate', writes: ['checklists/requirements.md'], reads: ['draft-spec'],
        }),
    ]),
    phase('classify', [
        node('classify-size', 'Classify the change size', { kind: 'control', reads: ['draft-spec'] }),
        node('persist-size', 'Record the verdict', { kind: 'control', reads: ['classify-size'] }),
    ]),
], {
    artifacts: ['spec.md', 'checklists/requirements.md'],
    template: { file: 'spec-template.md', sections: [], sectionsAvailable: [], chosenBy: {} },
    decisions: [{
        node: 'classify-size',
        verdicts: [
            { name: 'simple', folds: ['plan', 'tasks'], warns: '' },
            { name: 'normal', folds: [], warns: '' },
        ],
    }],
});

const PLAN = step('plan', [
    phase('gather', [
        node('size-budget', 'Apply the size budget'),
        node('gather-context', 'Gather context', { kind: 'investigate' }),
    ]),
    phase('author', [node('plan-doc', 'Write the plan', { kind: 'author', writes: ['plan.md'] })]),
    phase('check', [node('constitution-check', 'Constitution check', { kind: 'gate' })]),
], { artifacts: ['plan.md'], template: { file: 'plan-template.md', sections: [], sectionsAvailable: [], chosenBy: {} } });

const noop = () => undefined;
const CANVAS_ACTIONS = {
    onOpenNode: noop, onRestoreNode: noop,
    onReorder: noop, onAddHook: noop, onEditHook: noop,
    onAddNode: noop, onOpenFrame: noop, onReplaceStep: noop, onSetPhases: noop,
    onNewStep: noop, onMoveNode: noop, onAddTo: noop,
};
const HEADER_ACTIONS = {
    onPreview: noop, onBuild: noop, onOpenConfig: noop,
    onSelectWorkflow: noop, onNewWorkflow: noop,
};
const BAR_ACTIONS = {
    onBuild: noop, onPreview: noop, onUndo: noop, onDismissStatus: noop,
    onEditHook: noop, onRemoveHook: noop, onShowStep: noop,
    report: null, status: null,
};

const meta: Meta = { title: 'VS Code Extension/Pipeline Builder/Situations' };
export default meta;
type Story = StoryObj;

// ── 1. The default: a project that has changed nothing ──

export const ShippedDefault: Story = {
    name: '1 · Nothing changed',
    render: () => (
        <div class="builder">
            <Header graph={graph([SPECIFY, PLAN])} buildState="unconfigured" busy={false} {...HEADER_ACTIONS} />
            <Canvas graph={graph([SPECIFY, PLAN])} {...CANVAS_ACTIONS} />
        </div>
    ),
};

// ── 2. Origin: what is shipped and what is the project's ──

export const OneNodeReplaced: Story = {
    name: '2 · One node is the project\'s own',
    render: () => {
        const ours = step('specify', [
            phase('author', [
                node('draft-spec', 'Draft the spec (ours)', {
                    kind: 'author', writes: ['spec.md'], replaced: true,
                    source: '/proj/.specify/companion/nodes/specify/draft-spec.md',
                }),
                node('quality-checklist', 'Quality checklist', { kind: 'gate' }),
            ]),
        ], { changes: { ...NO_CHANGES, replaced: ['draft-spec'] } });
        const g = graph([ours], { configured: true, customised: true });
        return (
            <div class="builder">
                <Header graph={g} buildState="current" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

export const TemplateSectionReplaced: Story = {
    name: '3 · A template section is the project\'s own',
    render: () => {
        const g = graph([step('specify', [
            phase('author', [node('draft-spec', 'Draft the spec', { kind: 'author', writes: ['spec.md'] })]),
        ], {
            template: { file: 'spec-template.md', sections: ['User Scenarios & Testing'], sectionsAvailable: [], chosenBy: {} },
            artifacts: ['spec.md'],
        })], { configured: true, customised: true });
        return (
            <div class="builder">
                <Header graph={g} buildState="current" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

// ── 3. Hooks: every type, both sides, real text ──────────

export const EveryHookType: Story = {
    name: '4 · All four hook types',
    render: () => {
        const g = graph([step('implement', [
            phase('wrap-up', [
                node('complete', 'Mark the spec complete', {
                    hooks: [
                        { when: 'before', type: 'command', summary: 'python3 .specify/extensions/companion/scripts/doctor.py --chat || true', anchor: '', index: 0, note: ''  },
                        { when: 'before', type: 'node', summary: 'debug-timing', anchor: '', index: 0, note: ''  },
                    ],
                }),
                node('handoff', 'Hand off at the end', {
                    hooks: [
                        { when: 'after', type: 'prompt', summary: 'Before this spec is marked complete, self-review your full diff against the project conventions and the review checklist, and fix any violations you find.', anchor: '', index: 0, note: ''  },
                        { when: 'after', type: 'skill', summary: 'create-pr', anchor: '', index: 0, note: ''  },
                    ],
                }),
            ], [{ when: 'before', type: 'prompt', summary: 'Read the doctor report above and act on it.', anchor: '', index: 0, note: ''  }]),
        ], { changes: { ...NO_CHANGES, hooks: 5 } })], { configured: true, customised: true });
        return (
            <div class="builder">
                <Header graph={g} buildState="current" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

export const OneVeryLongHook: Story = {
    name: '5 · A hook longer than the panel',
    render: () => {
        const g = graph([step('implement', [
            phase('wrap-up', [node('complete', 'Mark the spec complete', {
                hooks: [{
                    when: 'before', type: 'prompt', anchor: '', index: 0, note: '',
                    summary: 'Read the doctor report above and act on it by this rule. FIX IN THIS RUN only what is this run\'s own unfinished bookkeeping — tasks completed but never journaled, a living-spec delta not yet folded. Those are yours and they are cheap. DO NOT fix anything else here: drift, template violations, step bleed, and capture failures are separate work, and folding them into the tail of an unrelated spec produces a diff nobody can review.',
                }],
            })]),
        ], { changes: { ...NO_CHANGES, hooks: 1 } })], { configured: true, customised: true });
        return <Canvas graph={g} {...CANVAS_ACTIONS} />;
    },
};

export const ManyHooksOneAnchor: Story = {
    name: '6 · Several hooks on one node',
    render: () => {
        const g = graph([step('implement', [
            phase('wrap-up', [node('handoff', 'Hand off at the end', {
                hooks: [
                    { when: 'after', type: 'prompt', summary: 'Self-review your full diff against the project conventions.', anchor: '', index: 0, note: ''  },
                    { when: 'after', type: 'prompt', summary: 'Run the code-simplifier agent on the files you changed.', anchor: '', index: 0, note: ''  },
                    { when: 'after', type: 'skill', summary: 'create-pr', anchor: '', index: 0, note: ''  },
                ],
            })]),
        ], { changes: { ...NO_CHANGES, hooks: 3 } })], { configured: true, customised: true });
        return <Canvas graph={g} {...CANVAS_ACTIONS} />;
    },
};

// ── 4. The decision ─────────────────────────────────────

export const RoutingAsShipped: Story = {
    name: '7 · Routing, as it ships',
    render: () => <Canvas graph={graph([SPECIFY])} {...CANVAS_ACTIONS} />,
};

export const RoutingChanged: Story = {
    name: '8 · Routing the project changed',
    render: () => {
        const moved = step('specify', SPECIFY.phases, {
            decisions: [{
                node: 'classify-size',
                verdicts: [
                    { name: 'simple', folds: ['tasks'], warns: '' },
                    { name: 'normal', folds: [], warns: '' },
                    { name: 'oversized', folds: [], warns: 'This change is large enough to split.' },
                ],
            }],
            changes: { ...NO_CHANGES, decisions: ['classify-size'] },
        });
        const g = graph([moved], { configured: true, customised: true });
        return (
            <div class="builder">
                <Header graph={g} buildState="stale" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

// ── 5. Recipe changes ───────────────────────────────────

export const NodeDropped: Story = {
    name: '9 · A node the project dropped',
    render: () => {
        const g = graph([step('specify', [
            phase('author', [node('draft-spec', 'Draft the spec', { kind: 'author', writes: ['spec.md'] })]),
        ], { changes: { ...NO_CHANGES, removed: ['quality-checklist'] } })],
            { configured: true, customised: true });
        return (
            <div class="builder">
                <Header graph={g} buildState="never-built" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

export const NodesReordered: Story = {
    name: '10 · Nodes the project reordered',
    render: () => {
        const g = graph([step('plan', [
            phase('gather', [
                node('gather-context', 'Gather context', { kind: 'investigate' }),
                node('size-budget', 'Apply the size budget'),
            ]),
        ], { changes: { ...NO_CHANGES, reordered: true } })], { configured: true, customised: true });
        return (
            <div class="builder">
                <Header graph={g} buildState="current" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

export const EverythingChangedAtOnce: Story = {
    name: '11 · Every kind of change at once',
    render: () => {
        const g = graph([step('specify', [
            phase('author', [
                node('draft-spec', 'Draft the spec (ours)', {
                    kind: 'author', writes: ['spec.md'], replaced: true,
                    hooks: [{ when: 'after', type: 'skill', summary: 'verify-code-review', anchor: '', index: 0, note: ''  }],
                }),
            ]),
        ], {
            template: { file: 'spec-template.md', sections: ['User Scenarios & Testing', 'Requirements'], sectionsAvailable: [], chosenBy: {} },
            artifacts: ['spec.md'],
            changes: {
                added: [], removed: ['quality-checklist'], reordered: true,
                hooks: 1, decisions: ['classify-size'], replaced: ['draft-spec'],
                phases: ['author'],
            },
        })], { configured: true, customised: true, counts: { steps: 1, phases: 1, nodes: 1, hooks: 1, stockHooks: 0 } });
        return (
            <div class="builder">
                <Header graph={g} buildState="stale" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

// ── 6. Header states ────────────────────────────────────

export const BuildIsBehind: Story = {
    name: '12 · The build is behind the file',
    render: () => {
        const g = graph([SPECIFY], { configured: true, customised: true });
        return (
            <div class="builder builder--bar" style="height: 820px;">
                <Header graph={g} buildState="stale" barUp busy={false} {...HEADER_ACTIONS} />
                <BuildBar graph={g} buildState="stale" busy={false} {...BAR_ACTIONS} />
                <div class="builder-body"><Canvas graph={g} {...CANVAS_ACTIONS} /></div>
            </div>
        );
    },
};

export const NeverBuilt: Story = {
    name: '13 · Configured but never built',
    render: () => {
        const g = graph([SPECIFY], { configured: true, customised: true });
        return (
            <div class="builder builder--bar" style="height: 820px;">
                <Header graph={g} buildState="never-built" barUp busy={false} {...HEADER_ACTIONS} />
                <BuildBar graph={g} buildState="never-built" busy={false} {...BAR_ACTIONS} />
                <div class="builder-body"><Canvas graph={g} {...CANVAS_ACTIONS} /></div>
            </div>
        );
    },
};

export const Building: Story = {
    name: '14 · A build is running',
    render: () => (
        <Header graph={graph([SPECIFY], { configured: true, customised: true })}
            buildState="current" busy {...HEADER_ACTIONS} />
    ),
};

export const WithWarnings: Story = {
    name: '15 · The build reported a warning',
    render: () => (
        <Header
            graph={graph([SPECIFY], {
                configured: true,
                warnings: [
                    "hook anchor 'draft-specs' for specify.before not in active recipe — skipped",
                    "hook anchor 'wrapup' for implement.after not in active recipe — skipped",
                ],
            })}
            buildState="current" busy={false} {...HEADER_ACTIONS} />
    ),
};

// ── 7. Scale and edges ──────────────────────────────────

const TASKS = step('tasks', [
    phase('author', [node('tasks-doc', 'Write the task list', { kind: 'author', writes: ['tasks.md'] })]),
    phase('check', [node('review-gaps', 'Review for gaps', { kind: 'gate' })]),
], { artifacts: ['tasks.md'] });

const IMPLEMENT = step('implement', [
    phase('execute', [node('implement-exec', 'Execute the tasks', { kind: 'author', writes: ['tasks.md'] })]),
    phase('wrap-up', [
        node('complete', 'Mark the spec complete'),
        node('handoff', 'Hand off at the end'),
    ]),
]);

export const TheWholePipeline: Story = {
    name: '16 · All five steps',
    render: () => {
        const g = graph([
            step('auto', [
                phase('orchestrate', [node('orchestrate', 'Run every step in order')]),
                phase('wrap-up', [node('handoff', 'Hand off at the end')]),
            ]),
            SPECIFY, PLAN, TASKS, IMPLEMENT,
        ], { configured: true, customised: true });
        return (
            <div class="builder">
                <Header graph={g} buildState="current" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

export const EmptyPhase: Story = {
    name: '17 · A step whose phase has one node',
    render: () => (
        <Canvas graph={graph([step('implement', [phase('execute', [
            node('implement-exec', 'Execute the tasks', { kind: 'author', writes: ['tasks.md'] }),
        ])])])} {...CANVAS_ACTIONS} />
    ),
};

export const NoPhases: Story = {
    name: '18 · A step with no phases declared',
    render: () => (
        <Canvas graph={graph([step('doctor', [])])} {...CANVAS_ACTIONS} />
    ),
};

export const SeveralWorkflows: Story = {
    name: '20 · Several saved workflows',
    render: () => (
        <Header
            graph={graph([SPECIFY], {
                configured: true, customised: true,
                workflows: { available: ['shipped', 'bugfix', 'client'], active: 'bugfix' },
            })}
            buildState="current" busy={false} {...HEADER_ACTIONS} />
    ),
};

export const APinnedNode: Story = {
    name: '21 · A node nothing can be dragged past',
    render: () => (
        <Canvas graph={graph([step('specify', [
            phase('gather', [
                node('resolve-dir', 'Resolve the spec folder', {
                    pinned: 'load-context has to run after it',
                }),
                node('load-context', 'Load context', {
                    kind: 'investigate', reads: ['resolve-dir'],
                    pinned: 'it has to run after resolve-dir',
                }),
            ]),
            phase('wrap-up', [
                node('finalize', 'Finalize'),
                node('handoff', 'Hand off to the next step'),
            ]),
        ])])} {...CANVAS_ACTIONS} />
    ),
};

export const NarrowPanel: Story = {
    name: '19 · A narrow panel',
    render: () => {
        const g = graph([SPECIFY, PLAN, TASKS, IMPLEMENT], { configured: true, customised: true });
        return (
            <div class="builder" style={{ width: '380px', height: 'auto' }}>
                <Header graph={g} buildState="stale" busy={false} {...HEADER_ACTIONS} />
                <Canvas graph={g} {...CANVAS_ACTIONS} />
            </div>
        );
    },
};

// ── Every anchor, filled and empty ──────────────────────
// The board used to draw only the hooks a project had written, so the places
// work *could* attach were invisible until you hovered them.

export const EveryAnchorIsDrawn = {
    name: '26 \u00b7 Every place a hook can attach',
    render: () => (
        <Canvas graph={graph([step('specify', [
            phase('gather', [
                node('resolve-dir', 'Resolve the spec folder'),
                node('load-context', 'Load context', { kind: 'investigate' }),
            ]),
            phase('author', [
                node('draft-spec', 'Draft the spec', { kind: 'author', writes: ['spec.md'] }),
            ], [{
                when: 'before', type: 'node', summary: 'debug-timing',
                anchor: 'author', index: 0, note: '',
            }]),
        ])])} {...CANVAS_ACTIONS} />
    ),
};

export const StockHooksInTheLane = {
    name: '27 \u00b7 Where each hook came from',
    render: () => (
        <Canvas graph={graph([step('specify', [
            phase('gather', [node('resolve-dir', 'Resolve the spec folder')]),
            phase('wrap-up', [node('handoff', 'Hand off to the next step', {
                hooks: [{
                    when: 'after', type: 'skill', summary: 'create-pr',
                    anchor: 'handoff', index: 0, note: '',
                }],
            })]),
        ], {
            stockHooks: [
                {
                    when: 'before', extension: 'git', command: 'speckit.git.branch',
                    description: 'Create the feature branch',
                    optional: false, conditional: false,
                },
                {
                    when: 'after', extension: 'git', command: 'speckit.git.commit',
                    description: 'Commit the work', optional: true, conditional: false,
                },
                {
                    when: 'after', extension: 'companion',
                    command: 'speckit.companion.after-specify',
                    description: 'Record the step', optional: false, conditional: true,
                },
            ],
        })])} {...CANVAS_ACTIONS} />
    ),
};

// ── The pipeline could not be read ──────────────────────
// The state this file's own header promises and had no story for. It is
// reachable without ever opening `companion.yml` — an older build, a hand edit,
// a version whose guard did not exist yet — and what it offers is the whole
// difference between a panel someone can recover and a dead end.

const EMPTY_PHASE_ERROR =
    "tasks: phase 'gather' has no nodes — remove the phase, or give it one";

const DROP_EMPTY: PipelineRepair = {
    id: 'drop-empty-phases:tasks',
    label: 'Remove the empty phase from tasks',
    detail: "Takes out 'gather'. Every other change you made is kept.",
};

const REPAIR_ACTIONS = { onRepair: () => undefined, onOpenConfig: () => undefined };

export const BrokenWithAWayOut: Story = {
    name: '22 · Broken, with a way out',
    render: () => (
        <BrokenPipeline
            error={EMPTY_PHASE_ERROR}
            repairs={[
                DROP_EMPTY,
                {
                    id: 'reset-phases:tasks',
                    label: 'Use the default phases for tasks',
                    detail: 'Drops the grouping you set for tasks. Its hooks stay.',
                },
                {
                    id: 'reset-all',
                    label: 'Reset every step to the default workflow',
                    detail: 'Drops every node order and phase grouping in this workflow. '
                        + 'Your hooks are kept.',
                    destructive: true,
                },
            ]}
            {...REPAIR_ACTIONS} />
    ),
};

export const BrokenBeyondDiagnosis: Story = {
    name: '23 · Broken with nothing to offer',
    render: () => (
        <BrokenPipeline
            error="companion.yml could not be read to the end — indented with tabs at line 4"
            repairs={[]}
            {...REPAIR_ACTIONS} />
    ),
};

export const ARepairRefused: Story = {
    name: '24 · A repair that was refused',
    render: () => (
        <BrokenPipeline
            error={EMPTY_PHASE_ERROR}
            repairs={[DROP_EMPTY]}
            notice="nothing to repair for drop-empty-phases:tasks"
            {...REPAIR_ACTIONS} />
    ),
};

export const RepairInFlight: Story = {
    name: '25 · A repair in flight',
    render: () => (
        <BrokenPipeline error={EMPTY_PHASE_ERROR} repairs={[DROP_EMPTY]} busy
            {...REPAIR_ACTIONS} />
    ),
};


// ── 8. The decision beside the pipeline ──
//
// The board drew where a verdict routes with no way to disagree.
//
// Each state is shot in both cuts, because the review is the point: a pane
// that reads as grey-on-grey in one theme reads that way in the panel.

/** This repository's own decision, as `specify` declares it. */
const ROUTING = {
    node: 'classify-size',
    verdicts: [
        { name: 'simple', folds: ['plan', 'tasks'], warns: '' },
        { name: 'normal', folds: [], warns: '' },
        {
            name: 'oversized', folds: [],
            warns: 'Oversized change — running the full pipeline, no phase skipped',
        },
    ],
};

const DECIDING = step('specify', [
    phase('classify', [
        node('classify-size', 'Classify the change size', { kind: 'control' }),
        node('persist-size', 'Record the verdict', { kind: 'control' }),
    ]),
], {
    decisions: [ROUTING],
    changes: { ...NO_CHANGES, decisions: ['classify-size.simple'] },
});

const DECISION_ACTIONS = {
    onCancel: () => undefined, onSave: () => undefined, onRestore: () => undefined,
    savesTo: '.specify/companion.yml',
};

function routingBoard() {
    const g = graph([DECIDING, PLAN], { configured: true, customised: true });
    return (
        <div class="builder builder--inspecting">
            <Header graph={g} buildState="current" busy={false} {...HEADER_ACTIONS} />
            <div class="builder-body">
                <Canvas graph={g} {...CANVAS_ACTIONS}
                    onOpenDecision={() => undefined} />
                <DecisionForm step={DECIDING} decision={ROUTING}
                    skippable={['plan', 'tasks', 'implement']}
                    changed={['classify-size.simple']} {...DECISION_ACTIONS} />
            </div>
        </div>
    );
}

export const DecisionRoutingEditable: Story = {
    name: '26 · Where a verdict routes, editable',
    render: routingBoard,
};

export const DecisionRoutingEditableLight: Story = {
    name: '26L · Where a verdict routes, editable (light)',
    globals: { vscodeTheme: 'vivid-light' },
    render: routingBoard,
};

// ── 9. A project without the Companion extension ────────

const STOCK_ACTIONS = {
    onSetHook: noop, onOpenFile: noop, onViewFile: noop, onOverride: noop, onRemoveOverride: noop, onRunCommand: noop, onOpenSetup: noop,
    onAddHook: noop, onUpdateHook: noop, onRemoveHook: noop, onInstallCompanion: noop, onUndo: noop,
};

/**
 * Every spelling in these fixtures is dashed, as Claude Code registers the
 * family, because that is what the panel's formatter would hand the board on
 * such a host. One host per fixture: two spellings in one view is the defect
 * these stories exist to show.
 */
const STOCK_STEPS: StockStepRow[] = [
    {
        id: 'specify', command: 'speckit-specify', kind: 'command', hookStep: 'specify',
        label: 'Write the spec', writes: ['spec.md'], hooks: [],
    },
    {
        id: 'review-spec', command: '', kind: 'gate',
        label: 'Review the generated spec before planning.', writes: [], hooks: [],
        gate: { answers: ['approve', 'reject'], onReject: 'Reject ends the run' },
    },
    {
        id: 'plan', command: 'speckit-plan', kind: 'command', hookStep: 'plan',
        label: 'Plan the work', writes: ['plan.md', 'research.md', 'data-model.md'], hooks: [],
    },
    {
        id: 'tasks', command: 'speckit-tasks', kind: 'command', hookStep: 'tasks',
        label: 'Break it into tasks', writes: ['tasks.md'], hooks: [],
    },
    {
        id: 'implement', command: 'speckit-implement', kind: 'command', hookStep: 'implement',
        label: 'Implement the tasks', writes: [], hooks: [],
    },
];

const EXTRA_STEPS: StockStepRow[] = [
    {
        id: 'clarify', command: 'speckit-clarify', kind: 'command', hookStep: 'clarify',
        label: 'Clarify the spec', writes: ['spec.md'], hooks: [],
    },
    {
        id: 'converge', command: 'speckit-converge', kind: 'command', hookStep: 'converge',
        label: 'Check the code against the spec', writes: [],
        hooks: [stockHook('converge', 'after', 0, 'Commit what converge changed', { enabled: false })],
    },
];

const BUG_STEPS: StockStepRow[] = (['assess', 'fix', 'test'] as const).map((id, at) => ({
    id, command: `speckit-bug-${id}`, kind: 'command', hookStep: `bug_${id}`,
    label: ['Assess the bug', 'Fix the bug', 'Test the fix'][at],
    writes: [['assessment.md', 'fix.md', 'test.md'][at]],
    hooks: id === 'fix' ? [stockHook('bug_fix', 'before', 0, 'Commit before the fix')] : [],
}));

/** The six templates a `specify init` leaves in a project. */
const STOCK_TEMPLATES: StockTemplate[] = [
    {
        file: 'constitution-template.md', path: '.specify/templates/constitution-template.md',
        label: 'Constitution',
        note: 'The principles written into memory/constitution.md by',
        command: 'speckit-constitution',
    },
    {
        file: 'spec-template.md', path: '.specify/templates/spec-template.md', label: 'Spec',
        note: 'The shape of spec.md, filled in by', command: 'speckit-specify',
    },
    {
        file: 'plan-template.md', path: '.specify/templates/plan-template.md', label: 'Plan',
        note: 'The shape of plan.md, filled in by', command: 'speckit-plan',
    },
    {
        file: 'tasks-template.md', path: '.specify/templates/tasks-template.md', label: 'Tasks',
        note: 'The shape of tasks.md, filled in by', command: 'speckit-tasks',
    },
    {
        file: 'checklist-template.md', path: '.specify/templates/checklist-template.md',
        label: 'Checklist',
        note: 'The shape of a checklist under checklists/, written by',
        command: 'speckit-checklist',
    },
    {
        file: 'agent-file-template.md', path: '.specify/templates/agent-file-template.md',
        label: 'Agent context',
        note: 'The context file a plan writes for your assistant', command: '',
    },
];

function stock(over: Partial<StockWorkflowView> = {}): StockWorkflowView {
    return {
        source: 'workflow',
        workflow: {
            id: 'speckit',
            name: 'Full SDD Cycle',
            description: 'Runs specify → plan → tasks → implement with review gates',
        },
        workflows: [{
            id: 'speckit', name: 'Full SDD Cycle',
            description: 'Runs specify → plan → tasks → implement with review gates',
            path: '.specify/workflows/speckit/workflow.yml', drawn: true,
        }],
        steps: STOCK_STEPS,
        extra: EXTRA_STEPS,
        templates: STOCK_TEMPLATES,
        constitution: { command: 'speckit-constitution', written: true, path: '.specify/memory/constitution.md' },
        registry: { path: '.specify/extensions.yml' },
        buildBlocked: 'Build writes Companion\'s command files, so nothing here is built.',
        ...over,
    };
}

function stockHook(
    step: string, when: 'before' | 'after', index: number,
    description: string, over: Partial<StockHookRow> = {},
): StockHookRow {
    return {
        when, step, index, extension: 'git', command: 'speckit.git.commit',
        description, enabled: true, optional: false, conditional: false, ...over,
    };
}

export const StockProject: Story = {
    name: '30 · A stock Spec Kit project (Claude Code spelling)',
    render: () => <StockBoard view={stock()} status={null} {...STOCK_ACTIONS} />,
};

const card = (over: Partial<StockStepRow> & Pick<StockStepRow, 'id' | 'kind' | 'label'>): StockStepRow => (
    { command: '', writes: [], hooks: [], ...over });

const KIND_STEPS: StockStepRow[] = [
    STOCK_STEPS[0], STOCK_STEPS[1],
    card({ id: 'summarize', kind: 'prompt', label: 'Ask your assistant', runs: 'Summarize the plan in five lines for the team channel.' }),
    card({ id: 'checks', kind: 'shell', label: 'Run in the shell', runs: 'npm test' }),
    card({ id: 'tests-passed', kind: 'branch', label: 'Pick one way', runs: 'steps.checks.output.exit_code == 0', arms: [
        { label: 'Then', steps: [{ ...STOCK_STEPS[4], hooks: [stockHook('implement', 'after', 0, 'Commit the change')] }] },
        { label: 'Otherwise', steps: [BUG_STEPS[1], { ...STOCK_STEPS[1], id: 'look', label: 'Look at the fix.' }] },
    ] }),
    card({ id: 'until-done', kind: 'loop', label: 'Repeat, up to 5 times', runs: 'while steps.converge.output.tasks > 0', arms: [{ label: 'Each time', steps: [EXTRA_STEPS[1]] }] }),
    card({ id: 'publish', kind: 'other', label: 'Another kind of step', runs: 'fan-out' }),
];

export const StockStepKinds: Story = {
    name: '30d · Every kind of step',
    render: () => <StockBoard view={stock({ steps: KIND_STEPS, extra: [] })} status={null} {...STOCK_ACTIONS} />,
};

export const StockOverlays: Story = {
    name: '30e · Overlays, on a workflow that is turned off',
    render: () => <StockBoard status={null} {...STOCK_ACTIONS} view={stock({
        workflow: { id: 'speckit', name: 'Full SDD Cycle', description: '', off: true }, extra: [],
        steps: [
            STOCK_STEPS[0], { ...STOCK_STEPS[1], overlay: { by: 'fast-lane', change: 'removed' } },
            { ...STOCK_STEPS[2], overlay: { by: 'house-rules', change: 'changed' } },
            { ...KIND_STEPS[3], overlay: { by: 'house-rules', change: 'added' } },
            { ...STOCK_STEPS[3], hookStep: undefined, overlay: { by: 'fast-lane', change: 'removed' } }, STOCK_STEPS[4],
        ],
    })} />,
};

export const StockOverlayRefused: Story = {
    name: '30f · An overlay Spec Kit refuses',
    render: () => <StockBoard status={null} {...STOCK_ACTIONS} view={stock({
        workflow: { id: 'speckit', name: 'Full SDD Cycle', description: '', problem: 'house-rules names a step that is not there: reveiw' },
    })} />,
};

export const StockBugWorkflow: Story = {
    name: '30b · The bug workflow, a lane for each step',
    render: () => <StockBoard view={stock({ steps: BUG_STEPS, extra: [] })} status={null} {...STOCK_ACTIONS} />,
};

export const CompanionExtraSteps: Story = {
    name: '30c · A Companion project, with the steps Spec Kit runs on its own',
    render: () => (
        <div class="builder"><Canvas graph={graph([step('specify', [phase('gather', [node('resolve-dir', 'Resolve the spec folder')])], {
            stockHooks: [{
                when: 'before', extension: 'git', command: 'speckit.git.commit', description: 'Commit first',
                optional: false, conditional: false, index: 0, enabled: false,
            }],
        })])} {...CANVAS_ACTIONS}>
            <ExtraLanes steps={EXTRA_STEPS} open={null} onOpen={noop} onSetHook={noop} />
        </Canvas></div>
    ),
};

export const StockWithHooks: Story = {
    name: '31 · Stock, with extension hooks (Claude Code spelling)',
    render: () => {
        const steps = STOCK_STEPS.map(step => {
            if (step.id === 'specify') {
                return {
                    ...step,
                    hooks: [
                        stockHook('specify', 'before', 0,
                            'Create feature branch before specification',
                            { command: 'speckit.git.feature' }),
                        stockHook('specify', 'after', 0,
                            'Auto-commit after specification', { optional: true }),
                    ],
                };
            }
            if (step.id === 'implement') {
                return {
                    ...step,
                    hooks: [
                        stockHook('implement', 'before', 0,
                            'Commit outstanding changes before implementation',
                            { optional: true }),
                        stockHook('implement', 'after', 0,
                            'Open a pull request when the branch is clean',
                            { enabled: false, conditional: true, extension: 'github' }),
                    ],
                };
            }
            return step;
        });
        return <StockBoard view={stock({ steps })} status={null} {...STOCK_ACTIONS} />;
    },
};

export const StockWithPreset: Story = {
    name: '32 · Stock, a preset and two workflows (Claude Code spelling)',
    render: () => (
        <StockBoard
            view={stock({
                source: 'commands',
                workflow: null,
                workflows: [
                    {
                        id: 'speckit', name: 'Full SDD Cycle',
                        description: 'specify → plan → tasks → implement with review gates',
                        path: '.specify/workflows/speckit/workflow.yml', drawn: false,
                    },
                    {
                        id: 'quick-fix', name: 'Quick fix',
                        description: 'spec and implement, no planning',
                        path: '.specify/workflows/quick-fix/workflow.yml', drawn: true,
                    },
                ],
                constitution: { command: 'speckit-constitution', written: false },
            })}
            status={{
                tone: 'done',
                text: 'specify after hook removed',
                detail: 'Saved to .specify/extensions.yml',
                undo: { token: 'remove-hook:specify:after:0' },
            }}
            {...STOCK_ACTIONS} />
    ),
};

/** Every kind of stock hook: an extension's, one switched off, one under a condition, and the person's own. */
const EVERY_KIND_STEPS: StockStepRow[] = STOCK_STEPS.map(step => {
    if (step.id === 'specify') {
        return {
            ...step,
            hooks: [
                stockHook('specify', 'before', 0, 'Make the branch', { command: 'speckit.git.feature' }),
                stockHook('specify', 'after', 0, 'Offer a commit', {
                    optional: true, prompt: 'Commit the new spec?',
                }),
            ],
        };
    }
    if (step.id === 'plan') {
        return {
            ...step,
            hooks: [
                stockHook('plan', 'before', 0, 'Read the architecture notes', {
                    extension: 'house', command: 'read-arch-notes', own: true,
                }),
                stockHook('plan', 'after', 0, 'Commit the plan'),
                stockHook('plan', 'after', 1, '', {
                    extension: 'house', command: 'house-note', own: true, optional: true,
                    prompt: 'Write the house note now?',
                }),
            ],
        };
    }
    if (step.id === 'tasks') {
        return {
            ...step,
            hooks: [
                stockHook('tasks', 'before', 0, 'Check the branch', { enabled: false }),
                stockHook('tasks', 'after', 0, 'Post to the team channel', {
                    extension: 'github', optional: true, conditional: true,
                    prompt: 'Post the task list to the team channel?',
                }),
            ],
        };
    }
    return step;
});

const LAYERED_TEMPLATES: StockTemplate[] = STOCK_TEMPLATES.map(template => {
    if (template.file === 'spec-template.md') {
        return {
            ...template, inForce: 'override',
            layers: [
                { kind: 'override', source: '', path: '.specify/templates/overrides/spec-template.md', strategy: 'replace' },
                { kind: 'preset', source: 'house-style', path: '.specify/presets/house-style/templates/spec-template.md', strategy: 'append' },
                { kind: 'core', source: '', path: template.path, strategy: 'replace' },
            ],
        };
    }
    if (template.file === 'plan-template.md') {
        return {
            ...template, inForce: 'preset',
            layers: [
                { kind: 'preset', source: 'house-style', path: '.specify/presets/house-style/templates/plan-template.md', strategy: 'append' },
                { kind: 'core', source: '', path: template.path, strategy: 'replace' },
            ],
        };
    }
    return {
        ...template, inForce: 'core',
        layers: [{ kind: 'core', source: '', path: template.path, strategy: 'replace' }],
    };
});

const TWO_WORKFLOWS: StockWorkflowView['workflows'] = [
    {
        id: 'speckit', name: 'Full SDD Cycle',
        description: 'specify → plan → tasks → implement with review gates',
        path: '.specify/workflows/speckit/workflow.yml', drawn: true,
    },
    {
        id: 'hotfix', name: 'Hotfix', description: 'Specify, test, then plan only when the change is large',
        path: '.specify/workflows/hotfix/workflow.yml', drawn: false,
    },
];

export const StockEveryHook: Story = {
    name: '34 · Stock, hooks of every kind',
    render: () => (
        <StockBoard view={stock({ steps: EVERY_KIND_STEPS, workflows: TWO_WORKFLOWS })}
            status={null} {...STOCK_ACTIONS} />
    ),
};

export const StockHookOpen: Story = {
    name: '35 · Stock, a hook opened',
    render: () => (
        <StockBoard view={stock({ steps: EVERY_KIND_STEPS })} status={null} {...STOCK_ACTIONS}
            initialOpen={{ kind: 'hook', key: 'tasks/after/0' }} />
    ),
};

export const StockAddHook: Story = {
    name: '36 · Stock, add a hook of your own',
    render: () => (
        <StockBoard view={stock({ steps: EVERY_KIND_STEPS })} status={null} {...STOCK_ACTIONS}
            initialOpen={{ kind: 'add', step: 'plan', when: 'after' }} />
    ),
};

export const StockEditOwnHook: Story = {
    name: '37 · Stock, edit your own hook',
    render: () => (
        <StockBoard view={stock({ steps: EVERY_KIND_STEPS })} status={null} {...STOCK_ACTIONS}
            initialOpen={{ kind: 'edit', key: 'plan/after/1' }} />
    ),
};

export const StockDocumentsOpen: Story = {
    name: '38 · Stock, a template with your override',
    render: () => (
        <StockBoard view={stock({ steps: EVERY_KIND_STEPS, templates: LAYERED_TEMPLATES })}
            status={null} {...STOCK_ACTIONS}
            initialOpen={{ kind: 'documents', file: 'spec-template.md' }} />
    ),
};

export const StockDocumentsNoOverride: Story = {
    name: '38b · Stock, a template with no override yet',
    render: () => (
        <StockBoard view={stock({ steps: EVERY_KIND_STEPS, templates: LAYERED_TEMPLATES })}
            status={null} {...STOCK_ACTIONS}
            initialOpen={{ kind: 'documents', file: 'plan-template.md' }} />
    ),
};

export const StockNarrow: Story = {
    name: '40 · Stock, a narrow panel',
    render: () => (
        <div style={{ width: '380px', border: '1px dashed var(--border)' }}>
            <StockBoard view={stock({ steps: EVERY_KIND_STEPS, templates: LAYERED_TEMPLATES })}
                status={null} narrow {...STOCK_ACTIONS} />
        </div>
    ),
};

export const StockNarrowHookSheet: Story = {
    name: '41 · Stock, a hook as a sheet when narrow',
    render: () => (
        <div style={{ width: '380px', border: '1px dashed var(--border)' }}>
            <StockBoard view={stock({ steps: EVERY_KIND_STEPS })} status={null} narrow
                {...STOCK_ACTIONS} initialOpen={{ kind: 'hook', key: 'specify/after/0' }} />
        </div>
    ),
};
