// Project setup: what this project has installed, one tab per kind. It opens over either board.
import { useRef, useState } from 'preact/hooks';
import { changeRuns, setupCommand } from '../../../src/protocol/setup';
import type { ProjectSetup as Setup, SetupItem, SetupKind, SetupRequest, SetupVerb } from '../../../src/protocol/setup';
import { MenuOption } from './Menu';
import { SetupDialog } from './SetupDialog';
import { RowAction, SetupGroup, SetupList, SetupRow } from './SetupList';
import { VERB, changeLine } from './setupChanges';
import { useModal } from './useModal';

const TABS: Array<{ kind: SetupKind; label: string }> = [
    { kind: 'extension', label: 'Extensions' },
    { kind: 'bundle', label: 'Bundles' },
    { kind: 'workflow', label: 'Workflows' },
    { kind: 'preset', label: 'Presets' },
];

export interface ProjectSetupProps {
    /** Null until the host has read the project. */
    setup: Setup | null;
    tab: SetupKind;
    onTab: (tab: SetupKind) => void;
    /** The project's name, when several are open. */
    project?: string;
    narrow?: boolean;
    /** On a stock board: the workflow it draws, and how to draw another. */
    board?: { drawn?: string; drawable: string[]; onDraw: (id: string) => void };
    /** Run a change the dialog said yes to. */
    onChange: (request: SetupRequest) => void;
    onShowTerminal: () => void;
    /** Stop waiting for a change, or put away one that failed. */
    onClearChange: () => void;
    onReadCatalogs: () => void;
    onOpenLink: (kind: SetupKind, id: string) => void;
    onOpenFile: (kind: SetupKind, id: string) => void;
    onOpenRegistry: () => void;
    onInstallSpecKit: () => void;
    onUpgradeSpecKit: () => void;
    onClose: () => void;
}

function Tabs({ setup, tab, onTab }: Pick<ProjectSetupProps, 'setup' | 'tab' | 'onTab'>) {
    const strip = useRef<HTMLDivElement>(null);
    const step = (event: KeyboardEvent) => {
        const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!by) { return; }
        event.preventDefault();
        const next = (TABS.findIndex(entry => entry.kind === tab) + by + TABS.length) % TABS.length;
        onTab(TABS[next].kind);
        const button = strip.current?.children[next] as HTMLElement | undefined;
        button?.focus();
        button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    };
    return (
        <div ref={strip} class="pb-su-tabs" role="tablist" aria-label="What is installed" onKeyDown={step}>
            {TABS.map(({ kind, label }) => (
                <button key={kind} type="button" role="tab" id={`pb-su-tab-${kind}`} class="pb-su-tab"
                    aria-selected={kind === tab} aria-controls="pb-su-panel" tabIndex={kind === tab ? 0 : -1}
                    onClick={() => onTab(kind)}>
                    {label}
                    {setup && <span class="pb-mono pb-su-count">{setup.installed[kind].length}</span>}
                </button>
            ))}
        </div>
    );
}

type Ask = (request: SetupRequest, item: SetupItem) => void;

/** One row of a kind that can be changed here: what it offers follows its group and the change in flight. */
function ChangeRow({ item, group, kind, ask, ...props }: ProjectSetupProps & {
    setup: Setup; item: SetupItem; group: SetupGroup; kind: SetupKind; ask: Ask;
}) {
    const change = props.setup.change;
    const mine = change?.kind === kind && change.id === item.id ? change : null;
    const waits = !mine && changeRuns(change) ? `Wait for ${change.name} to finish` : undefined;
    const does = (verb: SetupVerb): RowAction & { id: string } => ({
        id: verb, label: VERB[verb].does, says: `${VERB[verb].does} ${item.name}`, waits,
        run: () => ask({ kind, id: item.id, verb }, item),
    });
    const terminal = { id: 'terminal', label: 'Show terminal', run: props.onShowTerminal };
    const open = item.file ? [{
        id: 'open', label: `Open ${item.file.split(/[\\/]/).pop()}`, run: () => props.onOpenFile(kind, item.id),
    }] : [];

    let action: RowAction | undefined;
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
                : props.onChange({
                    kind, id: item.id, verb: mine.verb, ...(mine.url !== undefined && { url: mine.url }), ...(mine.keep && { keep: true }),
                })),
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
            label: 'Open repository', says: `Open the repository of ${item.name}`, run: () => props.onOpenLink(kind, item.id),
        } : undefined;
        menu = kind === 'extension' ? [{
            id: 'url', label: 'Add from a URL…', disabled: Boolean(waits), note: waits,
            run: () => ask({ kind, id: item.id, verb: 'add', url: item.archive ?? '' }, item),
        }] : [];
    } else if (group === 'available') {
        action = does('add');
    } else {
        const verbs: SetupVerb[] = ([
            ...(item.latest ? ['update'] : []),
            ...(item.problem ? [] : [item.enabled ? 'disable' : 'enable']),
            'remove',
        ] as SetupVerb[]).filter(verb => setupCommand({ kind, id: item.id, verb }));
        const main = item.latest ? 'update' : !item.enabled && !item.problem ? 'enable' : undefined;
        action = main && does(main);
        menu = [...open, ...verbs.filter(verb => verb !== main).map(verb => ({
            ...does(verb), disabled: Boolean(waits), note: waits,
        }))];
    }
    return (
        <SetupRow narrow={props.narrow} item={group === 'installed' ? item : {
            ...item, facts: [item.author && `by ${item.author}`, item.facts].filter(Boolean).join(' · '),
        }} action={action} menu={menu}
            status={mine ? { text: changeLine(mine), bad: !changeRuns(mine) } : undefined} />
    );
}

function Panel(props: ProjectSetupProps & { setup: Setup; ask: Ask }) {
    const { setup, tab, narrow, board, onOpenFile } = props;
    const items = setup.installed[tab];
    const open = (item: SetupItem) => (item.file ? [{
        id: 'open', label: `Open ${item.file.split(/[\\/]/).pop()}`, run: () => onOpenFile(tab, item.id),
    }] : []);
    const row = (item: SetupItem) => <SetupRow key={item.id} item={item} narrow={narrow} menu={open(item)} />;

    if (setup.unsupported.includes(tab)) {
        const label = TABS.find(entry => entry.kind === tab)?.label.toLowerCase();
        return (
            <div class="pb-su-missing" role="status">
                <h3 class="pb-su-missing-title">{`This Spec Kit is too old for ${label}.`}</h3>
                <p class="pb-su-empty">The other tabs still work.</p>
                <button type="button" class="pb-action pb-action--primary" onClick={props.onUpgradeSpecKit}>Upgrade Spec Kit</button>
            </div>
        );
    }
    if (tab === 'preset') {
        return <SetupList key={tab} items={items} catalog={setup.catalogs.preset} noun="presets" onRetry={props.onReadCatalogs}
            empty="No presets installed. A preset replaces Spec Kit's own commands and templates."
            row={(item, group) => <ChangeRow key={item.id} {...props} kind="preset" item={item} group={group} />} />;
    }
    if (tab === 'bundle') {
        return <SetupList key={tab} items={items} catalog={setup.catalogs.bundle} noun="bundles" onRetry={props.onReadCatalogs}
            empty="No bundles installed. A bundle adds an extension and its workflow together."
            row={(item, group) => <ChangeRow key={item.id} {...props} kind="bundle" item={item} group={group} />} />;
    }
    if (tab === 'workflow') {
        return (
            <>
                <SetupList key={tab} items={items} noun="workflows"
                    empty="No workflow file here, so the board draws the installed commands."
                    row={item => (
                        <SetupRow key={item.id} item={item} narrow={narrow} menu={open(item)}
                            note={board && board.drawn === item.id ? 'On the board' : undefined}
                            action={board && board.drawn !== item.id && board.drawable.includes(item.id) ? {
                                label: 'Draw', says: `Draw ${item.name} on the board`, run: () => board.onDraw(item.id),
                            } : undefined} />
                    )} />
                {board && (
                    <p class="pb-pop-empty">
                        A run picks its workflow when it starts, with <span class="pb-mono">specify workflow run &lt;id&gt;</span>, so drawing one here changes no file.
                    </p>
                )}
            </>
        );
    }
    return (
        <>
            <SetupList key={tab} items={items} catalog={setup.catalogs.extension} noun="extensions" onRetry={props.onReadCatalogs}
                empty="No extensions installed. An extension adds commands and hooks to Spec Kit."
                row={(item, group) => <ChangeRow key={item.id} {...props} kind="extension" item={item} group={group} />} />
            {setup.registry && (
                <button type="button" class="pb-pop-button pb-ss-registry" onClick={props.onOpenRegistry}>
                    Open extensions.yml
                </button>
            )}
        </>
    );
}

export function ProjectSetup(props: ProjectSetupProps) {
    const { setup, tab, project, onClose } = props;
    const box = useRef<HTMLDivElement>(null);
    useModal(box, onClose);
    const [asking, setAsking] = useState<{ request: SetupRequest; item: SetupItem } | null>(null);
    const missing = setup !== null && !setup.cli;

    return (
        <div class="builder pb-su-over"><div class="pb-modal-layer">
            <div class="pb-modal-scrim" aria-hidden="true" onClick={onClose} />
            <div ref={box} class="pb-modal pb-ss" role="dialog" aria-modal="true" aria-labelledby="pb-ss-title">
                <span class="pb-sheet-grip pb-modal-grip" aria-hidden="true" />
                <header class="pb-modal-head pb-dm-head pb-su-head">
                    <div class="pb-modal-heading">
                        <h2 class="pb-modal-title" id="pb-ss-title">Project setup</h2>
                        <p class="pb-modal-where">{`What ${project ?? 'this project'} has installed`}</p>
                    </div>
                    <button type="button" class="pb-modal-close" aria-label="Close" onClick={onClose}>
                        <kbd class="pb-modal-esc" aria-hidden="true">Esc</kbd>
                        <span class="pb-modal-close-word" aria-hidden="true">Close</span>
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
                            {setup ? <Panel {...props} setup={setup} ask={(request, item) => setAsking({ request, item })} />
                                : <p class="pb-su-empty" role="status">Reading the project…</p>}
                        </div>
                    </>
                )}
                <footer class="pb-modal-foot">
                    <p class="pb-dm-foot-note">Every change asks first, then runs in the terminal.</p>
                    <button type="button" class="pb-action pb-modal-cancel" onClick={onClose}>Done</button>
                </footer>
            </div>
        </div>
        {asking && (
            <SetupDialog {...asking} onCancel={() => setAsking(null)}
                onRun={request => { setAsking(null); props.onChange(request); }} />
        )}</div>
    );
}
