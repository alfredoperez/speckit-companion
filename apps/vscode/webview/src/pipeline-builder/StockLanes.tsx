// Spec Kit's own steps as lanes, with the hooks registered on each and what opens from them. Both boards draw these.
import { HookWhen, StockHookDraft, StockHookRow, StockStepRow, everyStep } from '../../../src/protocol/pipeline';
import { WriteAnswer } from './AddedLine';
import { GateIcon, HookIcon } from './HookIcon';
import { StockHookModal } from './StockHookModal';
import { StockHookPopover } from './StockHookPopover';
import { HookSwitch, PlugIcon, hookKey, hookMeta, hookTitle, laneName } from './stockParts';

type Address = { step: string; when: HookWhen; index: number };
export type HookFlip = Address & { enabled: boolean };

/** What is open over the lanes. */
export type HookOpen =
    /** `at` is the card it was opened from: one command can stand in two branches. */
    | { kind: 'hook'; key: string; at?: string }
    | { kind: 'add'; step: string; when: HookWhen }
    | { kind: 'edit'; key: string };

export interface HookActions {
    /** How the last write answered, for a modal kept open to add another. */
    answer?: WriteAnswer;
    narrow?: boolean;
    /** Typed text in a hook form is not saved yet, or no longer waits. */
    onDraft?: (open: boolean) => void;
    /** Switch one registry hook on or off. */
    onSetHook: (flip: HookFlip) => void;
    /** Attach a hook of the person's own. */
    onAddHook: (add: { step: string; when: HookWhen; hook: StockHookDraft }) => void;
    /** Change or take away one the person owns. */
    onUpdateHook: (update: Address & { hook: StockHookDraft }) => void;
    onRemoveHook: (address: Address) => void;
}

const KIND: Record<StockStepRow['kind'], string> = {
    command: 'Command', prompt: 'Prompt', shell: 'Shell command', gate: 'Review', branch: 'Branch', loop: 'Loop', other: 'Step',
};

/** The quiet line under a lane's name. */
export function laneCounts(step: StockStepRow): string {
    const count = step.hooks.length;
    if (step.kind !== 'command') {
        const holds = everyStep([step]).length - 1;
        return `${KIND[step.kind]}${holds ? ` · ${holds} step${holds === 1 ? '' : 's'}` : ''}`;
    }
    if (!count) { return '1 command'; }
    const off = step.hooks.filter(hook => !hook.enabled).length;
    return `1 command · ${count} hook${count === 1 ? '' : 's'}${off ? `, ${off} off` : ''}`;
}

function HookRow({ hook, at, open, onOpen, onSetHook }: {
    hook: StockHookRow;
    at: string;
    open: boolean;
    onOpen: () => void;
    onSetHook: HookActions['onSetHook'];
}) {
    const own = Boolean(hook.own);
    return (
        <div data-stock-hook={hookKey(hook)} data-at={at}
            class={['pb-sh-row', own ? 'pb-sh-row--yours' : '', hook.enabled ? '' : 'pb-sh-row--off',
                open ? 'pb-sh-row--open' : ''].filter(Boolean).join(' ')}>
            <button type="button" class="pb-sh-open" aria-haspopup="dialog" aria-expanded={open}
                onClick={onOpen}>
                <span class="pb-sh-mark">{own ? <HookIcon type="skill" /> : <PlugIcon />}</span>
                <span class="pb-sh-text">
                    <span class="pb-sh-name" title={hook.description || undefined}>
                        {hookTitle(hook)}
                    </span>
                    <span class="pb-sh-meta">{hookMeta(hook)}</span>
                </span>
            </button>
            {!own && (
                <HookSwitch hook={hook} onToggle={() => onSetHook({
                    step: hook.step, when: hook.when, index: hook.index, enabled: !hook.enabled,
                })} />
            )}
        </div>
    );
}

function EdgeAdd({ when, label, onAdd }: { when: HookWhen; label: string; onAdd: () => void }) {
    return (
        <button type="button" class={`pb-edge-add pb-edge-add--${when} pb-edge-add--stock`}
            aria-haspopup="dialog" aria-label={`Add a hook ${when} ${label}`} onClick={onAdd}>
            <span aria-hidden="true">{`+ ${when}`}</span>
        </button>
    );
}

interface LaneProps {
    open: HookOpen | null;
    onOpen: (open: HookOpen | null) => void;
    onSetHook: HookActions['onSetHook'];
}

/** Which of the project's overlays put the step there, changed it or took it away. */
function OverlayLine({ step }: { step: StockStepRow }) {
    if (!step.overlay) { return null; }
    const { by, change } = step.overlay;
    return <span class="pb-overlay">{`${change[0].toUpperCase()}${change.slice(1)} by ${by}`}</span>;
}

/** A review: its message, its answers and what a rejection does. */
export function GateCard({ gate, name }: { gate: StockStepRow; name: string }) {
    return (
        <div class={`pb-sj-gate${gate.overlay?.change === 'removed' ? ' pb-step-gone' : ''}`} data-step={gate.id}>
            <span class="pb-sj-gate-name"><GateIcon />{name}</span>
            <span class="pb-sj-gate-says">{gate.label}</span>
            {gate.gate && <span class="pb-sc-meta">{gate.gate.answers.join(' · ')}</span>}
            {gate.gate?.file && <span class="pb-sc-meta">{`shows ${gate.gate.file}`}</span>}
            <span class="pb-sj-gate-wait">{['Waits for you', gate.gate?.onReject].filter(Boolean).join(' · ')}</span>
            <OverlayLine step={gate} />
        </div>
    );
}

/** One step's card with its hooks, and under it what the step holds. */
function StepCard({ step, at, open, onOpen, onSetHook }: LaneProps & {
    step: StockStepRow;
    /** Its place on the board, down through the ways that lead to it. */
    at: string;
}) {
    const openKey = open?.kind === 'hook' && (open.at ?? at) === at ? open.key : '';
    const slot = (when: HookWhen) => {
        const hooks = step.hooks.filter(hook => hook.when === when);
        return hooks.length > 0 && (
            <div class={`pb-sh-slot pb-sh-slot--${when}`} role="group"
                aria-label={`Runs ${when} ${step.label}`}>
                {hooks.map(hook => (
                    <HookRow key={hookKey(hook)} hook={hook} at={at} open={openKey === hookKey(hook)}
                        onOpen={() => onOpen(openKey === hookKey(hook) ? null : { kind: 'hook', key: hookKey(hook), at })}
                        onSetHook={onSetHook} />
                ))}
            </div>
        );
    };
    const add = (when: HookWhen) => step.hookStep && (
        <EdgeAdd when={when} label={step.label}
            onAdd={() => onOpen({ kind: 'add', step: step.hookStep!, when })} />
    );
    if (step.kind === 'gate') { return <GateCard gate={step} name={step.id} />; }
    return (
        <>
            <div class="pb-node-group pb-sc-group">
                {add('before')}
                <div class={`pb-sc${step.hooks.length ? ' pb-sc--hooked' : ''}${step.overlay?.change === 'removed' ? ' pb-step-gone' : ''}`}>
                    {slot('before')}
                    <div class="pb-sc-command">
                        <span class="pb-sc-name">{step.label}</span>
                        <span class="pb-sc-meta" title={step.runs}>
                            {step.runs ?? [step.command && `/${step.command}`, ...step.writes].filter(Boolean).join(' · ')}
                        </span>
                    </div>
                    {slot('after')}
                </div>
                {add('after')}
            </div>
            <OverlayLine step={step} />
            {step.arms?.map((arm, way) => (
                <div key={way} class="pb-sa" role="group" aria-label={arm.label}>
                    <span class="pb-sa-label">{arm.label}</span>
                    <div class="pb-sa-steps">
                        {arm.steps.map((held, index) => (
                            <StepCard key={`${held.id}/${index}`} step={held} at={`${at}/${way}/${index}`} open={open} onOpen={onOpen} onSetHook={onSetHook} />
                        ))}
                    </div>
                </div>
            ))}
        </>
    );
}

export function StockLane({ step, number, companion, ...card }: LaneProps & {
    step: StockStepRow;
    /** Its place in the run. Absent on a step a person runs on their own. */
    number?: number;
    /** Say what Companion would add to it. */
    companion?: boolean;
}) {
    return (
        <section class="pb-sl" data-step={step.id} aria-labelledby={`pb-sl-${step.id}`}>
            <header class="pb-sl-head">
                <h2 class="pb-sl-title" id={`pb-sl-${step.id}`}>
                    {number !== undefined && <span class="pb-sl-number">{number}</span>}
                    <span class="pb-sl-name">{laneName(step)}</span>
                </h2>
                <p class="pb-sl-counts">{laneCounts(step)}</p>
            </header>
            <StepCard step={step} at={step.id} {...card} />
            {companion && (
                <div class="pb-sl-companion">
                    <span class="pb-sl-companion-label">With Companion</span>
                    <span class="pb-sl-companion-text">
                        Companion splits this into nodes in phases, and lets you hook any one of them.
                    </span>
                </div>
            )}
        </section>
    );
}

/** The steps outside the run, such as clarify and converge. */
export function ExtraLanes({ steps, ...lane }: LaneProps & { steps: StockStepRow[] }) {
    if (!steps.length) { return null; }
    return (
        <section class="pb-sb-extra" aria-labelledby="pb-sb-extra-label">
            <h2 class="pb-sb-docs-label" id="pb-sb-extra-label">Steps you run yourself</h2>
            <div class="pb-sb-run pb-sb-run--extra">
                {steps.map(step => <StockLane key={step.id} step={step} {...lane} />)}
            </div>
        </section>
    );
}

/** The popover and the forms the lanes open. */
export function StockHookDialogs({ steps, open, onOpen, onOpenRegistry, ...props }: HookActions & {
    steps: StockStepRow[];
    open: HookOpen | null;
    onOpen: (open: HookOpen | null) => void;
    onOpenRegistry?: () => void;
}) {
    if (!open) { return null; }
    const close = () => onOpen(null);
    if (open.kind === 'add') {
        const { step, when } = open;
        return (
            <StockHookModal step={step} when={when}
                label={steps.find(row => row.hookStep === step)?.label ?? step}
                answer={props.answer} onDraft={props.onDraft} onCancel={close}
                onSave={(hook, keep) => {
                    props.onAddHook({ step, when, hook });
                    if (!keep) { close(); }
                }} />
        );
    }
    const row = steps.find(step => step.hooks.some(hook => hookKey(hook) === open.key));
    const hook = row?.hooks.find(found => hookKey(found) === open.key);
    if (!row || !hook) { return null; }
    const address = { step: hook.step, when: hook.when, index: hook.index };
    const remove = () => { close(); props.onRemoveHook(address); };
    if (open.kind === 'edit') {
        return (
            <StockHookModal step={hook.step} when={hook.when} label={row.label} editing={hook}
                onDraft={props.onDraft} onCancel={close} onRemove={remove}
                onSave={draft => { close(); props.onUpdateHook({ ...address, hook: draft }); }} />
        );
    }
    return (
        <StockHookPopover hook={hook} at={open.at} command={row.command} narrow={props.narrow} onClose={close}
            onToggle={() => props.onSetHook({ ...address, enabled: !hook.enabled })}
            onEdit={() => onOpen({ kind: 'edit', key: open.key })}
            onRemove={remove} onOpenRegistry={onOpenRegistry} />
    );
}
