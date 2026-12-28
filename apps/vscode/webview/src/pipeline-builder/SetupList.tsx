// One tab's list in Project setup: a search, then what is installed, what can be added, and what is only listed.
import { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { SetupCatalog, SetupItem } from '../../../src/protocol/setup';
import { Menu, MenuOption } from './Menu';

export interface RowAction {
    label: string;
    /** What a screen reader hears, when the label alone does not name the row. */
    says?: string;
    /** Why it can't be pressed now. */
    waits?: string;
    run: () => void;
}

export function SetupRow({ item, icon, narrow, note, status, action, menu, initialOpen }: {
    item: SetupItem;
    /** Its logo, before the name. */
    icon?: ComponentChildren;
    narrow?: boolean;
    /** Said in place of a button, such as "On the board". */
    note?: string;
    /** What a change on this row is doing, said in place of its facts. */
    status?: { text: string; bad?: boolean };
    action?: RowAction;
    menu?: Array<MenuOption & { run: () => void }>;
    initialOpen?: boolean;
}) {
    const [open, setOpen] = useState(Boolean(initialOpen));
    const version = item.latest ? `${item.version} → ${item.latest}` : item.version;
    const line = status?.text ?? item.problem ?? [
        narrow && version, !item.enabled && 'Off', item.facts || item.description,
    ].filter(Boolean).join(' · ');
    const more = Boolean(item.description || item.details.length);
    const text = (
        <>
            <span class="pb-su-name">
                <span class="pb-su-title">{item.name}</span>
                {!narrow && version && <span class="pb-mono pb-su-version">{version}</span>}
            </span>
            {line && (
                <span class={`pb-su-facts${status?.bad || (!status && item.problem) ? ' pb-su-facts--warn' : ''}${status ? ' pb-su-facts--status' : ''}`}
                    role={status ? 'status' : undefined}>{line}</span>
            )}
            {item.warning && !status && <span class="pb-su-facts pb-su-facts--warn">{item.warning}</span>}
        </>
    );
    return (
        <li class={['pb-su-row', item.enabled ? '' : 'pb-su-row--off', open ? 'pb-su-row--open' : ''].filter(Boolean).join(' ')}>
            <div class="pb-su-main">
                {icon}
                {more ? (
                    <button type="button" class="pb-su-text" aria-expanded={open} onClick={() => setOpen(!open)}>{text}</button>
                ) : <div class="pb-su-text">{text}</div>}
                {note && <span class="pb-su-note">{note}</span>}
                {action && (
                    // Dimmed, not disabled, so the reason it waits can still be read.
                    <button type="button" class="pb-pop-button" aria-disabled={action.waits ? 'true' : undefined}
                        aria-label={[action.says ?? action.label, action.waits].filter(Boolean).join('. ')} title={action.waits}
                        onClick={() => { if (!action.waits) { action.run(); } }}>
                        {action.label}
                    </button>
                )}
                {menu && menu.length > 0 && (
                    <Menu class="pb-su-menu" trigger="⋯" caret={false} align="right" floating
                        label={`More for ${item.name}`} title="More" options={menu}
                        onPick={id => menu.find(option => option.id === id)?.run()} />
                )}
            </div>
            {open && (
                <div class="pb-su-more">
                    {item.description && <p class="pb-su-description">{item.description}</p>}
                    {item.details.length > 0 && (
                        <dl class="pb-su-details">
                            {item.details.map(detail => (
                                <div key={detail.label}>
                                    <dt>{detail.label}</dt>
                                    <dd class="pb-mono">{detail.value}</dd>
                                </div>
                            ))}
                        </dl>
                    )}
                </div>
            )}
        </li>
    );
}

/** Whether every word typed is somewhere in what the row says. */
export function matches(item: SetupItem, query: string): boolean {
    const said = `${item.name} ${item.id} ${item.description} ${item.author}`.toLowerCase();
    return query.toLowerCase().split(/\s+/).every(word => said.includes(word));
}

const FIRST = 5;
const PAGE = 40;

export type SetupGroup = 'installed' | 'available' | 'listed';

export function SetupList({ items, catalog, noun, empty, typed, onTyped, elsewhere, onRetry, row }: {
    items: SetupItem[];
    /** What can be added too; left out, the list is only what is installed. */
    catalog?: SetupCatalog;
    /** The kind in the plural: `extensions`. */
    noun: string;
    /** Said when nothing of this kind is installed. */
    empty: ComponentChildren;
    /** The search, kept by the window so it follows a person to another tab. */
    typed: string;
    onTyped: (typed: string) => void;
    /** Where else the search finds something, asked when it finds nothing here. */
    elsewhere: (query: string) => Array<{ label: string; go: () => void }>;
    /** Read the catalogs again. */
    onRetry?: () => void;
    row: (item: SetupItem, group: SetupGroup) => ComponentChildren;
}) {
    const [folded, setFolded] = useState(false);
    const [limit, setLimit] = useState(FIRST);
    const query = typed.trim();
    const shown = items.filter(item => matches(item, query));
    const available = (catalog?.available ?? []).filter(item => matches(item, query));
    const listed = (catalog?.listed ?? []).filter(item => matches(item, query));
    const page = query ? Math.max(limit, PAGE) : limit;
    const none = query && !shown.length && !available.length && !listed.length;
    return (
        <div class="pb-su-list">
            <div class="pb-su-list-head">
                <h3 class="pb-su-label">{query ? `Installed · ${shown.length}` : 'Installed'}</h3>
                {(items.length > 0 || catalog) && (
                    <input class="pb-input pb-su-search" type="search" value={typed}
                        placeholder={`Search ${noun}`} aria-label={`Search ${noun}`}
                        onInput={event => onTyped((event.target as HTMLInputElement).value)} />
                )}
            </div>
            {shown.length > 0 && <ul class="pb-su-rows">{shown.map(item => row(item, 'installed'))}</ul>}
            {none ? (
                <p class="pb-su-empty">
                    {`Nothing matches "${query}". `}
                    {elsewhere(query).map(({ label, go }) => (
                        <span key={label}><button type="button" class="builder-link" onClick={go}>{label}</button>{' · '}</span>
                    ))}
                    <button type="button" class="builder-link" onClick={() => onTyped('')}>Clear search</button>
                </p>
            ) : !shown.length && !query && <p class="pb-su-empty">{empty}</p>}
            {catalog?.state === 'loading' && <p class="pb-su-empty" role="status">Reading Spec Kit's catalogs…</p>}
            {catalog?.failed && (
                <p class="pb-su-empty">
                    A catalog can't be reached, so there may be more to add than this shows.{' '}
                    <button type="button" class="builder-link" onClick={onRetry}>Retry</button>
                </p>
            )}
            {available.length > 0 && (
                <>
                    <button type="button" class="pb-su-label pb-su-fold" aria-expanded={!folded || Boolean(query)}
                        onClick={() => setFolded(!folded)}>{`Available · ${available.length}`}</button>
                    {(!folded || query) && <ul class="pb-su-rows">{available.map(item => row(item, 'available'))}</ul>}
                </>
            )}
            {listed.length > 0 && (
                <>
                    <h3 class="pb-su-label pb-su-group">{`Community · ${listed.length}`}</h3>
                    <p class="pb-su-empty">{`Spec Kit shows these ${noun} and does not add them by name. Read the repository first.`}</p>
                    <ul class="pb-su-rows">{listed.slice(0, page).map(item => row(item, 'listed'))}</ul>
                    {listed.length > page && (
                        <button type="button" class="pb-pop-button pb-ss-registry" onClick={() => setLimit(page + PAGE)}>
                            {`Show ${Math.min(PAGE, listed.length - page)} more`}
                        </button>
                    )}
                </>
            )}
        </div>
    );
}
