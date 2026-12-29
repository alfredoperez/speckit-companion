// Project setup: what this project has installed, one tab per kind. It opens over either board.
import { useEffect, useRef, useState } from 'preact/hooks';
import { SETUP_KINDS, changeRuns, setupCommand } from '../../../src/protocol/setup';
import type { ProjectSetup as Setup, SetupItem, SetupKind, SetupRequest, SetupTab, SetupVerb } from '../../../src/protocol/setup';
import { AssistantLogo } from './AssistantLogo';
import { KeepingSpecs } from './KeepingSpecs';
import { MenuOption } from './Menu';
import { RunDialog } from './RunDialog';
import { SetupDialog } from './SetupDialog';
import { RowAction, SetupGroup, SetupList, SetupRow, matches } from './SetupList';
import { again, changeLine, wordsOf } from './setupChanges';
import { useModal } from './useModal';

const TABS: Array<{ kind: SetupTab; label: string; says: string }> = [
    { kind: 'extension', label: 'Extensions', says: 'An extension adds commands and hooks to Spec Kit.' },
    { kind: 'bundle', label: 'Bundles', says: 'A bundle installs extensions, workflows and presets together, in one step.' },
    { kind: 'workflow', label: 'Workflows', says: 'A workflow runs a set of steps in order.' },
    { kind: 'preset', label: 'Presets', says: "A preset changes Spec Kit's own commands and templates." },
    { kind: 'assistant', label: 'Assistants', says: 'An assistant is an AI tool that Spec Kit writes commands for.' },
    { kind: 'keeping', label: 'Keeping specs', says: 'How this project keeps its specs.' },
];
const tabOf = (kind: SetupTab) => TABS.find(entry => entry.kind === kind)!;

export interface ProjectSetupProps {
    /** Null until the host has read the project. */
    setup: Setup | null;
    tab: SetupTab;
    onTab: (tab: SetupTab) => void;
    /** The project's name, when several are open. */
    project?: string;
    narrow?: boolean;
    /** On a stock board: the workflow it draws, and how to draw another. */
    board?: { drawn?: string; drawable: string[]; onDraw: (id: string) => void };
    /** Text typed in one of its dialogs is not used yet, or no longer waits. */
    onDraft?: (open: boolean) => void;
    /** Run a change the dialog said yes to. */
    onChange: (request: SetupRequest) => void;
    onShowTerminal: () => void;
    /** Stop waiting for a change, or put away one that failed. */
    onClearChange: () => void;
    onReadCatalogs: () => void;
    /** Start a workflow with what its form holds. */
    onRunWorkflow: (id: string, values: Record<string, string>) => void;
    /** Add the spec folders to `.gitignore`, after its dialog said yes. */
    onIgnoreSpecs: (shown: string[]) => void;
    onOpenLink: (kind: SetupKind, id: string) => void;
    onOpenFile: (kind: SetupKind, id: string) => void;
    onOpenRegistry: () => void;
    onInstallSpecKit: () => void;
    onUpgradeSpecKit: () => void;
    onClose: () => void;
}

function Tabs({ setup, tab, onTab }: Pick<ProjectSetupProps, 'setup' | 'tab' | 'onTab'>) {
    const strip = useRef<HTMLDivElement>(null);
    // A narrow panel holds only some of the tabs, and the window can open on one of the others.
    useEffect(() => {
        strip.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }, [tab]);
    const step = (event: KeyboardEvent) => {
        const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!by) { return; }
        event.preventDefault();
        const next = (TABS.findIndex(entry => entry.kind === tab) + by + TABS.length) % TABS.length;
        onTab(TABS[next].kind);
        (strip.current?.children[next] as HTMLElement | undefined)?.focus();
    };
    return (
        <div ref={strip} class="pb-su-tabs" role="tablist" aria-label="Project setup" onKeyDown={step}>
            {TABS.map(({ kind, label }) => (
                <button key={kind} type="button" role="tab" id={`pb-su-tab-${kind}`} class="pb-su-tab"
                    aria-selected={kind === tab} aria-controls="pb-su-panel" tabIndex={kind === tab ? 0 : -1}
                    onClick={() => onTab(kind)}>
                    {label}
                    {setup && kind !== 'keeping' && <span class="pb-mono pb-su-count">{setup.installed[kind].length}</span>}
                </button>
            ))}
        </div>
    );
}

type Ask = (request: SetupRequest, item: SetupItem) => void;
type Start = (item: SetupItem) => void;

/** One row of a kind that can be changed here: what it offers follows its group and the change in flight. */
function ChangeRow({ item, group, kind, ask, start, ...props }: ProjectSetupProps & {
    setup: Setup; item: SetupItem; group: SetupGroup; kind: SetupKind; ask: Ask; start: Start;
}) {
    const change = props.setup.change;
    const mine = change?.kind === kind && change.id === item.id ? change : null;
    const waits = !mine && changeRuns(change) ? `Wait for ${change.name} to finish` : undefined;
    const does = (verb: SetupVerb): RowAction & { id: string } => ({
        id: verb, label: wordsOf(kind, verb).does, says: `${wordsOf(kind, verb).does} ${item.name}`, waits,
        run: () => ask({ kind, id: item.id, verb }, item),
    });
    const terminal = { id: 'terminal', label: 'Show terminal', run: props.onShowTerminal };
    const open = item.file ? [{
        id: 'open', label: `Open ${item.file.split(/[\\/]/).pop()}`, run: () => props.onOpenFile(kind, item.id),
    }] : [];

    let action: RowAction | undefined;
    let note: string | undefined;
    let menu: Array<MenuOption & { run: () => void }> = [];
    if (mine && changeRuns(mine)) {
        action = terminal;
        menu = mine.state === 'slow' && mine.blind ? [{ id: 'clear', label: 'Stop waiting', run: props.onClearChange }] : [];
    } else if (mine) {
        // An update that failed after Spec Kit removed the old copy leaves something to add.
        const gone = mine.verb === 'update' && group === 'available' && kind === 'preset';
        action = {
            label: 'Retry', says: `Retry ${item.name}`, run: () => (gone
                ? ask({ kind, id: item.id, verb: 'add' }, { ...item, priority: mine.priority })
                : props.onChange(again(mine))),
        };
        menu = [terminal, { id: 'clear', label: 'Dismiss', run: props.onClearChange }];
    } else if (group === 'listed' && kind === 'extension' && item.id === 'companion') {
        // Companion's own, from its own release address.
        action = {
            label: 'Add', says: `Add ${item.name}`, waits,
            run: () => ask({ kind, id: item.id, verb: 'add', url: item.archive }, item),
        };
    } else if (group === 'listed') {
        action = item.repository ? {
            label: 'Open repository', says: `Open repository of ${item.name}`, run: () => props.onOpenLink(kind, item.id),
        } : undefined;
        menu = kind === 'extension' ? [{
            id: 'url', label: 'Add from a URL…', disabled: Boolean(waits), note: waits,
            run: () => ask({ kind, id: item.id, verb: 'add', url: item.archive ?? '' }, item),
        }] : [];
    } else if (group === 'available') {
        action = does('add');
    } else {
        const verbs: SetupVerb[] = ([
            ...(item.latest || item.stale ? ['update'] : []),
            ...(item.isDefault ? [] : ['default']),
            ...(item.problem ? [] : [item.enabled ? 'disable' : 'enable']),
            'remove',
        ] as SetupVerb[]).filter(verb => !item.byHand && setupCommand({ kind, id: item.id, verb }));
        const main = verbs.find(verb => verb === 'update') ?? verbs.find(verb => verb === 'enable' || verb === 'default');
        const drawn = kind === 'workflow' && props.board?.drawn === item.id;
        const draw = kind === 'workflow' && !drawn && props.board?.drawable.includes(item.id) ? [{
            id: 'draw', label: 'Show on board', says: `Show on board: ${item.name}`,
            run: () => { props.board?.onDraw(item.id); props.onClose(); },
        }] : [];
        const run = item.inputs && item.enabled ? [{ id: 'run', label: 'Run…', says: `Run ${item.name}`, run: () => start(item) }] : [];
        note = drawn ? 'On the board' : item.isDefault ? 'Default' : undefined;
        action = main ? does(main) : run[0] ?? draw[0];
        menu = [...(main ? run : []), ...open, ...(main || run.length ? draw : []), ...verbs.filter(verb => verb !== main).map(verb => ({
            ...does(verb), disabled: Boolean(waits), note: waits,
        }))];
    }
    return (
        <SetupRow narrow={props.narrow} item={item} note={note} action={action} menu={menu}
            icon={kind === 'assistant' && <AssistantLogo id={item.id} name={item.name} />}
            status={mine ? { text: changeLine(mine), bad: !changeRuns(mine) } : undefined} />
    );
}

const LISTS: Record<SetupKind, { noun: { one: string; many: string }; empty: string }> = {
    extension: { noun: { one: 'extension', many: 'extensions' }, empty: 'No extensions installed.' },
    bundle: { noun: { one: 'bundle', many: 'bundles' }, empty: 'No bundles installed.' },
    workflow: { noun: { one: 'workflow', many: 'workflows' }, empty: 'No workflows installed.' },
    preset: { noun: { one: 'preset', many: 'presets' }, empty: 'No presets installed.' },
    assistant: { noun: { one: 'assistant', many: 'assistants' }, empty: 'No assistant set up.' },
};

/** The other tabs that hold something the search names. */
function elsewhere({ setup, tab, onTab }: { setup: Setup; tab: SetupKind; onTab: (tab: SetupTab) => void }, query: string) {
    return SETUP_KINDS.filter(kind => kind !== tab && !setup.unsupported.includes(kind)).flatMap(kind => {
        const { available, listed } = setup.catalogs[kind];
        const count = [...setup.installed[kind], ...available, ...listed].filter(item => matches(item, query)).length;
        return count ? [{ label: `${count} in ${tabOf(kind).label}`, go: () => onTab(kind) }] : [];
    });
}

function Panel(props: ProjectSetupProps & {
    setup: Setup; ask: Ask; start: Start; tab: SetupKind; typed: string; onTyped: (typed: string) => void;
}) {
    const { setup, tab, board, typed, onTyped } = props;
    const { noun, empty } = LISTS[tab];
    if (setup.unsupported.includes(tab)) {
        return (
            <div class="pb-su-missing" role="status">
                <h3 class="pb-su-missing-title">{`This Spec Kit is too old for ${noun.many}.`}</h3>
                <p class="pb-su-empty">The other tabs still work.</p>
                <button type="button" class="pb-action pb-action--primary" onClick={props.onUpgradeSpecKit}>Upgrade Spec Kit</button>
            </div>
        );
    }
    return (
        <>
            <SetupList key={tab} items={setup.installed[tab]} catalog={setup.catalogs[tab]} noun={noun} empty={empty}
                trail={tab === 'extension' && setup.registry && (
                    <button type="button" class="builder-link pb-su-empty" onClick={props.onOpenRegistry}>Open extensions.yml</button>
                )}
                onRetry={props.onReadCatalogs} typed={typed} onTyped={onTyped} elsewhere={query => elsewhere(props, query)}
                row={(item, group) => <ChangeRow key={item.id} {...props} kind={tab} item={item} group={group} />} />
            {tab === 'workflow' && board && (
                <p class="pb-su-empty">
                    A run picks its workflow when it starts, with <span class="pb-mono">specify workflow run &lt;id&gt;</span>, so showing one on the board changes no file.
                </p>
            )}
            {tab === 'assistant' && setup.installed.assistant.length > 0 && (
                <p class="pb-su-empty">The default is the one Spec Kit writes for first, and the one Companion sends to when it can.</p>
            )}
        </>
    );
}

export function ProjectSetup(props: ProjectSetupProps) {
    const { setup, tab, project, onClose } = props;
    const box = useRef<HTMLDivElement>(null);
    useModal(box, onClose);
    const [asking, setAsking] = useState<{ request: SetupRequest; item: SetupItem } | null>(null);
    const [starting, setStarting] = useState<SetupItem | null>(null);
    const ask: Ask = (request, item) => setAsking({ request, item });
    const [typed, setTyped] = useState('');
    const missing = setup !== null && !setup.cli;

    return (
        <div class="builder pb-su-over"><div class="pb-modal-layer">
            <div class="pb-modal-scrim" aria-hidden="true" onClick={onClose} />
            <div ref={box} class="pb-modal pb-ss" role="dialog" aria-modal="true" aria-labelledby="pb-ss-title">
                <span class="pb-sheet-grip pb-modal-grip" aria-hidden="true" />
                <header class="pb-modal-head pb-dm-head pb-su-head">
                    <div class="pb-modal-heading">
                        <h2 class="pb-modal-title" id="pb-ss-title">{['Project setup', project].filter(Boolean).join(' · ')}</h2>
                    </div>
                    <button type="button" class="pb-modal-close pb-su-close" aria-label="Close, Esc" onClick={onClose}>
                        <kbd class="pb-mono" aria-hidden="true">Esc</kbd>
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                            stroke-width="1.5" stroke-linecap="round" aria-hidden="true" focusable="false">
                            <path d="M4 4L12 12M12 4L4 12" />
                        </svg>
                    </button>
                </header>
                {missing ? (
                    <div class="pb-ss-body pb-su-missing">
                        <h3 class="pb-su-missing-title">Spec Kit isn't installed on this machine.</h3>
                        <p class="pb-su-empty">
                            Project setup reads and changes the project through the <span class="pb-mono">specify</span> command. Install it, then this window fills in.
                        </p>
                        <button type="button" class="pb-action pb-action--primary" onClick={props.onInstallSpecKit}>
                            Install the Spec Kit CLI
                        </button>
                    </div>
                ) : (
                    <>
                        <Tabs setup={setup} tab={tab} onTab={props.onTab} />
                        <div class="pb-ss-body" role="tabpanel" id="pb-su-panel" aria-labelledby={`pb-su-tab-${tab}`}>
                            <p class="pb-su-empty">{tabOf(tab).says}</p>
                            {!setup ? <p class="pb-su-empty" role="status">Reading the project…</p>
                                : tab === 'keeping' ? <KeepingSpecs {...props} setup={setup} ask={ask} />
                                    : <Panel {...props} tab={tab} setup={setup} ask={ask} start={setStarting}
                                        typed={typed} onTyped={setTyped} />}
                        </div>
                    </>
                )}
            </div>
        </div>
        {asking && (
            <SetupDialog {...asking} onDraft={props.onDraft} active={setup?.installed.assistant.find(item => item.isDefault)} onCancel={() => setAsking(null)}
                onRun={request => { setAsking(null); props.onChange(request); }} />
        )}
        {starting && (
            <RunDialog item={starting} onDraft={props.onDraft} onCancel={() => setStarting(null)}
                onRun={values => { setStarting(null); props.onRunWorkflow(starting.id, values); }} />
        )}</div>
    );
}
