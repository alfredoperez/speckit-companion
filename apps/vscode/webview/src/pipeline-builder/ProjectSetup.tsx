// Project setup: what this project has installed, one tab per kind. It opens over either board.
import { useRef } from 'preact/hooks';
import type { SpecPreset } from '../../../src/protocol/pipeline';
import type { ProjectSetup as Setup, SetupItem, SetupKind } from '../../../src/protocol/setup';
import { PresetsPanel, PresetsPanelProps } from './PresetsPanel';
import { SetupList, SetupRow } from './SetupList';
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
    presets: SpecPreset[];
    presetActions: Omit<PresetsPanelProps, 'presets'>;
    onOpenFile: (kind: SetupKind, id: string) => void;
    onOpenRegistry: () => void;
    onInstallSpecKit: () => void;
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

function Panel(props: ProjectSetupProps & { setup: Setup }) {
    const { setup, tab, narrow, board, onOpenFile } = props;
    const items = setup.installed[tab];
    const open = (item: SetupItem) => (item.file ? [{
        id: 'open', label: `Open ${item.file.split(/[\\/]/).pop()}`, run: () => onOpenFile(tab, item.id),
    }] : []);
    const row = (item: SetupItem) => <SetupRow key={item.id} item={item} narrow={narrow} menu={open(item)} />;

    if (tab === 'preset') { return <PresetsPanel presets={props.presets} {...props.presetActions} />; }
    if (tab === 'bundle') {
        return <SetupList key={tab} items={items} noun="bundles" row={row}
            empty="No bundles installed. A bundle adds an extension and its workflow together." />;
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
            <SetupList key={tab} items={items} noun="extensions" empty="No extensions installed." row={row} />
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
    const missing = setup !== null && !setup.cli;

    return (
        <div class="pb-modal-layer">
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
                            {setup ? <Panel {...props} setup={setup} />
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
    );
}
