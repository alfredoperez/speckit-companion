/**
 * The screenshots the pipeline-builder guide is written around.
 *
 * One story per gesture the guide teaches, framed so the shot shows the thing
 * being taught and little else. `capture-docs-images.mjs` renders these into
 * `docs/screenshots/generated/`; the guide embeds them by name.
 *
 * Kept apart from the Situations and Components sets on purpose. Those exist to
 * review states; these exist to be photographed, so their content is chosen for
 * what reads in a picture rather than for edge-case coverage — and changing one
 * changes a published image, which is a different kind of edit.
 *
 * An output filename never changes. The README resolves images against `main`,
 * so a rename retroactively 404s the published Marketplace listing; a story
 * renamed from "block" to "node" therefore keeps writing the file it always
 * wrote. The mapping lives in `scripts/capture-docs-images.mjs`.
 */
import type { Meta, StoryObj } from '@storybook/preact';
import { Canvas } from '../Canvas';
import { BuildBar } from '../BuildBar';
import { Header } from '../Header';
import { Inspector } from '../Inspector';
import { Menu } from '../Menu';
import { StatusLine } from '../StatusLine';
import { BrokenPipeline } from '../BrokenPipeline';
import { HookModal } from '../HookModal';
import { DocumentModal } from '../DocumentModal';
import { NewWorkflowModal } from '../NewWorkflowModal';
import { moveTargets } from '../moves';
import {
    CHOICES, IMPLEMENT, NO_CHANGES, PLAN, SPECIFY, TASKS,
    graph, hook, node, phase, step,
} from './fixtures';

const noop = () => undefined;

const CANVAS = {
    onOpenNode: noop, onReorder: noop,
    onAddHook: noop, onEditHook: noop, onSetPhases: noop, onAddNode: noop,
    onOpenFrame: noop, onNewStep: noop, onAddTo: noop,
};
const HEAD = {
    onPreview: noop, onBuild: noop, onOpenConfig: noop,
    onSelectWorkflow: noop, onNewWorkflow: noop,
};
const BAR = {
    onBuild: noop, onPreview: noop, onUndo: noop, onDismissStatus: noop,
    onEditHook: noop, onRemoveHook: noop, onShowStep: noop,
};
const INSPECT = {
    onClose: noop, onOpenFile: noop, onReplace: noop, onRestore: noop,
    onAttach: noop, onSave: noop, onUseVariant: noop, onRemove: noop, onMove: noop,
};

/** The panel's own shell, so a shot has the ground the real thing has. */
function Panel({ children }: { children: preact.ComponentChildren }) {
    return <div class="builder">{children}</div>;
}

/** A pane on its own, at the width it really gets. */
function Pane({ children }: { children: preact.ComponentChildren }) {
    return (
        <div class="builder" style="width: 420px">
            <div class="builder-body">{children}</div>
        </div>
    );
}

/** A panel just wide enough to show a whole dialog. */
function DialogFrame({ height, children }: { height: number; children: preact.ComponentChildren }) {
    return <div class="builder" style={`width: 680px; height: ${height}px; transform: translateZ(0)`}>{children}</div>;
}

/** Click a control the story wants photographed open. */
const meta: Meta = { title: 'VS Code Extension/Pipeline Builder/Guide' };
export default meta;
type Story = StoryObj;

const WHOLE = graph([SPECIFY, PLAN, TASKS, IMPLEMENT], {
    configured: true,
    workflows: { available: ['shipped'], active: '' },
});

// ── The board ───────────────────────────────────────────

/**
 * The hero: two lanes at a size type can be read at.
 *
 * The full board is 1560px, which lands in a documentation column as a
 * thumbnail — every mark the guide's legend names is there and none of them is
 * legible. So the guide opens on specify and plan, wide enough to read, and
 * carries the whole board underneath for the shape of the thing.
 *
 * Everything the legend points at is in this crop on purpose: a changed step
 * and an unchanged one, the file count, the template chip, the four kind marks,
 * a gate, a node this project rewrote, and one attached hook.
 */
const HERO_SPECIFY = step('specify', [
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
            replaced: true, shipped: true,
            hooks: [hook({
                when: 'before', type: 'skill', anchor: 'draft-spec', summary: 'code-review',
            })],
        }),
        node('quality-checklist', 'Write the quality checklist', {
            kind: 'gate', writes: ['checklists/requirements.md'], reads: ['draft-spec'],
        }),
    ]),
], {
    artifacts: ['spec.md', 'checklists/requirements.md'],
    template: {
        file: 'spec-template.md', sections: [],
        sectionsAvailable: ['User Scenarios & Testing', 'Requirements'], chosenBy: {},
    },
    changes: { ...NO_CHANGES, hooks: 1, replaced: ['draft-spec'] },
});

const HERO_PLAN = step('plan', [
    phase('gather', [
        node('size-budget', 'Apply the size budget'),
        node('gather-context', 'Gather context', { kind: 'investigate' }),
    ]),
    phase('author', [
        node('plan-doc', 'Write the plan', {
            kind: 'author', writes: ['plan.md'], reads: ['gather-context'],
        }),
    ]),
], {
    artifacts: ['plan.md', 'research.md', 'data-model.md', 'contracts/'],
    template: {
        file: 'plan-template.md', sections: [],
        sectionsAvailable: ['Technical Context'], chosenBy: {},
    },
});

export const TwoLanes: Story = {
    parameters: { capture: { width: 800, height: 500 } },
    name: 'Two lanes, close up',
    render: () => (
        <Panel>
            <Canvas graph={graph([HERO_SPECIFY, HERO_PLAN], { configured: true })}
                {...CANVAS} />
        </Panel>
    ),
};

export const TheBoard: Story = {
    // Wide enough for four lanes AND the tail of the row. At 1280 the board
    // scrolls and the shot cuts "Outside the run" in half.
    parameters: { capture: { width: 1560, height: 980 } },
    name: 'The board',
    render: () => (
        <Panel>
            <Header graph={WHOLE} buildState="current" busy={false} {...HEAD} />
            <Canvas graph={WHOLE} {...CANVAS} />
        </Panel>
    ),
};

export const AStepHeader: Story = {
    parameters: { capture: { width: 560, height: 340 } },
    name: 'A step, read close up',
    render: () => (
        <Panel>
            <Canvas graph={graph([step('specify', [
                phase('gather', [
                    node('resolve-dir', 'Resolve the spec folder'),
                    node('load-context', 'Load context', { kind: 'investigate' }),
                ]),
                phase('author', [
                    node('draft-spec', 'Draft the spec', {
                        kind: 'author', writes: ['spec.md'],
                    }),
                ]),
            ], {
                artifacts: ['spec.md', 'checklists/requirements.md'],
                template: {
                    file: 'spec-template.md', sections: [],
                    sectionsAvailable: ['User Scenarios & Testing', 'Requirements'],
                    chosenBy: {},
                },
            })])} {...CANVAS} />
        </Panel>
    ),
};

/**
 * A phase's label, open. The rows it cannot run are shown inert with the
 * reason, which is what teaches the capability. The rows and notes here are
 * the ones `Canvas.tsx` builds for a middle phase holding a single node.
 */
export const ThePhaseMenu: Story = {
    parameters: { capture: { width: 440, height: 320 } },
    name: 'What a phase can do',
    render: () => (
        <div class="builder" style="width: 420px; padding: 16px">
            <Menu
                class="pb-phase-name"
                trigger={<span class="pb-trigger-text">author</span>}
                heading="Phase author · 1 node"
                defaultOpen
                title="Rename, split or merge author"
                options={[
                    { id: 'rename', label: 'Rename…', note: 'Its hooks follow the new name.' },
                    { id: 'split', label: 'Split', disabled: true,
                      note: 'One node here, so there is nothing to split off.' },
                    { id: 'merge-above', label: 'Merge into gather, above' },
                    { id: 'merge-below', label: 'Merge into wrap-up, below' },
                ]}
                onPick={noop} />
        </div>
    ),
};

/** Docked beside the editor, the lanes stack one under the next at the panel's width. */
export const ASidePanel: Story = {
    parameters: { capture: { width: 380, height: 820 } },
    name: 'The board in a side panel',
    render: () => (
        <div class="builder" style="width: 380px">
            <Canvas graph={graph([HERO_SPECIFY, HERO_PLAN], { configured: true })}
                {...CANVAS} />
        </div>
    ),
};

const CHANGED = graph([
                    step('specify', [phase('author', [node('draft-spec', 'Draft the spec', {
                        // Real hooks, because the tally counts what the board
                        // draws rather than what `changes` claims. A fixture that
                        // only claimed them captured "no hooks".
                        hooks: [
                            hook({ when: 'before', type: 'skill', summary: 'house-check' }),
                            hook({ when: 'after', type: 'prompt', summary: 'Check the changelog.' }),
                        ],
                    })])], {
                        changes: {
                            ...NO_CHANGES, hooks: 2, replaced: ['draft-spec'],
                        },
                        template: {
                            file: 'spec-template.md', sections: ['User Scenarios & Testing'],
                            sectionsAvailable: ['User Scenarios & Testing'],
                            chosenBy: { 'User Scenarios & Testing': 'outcomes' },
                        },
                    }),
                    step('tasks', [phase('author', [node('tasks-doc', 'Write the task list')])], {
                        changes: { ...NO_CHANGES, added: ['review-gaps'], reordered: true },
                    }),
                ], { configured: true });

/**
 * The build bar's review, open.
 *
 * Each step that differs from the Default workflow is a row with the way to
 * it. There is no prop for the open state, so the story clicks Review.
 */
export const WhatChanged: Story = {
    parameters: { capture: { width: 1000, height: 360 } },
    name: 'What this project changed',
    render: () => (
        <div class="builder builder--bar" style="height: 360px;">
            <Header graph={CHANGED} buildState="stale" barUp busy={false} {...HEAD} />
            <BuildBar graph={CHANGED} buildState="stale" busy={false}
                report={null} status={null} {...BAR} />
        </div>
    ),
    play: ({ canvasElement }: { canvasElement: HTMLElement }) => {
        Array.from(canvasElement.querySelectorAll<HTMLButtonElement>('.builder-bar button'))
            .find(el => el.textContent === 'Review')?.click();
    },
};

// ── Reading and changing a node ─────────────────────────

export const ReadingANode: Story = {
    parameters: { capture: { width: 440, height: 570 } },
    name: 'Reading a node',
    render: () => (
        <Pane>
            <Inspector
                node={node('draft-spec', 'Draft the spec', {
                    kind: 'author', writes: ['spec.md'], reads: ['resolve-dir'],
                    variants: [
                        { id: 'draft-spec-delta', name: 'Draft the spec as a delta',
                          summary: 'Create spec.md describing only what changes' },
                    ],
                })}
                step="specify"
                body={'Create `<feature_directory>/spec.md` from the description.\n\n'
                    + 'Write for a business stakeholder — **what** and **why**, not **how**.'}
                editable="Create the spec." parts={['timing', 'self-advance']}
                {...INSPECT} />
        </Pane>
    ),
};

/**
 * A node this project rewrote.
 *
 * Saving an edit is what writes the copy, so `yours` is the state an edit
 * leaves behind rather than something to switch on first. The Source row is the
 * whole point of the shot, which is why the More menu stays shut: it is
 * anchored to the foot of the pane and opens upward over exactly that row.
 */
export const ANodeYouRewrote: Story = {
    parameters: { capture: { width: 440, height: 590 } },
    name: 'A node you rewrote',
    render: () => (
        <Pane>
            <Inspector
                node={node('draft-spec', 'Draft the spec', {
                    kind: 'author', writes: ['spec.md'], reads: ['resolve-dir'],
                    replaced: true, shipped: true,
                    source: '.specify/companion/nodes/specify/draft-spec.md',
                })}
                step="specify"
                body={'Create `<feature_directory>/spec.md` from the description.\n\n'
                    + '- Name every capability the change touches\n'
                    + '- Mark an assumption with `[NEEDS CLARIFICATION]`'}
                editable="Create the spec." parts={['timing']}
                {...INSPECT} />
        </Pane>
    ),
};

/**
 * What the revert did, and the one chance to take it back.
 *
 * The words are the ones `builderPanel.ts` really sends when a node is handed
 * back, so the picture cannot promise an undo in a sentence the panel does not
 * say.
 */
export const TheWayBack: Story = {
    parameters: { capture: { width: 720, height: 48 } },
    name: 'Taking a change back',
    render: () => (
        <Panel>
            <StatusLine
                status={{
                    tone: 'done',
                    text: 'draft-spec runs the default node again',
                    detail: 'Your copy went to the trash',
                    undo: { token: 'restore:specify:draft-spec' },
                }}
                onUndo={noop} onDismiss={noop} />
        </Panel>
    ),
};

/** The Order row's third way to move a node, open on the phases it can join. */
export const MovingANodeToAnotherPhase: Story = {
    // Fullscreen puts the panel at the viewport's corner, as in VS Code, since the list is placed in the viewport.
    parameters: { layout: 'fullscreen', capture: { width: 420, height: 490 } },
    name: 'Moving a node to another phase',
    render: () => {
        const branch = SPECIFY.phases[3].nodes[0];
        return (
            <Pane>
                <Inspector node={branch} step="specify"
                    body="Take the short or the full path for this change."
                    editable="Take the short or the full path for this change." parts={[]}
                    moveTargets={moveTargets(SPECIFY, branch.id)}
                    onMoveToPhase={noop} moveMenuOpen {...INSPECT} />
            </Pane>
        );
    },
};

export const ReplacingANode: Story = {
    parameters: { capture: { width: 440, height: 260 } },
    name: 'Replacing a node',
    render: () => (
        <div class="builder" style="width: 420px; padding: 16px">
            <Menu
                class="pb-inspector-action"
                trigger="Replace"
                title="Run a different node in this one's place"
                defaultOpen
                options={[
                    { id: 'draft-spec-delta', label: 'Draft the spec as a delta',
                      note: 'Create spec.md describing only what changes' },
                    { id: 'draft-spec-bugfix', label: 'Draft the spec as a fix contract',
                      note: 'Three statements of behaviour rather than a set of user stories' },
                ]}
                onPick={noop} />
        </div>
    ),
};

export const AddingANode: Story = {
    parameters: { capture: { width: 680, height: 460 } },
    name: 'Adding a node',
    render: () => (
        <DialogFrame height={460}>
            <HookModal step={step('tasks', [phase('check', [node('write-tasks', 'Write the task list')])], {
                dropped: ['review-gaps', 'branch'], addOns: ['review-gaps'],
                offers: {
                    'review-gaps': { name: 'Review the task list for gaps',
                        summary: 'Attacks the task list for gaps before it runs' },
                    branch: { name: 'Take the short or the full path',
                        summary: 'Sends the change down the path its size calls for' },
                },
            })} anchor="check" choices={CHOICES} mode="node" modes={['hook', 'node', 'step']}
            onCancel={noop} onAttach={noop} onAddNode={noop} />
        </DialogFrame>
    ),
};

// ── The document a step writes ──────────────────────────

export const ChangingTheDocument: Story = {
    parameters: { capture: { width: 1100, height: 640 } },
    name: 'Changing what a step writes',
    render: () => (
        <div class="builder" style="width: 1100px; height: 640px">
            <DocumentModal
                step={step('specify', [], {
                    template: {
                        file: 'spec-template.md',
                        sections: ['User Scenarios & Testing'],
                        sectionsAvailable: [
                            'User Scenarios & Testing', 'Requirements', 'Success Criteria',
                        ],
                        chosenBy: { 'User Scenarios & Testing': 'ears-requirements' },
                    },
                })}
                nodeName="Draft the spec" fragments={CHOICES.fragments} savesTo="This project"
                openSection="User Scenarios & Testing" onCancel={noop} onSave={noop} />
        </div>
    ),
};

// ── Attaching work ──────────────────────────────────────

/**
 * Your hooks and an installed extension's, in the same place and the same shape.
 *
 * The extension rows are the ones the `git` and `companion` spec-kit extensions
 * really register on implement, so the picture is not showing specify's hooks on
 * an implement lane the way it used to.
 */
export const WorkAttachedToANode: Story = {
    parameters: { capture: { width: 620, height: 400 } },
    name: 'Work attached to a node',
    render: () => (
        <Panel>
            <Canvas graph={graph([step('implement', [
                phase('wrap-up', [
                    node('complete', 'Mark the spec complete', {
                        hooks: [
                            hook({ when: 'before', type: 'command', anchor: 'complete',
                                summary: 'npm test' }),
                            hook({ when: 'after', type: 'skill', anchor: 'complete',
                                index: 1, summary: 'create-pr' }),
                        ],
                    }),
                    node('handoff', 'Hand off at the end'),
                ]),
            ], {
                stockHooks: [
                    { when: 'before', extension: 'git', command: 'speckit.git.commit',
                      description: 'Auto-commit before implementation',
                      optional: true, conditional: false },
                    { when: 'after', extension: 'companion',
                      command: 'speckit.companion.after-implement',
                      description: 'Per-task journaling on implement',
                      optional: false, conditional: false },
                ],
                changes: { ...NO_CHANGES, hooks: 2 },
            })])} {...CANVAS} />
        </Panel>
    ),
};

export const AttachingWork: Story = {
    parameters: { capture: { width: 680, height: 580 } },
    name: 'Attaching work',
    render: () => (
        <DialogFrame height={580}>
            <HookModal step={SPECIFY} anchor="author" choices={CHOICES}
                onCancel={noop} onAttach={noop} />
        </DialogFrame>
    ),
};

/** Three hooks after one node, two of them yours, which is where a reorder is worth showing. */
const HOOKED = step('implement', [
    phase('wrap-up', [
        node('complete', 'Mark the spec complete', {
            hooks: [
                hook({ when: 'after', type: 'command', anchor: 'complete', summary: 'npm test' }),
                hook({ when: 'after', type: 'skill', anchor: 'complete', index: 1,
                    summary: 'create-pr' }),
            ],
        }),
        node('handoff', 'Hand off at the end'),
    ]),
], {
    stockHooks: [
        { when: 'before', extension: 'git', command: 'speckit.git.commit',
          description: 'Auto-commit before implementation', optional: true, conditional: false },
    ],
    changes: { ...NO_CHANGES, hooks: 2 },
});

/** Draw a drag the way the board does mid-gesture: the carried row faded, a rule where it lands. */
function midDrag(el: HTMLElement | null) {
    const rows = el?.querySelectorAll<HTMLElement>('button.pb-hook');
    rows?.[1]?.classList.add('pb-hook--dragging');
    rows?.[0]?.classList.add('pb-drop-over', 'pb-drop-over--upper');
}

export const MovingAHook: Story = {
    parameters: { capture: { width: 620, height: 470 } },
    name: 'Moving a hook',
    render: () => (
        <Panel>
            <div ref={midDrag}>
                <Canvas graph={graph([HOOKED])} {...CANVAS}
                    onMoveHook={noop} onRefuse={noop} />
            </div>
        </Panel>
    ),
};

export const MovingAHookFromTheKeyboard: Story = {
    parameters: { capture: { width: 440, height: 560 } },
    name: 'Moving a hook from the keyboard',
    render: () => (
        <Pane>
            <HookModal step={HOOKED} anchor="complete" choices={CHOICES}
                editing={HOOKED.phases[0].nodes[0].hooks[1]} count={2}
                onCancel={noop} onAttach={noop} onRemove={noop} onMove={noop} />
        </Pane>
    ),
};

// ── Whole configurations ────────────────────────────────

export const StartingFromAPreset: Story = {
    parameters: { capture: { width: 880, height: 800 } },
    name: 'Starting from a preset',
    render: () => (
        <div class="builder" style="width: 880px; height: 800px; transform: translateZ(0)">
            <NewWorkflowModal taken={['shipped', '']} hasProject active=""
                presets={CHOICES.presets} onCancel={noop} onCreate={noop} />
        </div>
    ),
};

export const AddingAStep: Story = {
    parameters: { capture: { width: 680, height: 540 } },
    name: 'Adding a step of your own',
    render: () => (
        <DialogFrame height={540}>
            <HookModal step={IMPLEMENT} anchor={IMPLEMENT.phases[0]?.name ?? 'implement'}
                choices={CHOICES} mode="step" modes={['step']} title="Add a step"
                stepForm={{
                    sequence: ['specify', 'plan', 'tasks', 'implement'],
                    taken: ['specify', 'plan', 'tasks', 'implement', 'auto'],
                    autoRuns: ['specify', 'plan', 'tasks', 'implement'],
                }}
                onCancel={noop} onAttach={noop} onNewStep={noop} />
        </DialogFrame>
    ),
};

export const AStepOfYourOwn: Story = {
    parameters: { capture: { width: 760, height: 580 } },
    name: 'A step of your own, in the run',
    render: () => {
        const own = step('review', [
            phase('review', [node('review-work', 'Review the change', {
                kind: 'gate', writes: ['review.md'],
            })]),
        ], { own: true, after: 'implement', artifacts: ['review.md'] });
        return (
            <Panel>
                <Canvas graph={graph([IMPLEMENT, own])} {...CANVAS} />
            </Panel>
        );
    },
};

// ── Building ────────────────────────────────────────────

export const TheBuildIsBehind: Story = {
    parameters: { capture: { width: 1000, height: 200 } },
    name: 'The build is behind',
    render: () => {
        const g = graph([SPECIFY], { configured: true, customised: true });
        return (
            <div class="builder builder--bar" style="height: 200px;">
                <Header graph={g} buildState="stale" barUp busy={false} {...HEAD} />
                <BuildBar graph={g} buildState="stale" busy={false}
                    report={null} status={null} {...BAR} />
            </div>
        );
    },
};

/** A build answers in the panel it was asked from, not in the editor. */
export const WhatTheBuildDid: Story = {
    parameters: { capture: { width: 1000, height: 200 } },
    name: 'What the build did',
    render: () => {
        const g = graph([SPECIFY], { configured: true, customised: true });
        return (
            <div class="builder builder--bar" style="height: 200px;">
                <Header graph={g} buildState="current" busy={false} {...HEAD} />
                <BuildBar graph={g} buildState="current" busy={false} status={null}
                    report={{
                        ok: true, at: '14:02', commands: 5, changed: [], dryRun: false,
                        output: 'wrote 5 commands',
                    }}
                    {...BAR} />
            </div>
        );
    },
};

// ── When it cannot be read ──────────────────────────────

/**
 * The state a reader most needs a picture of, and the one that had none.
 *
 * The ways out are actions here, each carrying what it costs — the broadest
 * one reading as destructive, because a recovery that quietly discards an
 * afternoon's work is worse than the breakage.
 */
export const WhenItCannotBeRead: Story = {
    parameters: { capture: { width: 620, height: 470 } },
    name: 'When the panel cannot read your pipeline',
    // The error and the three repairs are the strings the extension really
    // sends (`companion_config.py`, `config_repair.py`), so the picture cannot
    // promise a way out in words the panel does not use.
    render: () => (
        <div class="builder" style="width: 600px">
            <BrokenPipeline
                error={"specify: phase 'author' has no nodes — remove the phase, "
                    + 'or give it one'}
                repairs={[
                    { id: 'drop-empty-phases:specify',
                      label: 'Remove the empty phase from specify',
                      detail: "Takes out 'author'. Every other change you made is kept." },
                    { id: 'reset-phases:specify',
                      label: 'Use the default phases for specify',
                      detail: 'Drops the grouping you set for specify. Its hooks stay.' },
                    { id: 'reset-all', label: 'Reset every step to the default workflow',
                      destructive: true,
                      detail: 'Drops every node order and phase grouping in this workflow. '
                          + 'Your hooks are kept.' },
                ]}
                onRepair={noop} onOpenConfig={noop} />
        </div>
    ),
};
