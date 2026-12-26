// One registry hook's details beside its row, or a sheet when narrow: what it runs, who owns it, and what can be done to it here.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { StockHookRow } from '../../../src/protocol/pipeline';
import { CONDITION_SKIPS, HookSwitch, PlugIcon, hookKey, hookTitle } from './stockParts';
import { HookIcon } from './HookIcon';
import { inFront, useModal } from './useModal';

interface Props {
    hook: StockHookRow;
    /** The card it was opened from, when its command stands on more than one. */
    at?: string;
    /** The step's command, in this project's spelling, which the hook runs around. */
    command: string;
    narrow?: boolean;
    /** Render in the flow, for a story, rather than beside its row. */
    inline?: boolean;
    onClose: () => void;
    onToggle: () => void;
    onEdit: () => void;
    onRemove: () => void;
    /** Open the registry the hook lives in, when the project has one. */
    onOpenRegistry?: () => void;
}

const WIDTH = 372;
const GAP = 12;
const EDGE = 8;

function Facts({ hook, command }: { hook: StockHookRow; command: string }) {
    return (
        <dl class="pb-pop-facts pb-shp-facts">
            <dt>Runs</dt>
            <dd>
                {hook.when === 'before' ? 'Before ' : 'After '}
                <span class="pb-pop-mono">{command ? `/${command}` : hook.step}</span>
            </dd>
            {hook.description.trim() && (
                <>
                    <dt>Does</dt>
                    <dd>{hook.description.trim()}</dd>
                </>
            )}
            <dt>Calls</dt>
            <dd class="pb-pop-mono">{hook.command || 'Names no command'}</dd>
            <dt>Asks</dt>
            <dd>
                <span class="pb-segments pb-shp-asks" role="group" aria-label="Asks">
                    <span class={`pb-segment${hook.optional ? '' : ' pb-segment--on'}`}
                        aria-current={hook.optional ? undefined : 'true'}>Required</span>
                    <span class={`pb-segment${hook.optional ? ' pb-segment--on' : ''}`}
                        aria-current={hook.optional ? 'true' : undefined}>Optional</span>
                </span>
                <span class="pb-shp-help">
                    {hook.optional ? 'The run asks before it runs this.' : 'It runs every time, without asking.'}
                </span>
            </dd>
            {hook.optional && hook.prompt && (
                <>
                    <dt>Its note</dt>
                    <dd>{`"${hook.prompt}"`}</dd>
                </>
            )}
            {hook.conditional && (
                <>
                    <dt>Skipped</dt>
                    <dd><span class="pb-shp-warn" role="note">{CONDITION_SKIPS}</span></dd>
                </>
            )}
        </dl>
    );
}

/** The wide popover: floats beside the row, Escape or a click away closes it, focus goes back. */
function useBeside(
    box: { current: HTMLDivElement | null }, hook: StockHookRow, at: string | undefined, active: boolean, onClose: () => void,
) {
    const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
    const close = useRef(onClose);
    close.current = onClose;

    useLayoutEffect(() => {
        if (!active) { return undefined; }
        const opener = document.activeElement as HTMLElement | null;
        box.current?.focus();
        const row = () => Array.from(document.querySelectorAll<HTMLElement>('[data-stock-hook]'))
            .find(el => el.dataset.stockHook === hookKey(hook) && (at === undefined || el.dataset.at === at)) ?? null;
        const position = () => {
            const beside = row()?.getBoundingClientRect();
            const el = box.current;
            if (!beside || !el) { return; }
            const vw = document.documentElement.clientWidth || window.innerWidth;
            const vh = document.documentElement.clientHeight || window.innerHeight;
            const width = Math.min(WIDTH, vw - EDGE * 2);
            const right = beside.right + GAP + width <= vw - EDGE;
            const left = right ? beside.right + GAP : Math.max(EDGE, beside.left - GAP - width);
            const top = Math.min(Math.max(beside.top, EDGE), Math.max(EDGE, vh - el.offsetHeight - EDGE));
            setPlace({ top, left });
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && inFront(box.current)) { event.preventDefault(); close.current(); }
        };
        const away = (event: MouseEvent) => {
            const target = event.target as Element | null;
            if (!target || box.current?.contains(target) || row()?.contains(target)) { return; }
            close.current();
        };
        position();
        window.addEventListener('resize', position);
        document.addEventListener('scroll', position, true);
        document.addEventListener('keydown', onKey);
        document.addEventListener('mousedown', away);
        return () => {
            window.removeEventListener('resize', position);
            document.removeEventListener('scroll', position, true);
            document.removeEventListener('keydown', onKey);
            document.removeEventListener('mousedown', away);
            const now = document.activeElement;
            const lost = !now || now === document.body || Boolean(box.current?.contains(now));
            if (lost && opener?.isConnected) { opener.focus(); }
        };
    }, [active, hookKey(hook), at]);
    return place;
}

function Sheet({ box, onClose }: { box: { current: HTMLDivElement | null }; onClose: () => void }) {
    useModal(box, onClose);
    return null;
}

export function StockHookPopover(props: Props) {
    const { hook, narrow, inline } = props;
    const box = useRef<HTMLDivElement>(null);
    const place = useBeside(box, hook, props.at, !narrow && !inline, props.onClose);
    const own = Boolean(hook.own);
    const name = hookTitle(hook);
    const titleId = `pb-shp-${hookKey(hook)}`.replace(/[^\w-]/g, '-');

    const body = (
        <div ref={box}
            class={[
                'pb-popover', 'pb-shp',
                narrow ? 'pb-popover--sheet' : '',
                !narrow && !inline ? 'pb-popover--floating' : '',
            ].filter(Boolean).join(' ')}
            role="dialog" aria-modal={narrow ? 'true' : undefined} aria-labelledby={titleId}
            tabIndex={-1}
            style={place ? `top: ${place.top}px; left: ${place.left}px` : undefined}>
            {narrow && <span class="pb-sheet-grip" aria-hidden="true" />}
            <header class="pb-pop-head">
                <span class={`pb-shp-mark${own ? ' pb-shp-mark--yours' : ''}`}>
                    {own ? <HookIcon type="skill" /> : <PlugIcon />}
                </span>
                <h2 class="pb-pop-title" id={titleId}>{name}</h2>
                <span class={`pb-pop-source${own ? ' pb-pop-source--yours' : ''}`}>
                    {own ? 'Yours' : `from ${hook.extension}`}
                </span>
                <button type="button" class="pb-pop-close" aria-label="Close" title="Close"
                    onClick={props.onClose}>
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                        stroke-width="1.4" stroke-linecap="round" aria-hidden="true" focusable="false">
                        <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                </button>
            </header>
            <Facts hook={hook} command={props.command} />
            {!own && (
                <p class="pb-pop-empty">
                    {`${hook.extension} writes this entry again when it is reinstalled, so only its switch is changed here.`}
                </p>
            )}
            <footer class="pb-pop-actions">
                <HookSwitch hook={hook} onToggle={props.onToggle} label />
                {own ? (
                    <>
                        <button type="button" class="pb-pop-button pb-shp-push" onClick={props.onEdit}>Edit</button>
                        <button type="button" class="pb-pop-remove" onClick={props.onRemove}>Remove</button>
                    </>
                ) : props.onOpenRegistry && (
                    <button type="button" class="pb-pop-button pb-shp-push" onClick={props.onOpenRegistry}>
                        Open extensions.yml
                    </button>
                )}
            </footer>
            {narrow && <Sheet box={box} onClose={props.onClose} />}
        </div>
    );

    if (!narrow) { return body; }
    return (
        <div class="pb-sheet-layer">
            <div class="pb-sheet-scrim" aria-hidden="true" onClick={props.onClose} />
            {body}
        </div>
    );
}
