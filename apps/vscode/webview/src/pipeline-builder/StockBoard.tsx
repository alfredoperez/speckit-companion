/**
 * The board on a project that runs stock Spec Kit.
 *
 * The same lanes and cards a Companion project sees, read from the project's
 * own files: its workflow, its extension registry, its templates. What can be
 * changed here is what Spec Kit itself owns, and every change is written at once.
 */

import { useState } from 'preact/hooks';
import { PipelineStatus, SpecPreset, StockStepRow, StockWorkflowView } from '../../../src/protocol/pipeline';
import { StatusIcon } from './Header';
import { ProjectMenu, ProjectMenuProps } from './ProjectMenu';
import { GateIcon } from './HookIcon';
import { StockDocuments, inForceWord } from './StockDocuments';
import { ExtraLanes, HookActions, HookOpen, StockHookDialogs, StockLane } from './StockLanes';
import { StockSetup } from './StockSetup';
import { FileIcon, laneName } from './stockParts';

/** What is open over the board, so a story can draw it open. */
export type StockOpen =
    | HookOpen
    | { kind: 'documents'; file?: string }
    | { kind: 'setup' };

interface Props extends HookActions {
    view: StockWorkflowView;
    status: PipelineStatus | null;
    /** The open projects, when there are several. */
    projectMenu?: ProjectMenuProps;
    /** Open one of the files the board drew, by the path it was given. */
    onOpenFile: (path: string) => void;
    /** Open one of those files read-only. */
    onViewFile: (path: string) => void;
    /** Copy a template's file in use into the project's overrides. */
    onOverride: (path: string) => void;
    /** Delete a template override, after the host asks. */
    onRemoveOverride: (path: string) => void;
    /** Draw another installed workflow. */
    onSelectWorkflow: (id: string) => void;
    /** Run the stock command that owns the constitution. */
    onRunCommand: (command: 'constitution') => void;
    /** Run the product's own install of the Companion extension. */
    onInstallCompanion: () => void;
    presets?: SpecPreset[];
    onPresetSearch?: (query: string) => void;
    onPresetAdd?: (id: string) => void;
    onPresetUpdate?: (id: string) => void;
    onPresetRemove?: (id: string) => void;
    /** Draw with something already open, for a story or a capture. */
    initialOpen?: StockOpen | null;
}

const noop = () => undefined;

/** The steps Companion runs its own version of. */
const COMPANION_STEPS = ['specify', 'plan', 'tasks', 'implement'];

interface Lane { step: StockStepRow; number: number; gates: StockStepRow[] }

/** Command steps become lanes; a gate rides the join before the next lane, or after the last. */
export function lanesOf(steps: StockStepRow[]): { lanes: Lane[]; tail: StockStepRow[] } {
    const lanes: Lane[] = [];
    let pending: StockStepRow[] = [];
    for (const step of steps) {
        if (step.kind === 'gate') { pending.push(step); continue; }
        lanes.push({ step, number: lanes.length + 1, gates: pending });
        pending = [];
    }
    return { lanes, tail: pending };
}

function Arrow() {
    return (
        <>
            <svg class="pb-sj-arrow pb-sj-arrow--across" width="40" height="14" viewBox="0 0 40 14"
                aria-hidden="true" focusable="false">
                <path d="M2 7h34M30 2l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.5"
                    stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <svg class="pb-sj-arrow pb-sj-arrow--down" width="12" height="20" viewBox="0 0 12 20"
                aria-hidden="true" focusable="false">
                <path d="M6 2V17M2 12L6 17L10 12" fill="none" stroke="currentColor" stroke-width="1.5"
                    stroke-linecap="round" stroke-linejoin="round" />
            </svg>
        </>
    );
}

/** A review gate by what it reviews: the document the lane before it writes, else that lane. */
export function gateName(previous: StockStepRow | undefined): string {
    const file = previous?.writes[0]?.split('/').pop()?.replace(/\.[^.]+$/, '');
    const what = file || previous?.hookStep || previous?.id;
    return what ? `Review the ${what}` : 'Review';
}

/** The join between two lanes: the review gates that wait there, then the arrow. */
function Join({ gates, arrow, next, previous }: {
    gates: StockStepRow[];
    arrow: boolean;
    next?: string;
    previous?: StockStepRow;
}) {
    return (
        <div class="pb-sj" role="group" aria-label={next ? `Then ${next}` : 'At the end'}>
            {gates.map(gate => (
                <div key={gate.id} class="pb-sj-gate" data-step={gate.id} title={gate.label}>
                    <GateIcon />
                    <span class="pb-sj-gate-name">{gateName(previous)}</span>
                    <span class="pb-sj-gate-wait">waits for you</span>
                </div>
            ))}
            {arrow && <Arrow />}
        </div>
    );
}

export function StockBoard(props: Props) {
    const { view, status, narrow, onSetHook, onOpenFile, onSelectWorkflow, onRunCommand } = props;
    const [open, setOpen] = useState<StockOpen | null>(props.initialOpen ?? null);
    const { lanes, tail } = lanesOf(view.steps);
    const extra = view.extra ?? [];
    const hookOpen = open && ('key' in open || open.kind === 'add') ? open : null;

    const drawing = view.workflow?.name ?? 'The installed commands';

    // The strip names the templates a command fills; the rest are in the documents modal.
    const used = view.templates.filter(template => template.command
        && template.command !== view.constitution?.command);
    const presetActions = {
        onSearch: props.onPresetSearch ?? noop,
        onAdd: props.onPresetAdd ?? noop,
        onUpdate: props.onPresetUpdate ?? noop,
        onRemove: props.onPresetRemove ?? noop,
    };

    return (
        <div class="builder builder--stock">
            <header class="builder-header">
                <div class="builder-identity">
                    <span class="builder-title">Workflow</span>
                    {props.projectMenu && <ProjectMenu {...props.projectMenu} />}
                    <span class="pb-sb-applies" title={`Drawing ${drawing}`}>Changes apply at once</span>
                </div>
                <div class="builder-facts">
                    <button type="button" class="builder-action builder-action--quiet"
                        aria-haspopup="dialog" onClick={() => setOpen({ kind: 'setup' })}>
                        Workflows and presets
                    </button>
                </div>
                {status && (
                    <div class={`builder-notice builder-notice--${status.tone}`} role="status">
                        <StatusIcon tone={status.tone} />
                        <span>{status.text}{status.detail ? ` · ${status.detail}` : ''}</span>
                    </div>
                )}
            </header>

            <main class="pb-canvas pb-sb">
                <div class="pb-sb-banner" role="note">
                    <p class="pb-sb-banner-text">
                        This project runs stock Spec Kit. Hooks and templates work here. Add SpecKit
                        Companion to shape nodes and phases.
                        {view.source === 'commands'
                            && ' It has no workflow file, so the lanes are its installed commands.'}
                    </p>
                    <button type="button" class="builder-action pb-sb-banner-add"
                        onClick={props.onInstallCompanion}>
                        Add Companion
                    </button>
                </div>

                {lanes.length === 0 ? (
                    <p class="pb-sb-empty">
                        No Spec Kit steps found in this project yet. Install a workflow, or the Spec Kit
                        command family for your assistant.
                    </p>
                ) : (
                    <div class="pb-sb-run">
                        {lanes.flatMap((lane, at) => [
                            (at > 0 || lane.gates.length > 0) && (
                                <Join key={`join-${lane.step.id}`} gates={lane.gates} arrow={at > 0}
                                    next={laneName(lane.step)}
                                    previous={lanes[at - 1]?.step} />
                            ),
                            <StockLane key={lane.step.id} step={lane.step} number={lane.number}
                                companion={COMPANION_STEPS.includes(lane.step.hookStep ?? '')} open={hookOpen} onOpen={setOpen} onSetHook={onSetHook} />,
                        ])}
                        {tail.length > 0 && (
                            <Join key="join-tail" gates={tail} arrow={false}
                                previous={lanes[lanes.length - 1]?.step} />
                        )}
                    </div>
                )}

                <ExtraLanes steps={extra} open={hookOpen} onOpen={setOpen} onSetHook={onSetHook} />

                {(used.length > 0 || view.constitution) && (
                    <section class="pb-sb-docs" aria-labelledby="pb-sb-docs-label">
                        <h2 class="pb-sb-docs-label" id="pb-sb-docs-label">Documents</h2>
                        <ul class="pb-sb-docs-list">
                            {used.map(template => (
                                <li key={template.path}>
                                    <button type="button" class="pb-sb-doc" aria-haspopup="dialog"
                                        onClick={() => setOpen({ kind: 'documents', file: template.file })}>
                                        <FileIcon />
                                        <span class="pb-sb-doc-file">{template.file}</span>
                                        {template.inForce && template.inForce !== 'core' && (
                                            <span class={`pb-sb-doc-force${template.inForce === 'override'
                                                ? ' pb-sb-doc-force--yours' : ''}`}>
                                                {inForceWord(template)}
                                            </span>
                                        )}
                                    </button>
                                </li>
                            ))}
                            {view.constitution && (
                                <li class="pb-sb-doc pb-sb-doc--memory">
                                    <FileIcon />
                                    <span class="pb-sb-doc-file">constitution.md</span>
                                    <button type="button" class="pb-sb-revise"
                                        title={`Sends /${view.constitution.command} to your assistant`}
                                        onClick={() => onRunCommand('constitution')}>
                                        {view.constitution.written ? 'Revise' : 'Write it'}
                                    </button>
                                </li>
                            )}
                        </ul>
                    </section>
                )}
            </main>

            <StockHookDialogs {...props} steps={[...view.steps, ...extra]} open={hookOpen} onOpen={setOpen}
                onOpenRegistry={view.registry ? () => onOpenFile(view.registry!.path) : undefined} />

            {open?.kind === 'documents' && (
                <StockDocuments templates={view.templates} constitution={view.constitution}
                    open={open.file} onOpenFile={onOpenFile} onViewFile={props.onViewFile}
                    onOverride={props.onOverride} onRemoveOverride={props.onRemoveOverride}
                    onRevise={() => onRunCommand('constitution')}
                    onClose={() => setOpen(null)} />
            )}

            {open?.kind === 'setup' && (
                <StockSetup view={view} presets={props.presets ?? []} presetActions={presetActions}
                    onSelectWorkflow={onSelectWorkflow} onOpenFile={onOpenFile}
                    onClose={() => setOpen(null)} />
            )}
        </div>
    );
}
