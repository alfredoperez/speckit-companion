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

/** Points right, and down while the button it sits in is open. */
function Arrow() {
    return (
        <svg class="pb-su-arrow" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor"
            stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M5.5 3.5L10 8L5.5 12.5" />
        </svg>
    );
}

/** What the opened row lists: who made it goes before its priority. */
function detailsOf({ author, details }: SetupItem): SetupItem['details'] {
    if (!author) { return details; }
    const [last, rest] = [details.filter(({ label }) => label === 'Priority'), details.filter(({ label }) => label !== 'Priority')];
    return [...rest, { label: 'Made by', value: author }, ...last];
}

export function SetupRow({ item, icon, narrow, note, status, action, menu, initialOpen }: {
    item: SetupItem;
    /** Its logo, before the name. */
    icon?: ComponentChildren;
    narrow?: boolean;
    /** Said in place of a button, such as "On the board". */
    note?: string;
    /** What a change on this row is doing, said in place of its description. */
    status?: { text: string; bad?: boolean };
    action?: RowAction;
    menu?: Array<MenuOption & { run: () => void }>;
    initialOpen?: boolean;
}) {
    const [open, setOpen] = useState(Boolean(initialOpen));
    const version = item.latest ? `${item.version} → ${item.latest}` : item.version;
    const covered = status?.text ?? item.problem;
    const line = covered ?? [
        narrow && version, !item.enabled && 'Off', item.description || item.facts,
    ].filter(Boolean).join(' · ');
    const details = detailsOf(item);
    // With nothing behind the arrow there is no arrow, so the line shows whole.
    const more = Boolean((covered && item.description) || details.length);
    const tone = status?.bad || (!status && item.problem) ? ' pb-su-line--warn' : covered || !more ? ' pb-su-line--whole' : '';
    const text = (
        <>
            {more ? <Arrow /> : <span class="pb-su-arrow" />}
            {icon}
            <span class="pb-su-words">
                <span class="pb-su-name">
                    <span class="pb-su-title">{item.name}</span>
                    {!narrow && version && <span class="pb-mono pb-su-version">{version}</span>}
                </span>
                {line && <span class={`pb-su-line${tone}`} role={status ? 'status' : undefined}>{line}</span>}
                {item.warning && !status && <span class="pb-su-line pb-su-line--warn">{item.warning}</span>}
            </span>
        </>
    );
    return (
        <li class={['pb-su-row', item.enabled ? '' : 'pb-su-row--off', open ? 'pb-su-row--open' : ''].filter(Boolean).join(' ')}>
            <div class="pb-su-main">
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
                {menu && menu.length > 0 ? (
                    <Menu class="pb-su-menu" trigger="⋯" caret={false} align="right" floating
                        label={`More for ${item.name}`} title="More" options={menu}
                        onPick={id => menu.find(option => option.id === id)?.run()} />
                ) : <span class="pb-su-menu-gap" />}
            </div>
            {open && more && (
                <div class="pb-su-more">
                    {covered && item.description && <p class="pb-su-description">{item.description}</p>}
                    {details.length > 0 && (
                        <dl class="pb-su-details">
                            {details.map(detail => (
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

const PAGE = 40;

export type SetupGroup = 'installed' | 'available' | 'listed';

/** A heading that folds its rows. A search holds it open. */
function Fold({ title, count, open, onToggle, trail }: {
    title: string; count: number; open: boolean; onToggle: () => void; trail?: string;
}) {
    return (
        <div class="pb-su-head-line">
            <h3 class="pb-su-heading">
                <button type="button" class="pb-su-fold" aria-expanded={open} onClick={onToggle}>
                    <Arrow />{title}<span class="pb-mono pb-su-count">{count}</span>
                </button>
            </h3>
            {trail && <span class="pb-su-empty">{trail}</span>}
        </div>
    );
}

export function SetupList({ items, catalog, noun, empty, trail, typed, onTyped, elsewhere, onRetry, row }: {
    items: SetupItem[];
    /** What can be added too; left out, the list is only what is installed. */
    catalog?: SetupCatalog;
    /** What the tab calls one of these, and many. */
    noun: { one: string; many: string };
    /** Said when nothing of this kind is installed. */
    empty: ComponentChildren;
    /** At the right of the Installed heading. */
    trail?: ComponentChildren;
    /** The search, kept by the window so it follows a person to another tab. */
    typed: string;
    onTyped: (typed: string) => void;
    /** Where else the search finds something, asked when it finds nothing here. */
    elsewhere: (query: string) => Array<{ label: string; go: () => void }>;
    /** Read the catalogs again. */
    onRetry?: () => void;
    row: (item: SetupItem, group: SetupGroup) => ComponentChildren;
}) {
    const [availableOpen, setAvailableOpen] = useState(true);
    const [listedOpen, setListedOpen] = useState(false);
    const [limit, setLimit] = useState(PAGE);
    const query = typed.trim();
    const shown = items.filter(item => matches(item, query));
    const available = (catalog?.available ?? []).filter(item => matches(item, query));
    const listed = (catalog?.listed ?? []).filter(item => matches(item, query));
    const none = query && !shown.length && !available.length && !listed.length;
    const others = none ? elsewhere(query) : [];
    return (
        <div class="pb-su-list">
            {(items.length > 0 || catalog) && (
                <label class="pb-su-find">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor"
                        stroke-width="1.5" stroke-linecap="round" aria-hidden="true" focusable="false">
                        <circle cx="6" cy="6" r="4.25" />
                        <path d="M9.5 9.5L12.5 12.5" />
                    </svg>
                    <input class="pb-su-search" type="search" value={typed}
                        placeholder={`Search ${noun.many}`} aria-label={`Search ${noun.many}`}
                        onInput={event => onTyped((event.target as HTMLInputElement).value)} />
                </label>
            )}
            {none && (
                <p class="pb-su-empty pb-su-none" role="status">
                    <span>{`No ${noun.one} matches "${query}".`}</span>
                    {others.map(({ label, go }) => <button key={label} type="button" class="builder-link" onClick={go}>{label}</button>)}
                    {!others.length && <button type="button" class="builder-link" onClick={() => onTyped('')}>Clear search</button>}
                </p>
            )}
            {(shown.length > 0 || !query) && (
                <section class="pb-su-group">
                    <div class="pb-su-head-line"><h3 class="pb-su-heading">Installed</h3>{trail}</div>
                    {shown.length > 0 ? <ul class="pb-su-rows">{shown.map(item => row(item, 'installed'))}</ul>
                        : <p class="pb-su-empty">{empty}</p>}
                </section>
            )}
            {catalog?.state === 'loading' && <p class="pb-su-empty" role="status">Reading Spec Kit's catalogs…</p>}
            {catalog?.failed && (
                <p class="pb-su-empty">
                    A catalog can't be reached, so there may be more to add than this shows.{' '}
                    <button type="button" class="builder-link" onClick={onRetry}>Retry</button>
                </p>
            )}
            {available.length > 0 && (
                <section class="pb-su-group">
                    <Fold title="Available" count={available.length} open={availableOpen || Boolean(query)}
                        onToggle={() => setAvailableOpen(!availableOpen)} />
                    {(availableOpen || query) && <ul class="pb-su-rows">{available.map(item => row(item, 'available'))}</ul>}
                </section>
            )}
            {listed.length > 0 && (
                <section class="pb-su-group">
                    <Fold title="Community" count={listed.length} open={listedOpen || Boolean(query)}
                        onToggle={() => setListedOpen(!listedOpen)} trail="Added from their own repository" />
                    {(listedOpen || query) && (
                        <>
                            <p class="pb-su-empty">{`Spec Kit shows these ${noun.many} and does not add them by name. Read the repository first.`}</p>
                            <ul class="pb-su-rows">{listed.slice(0, limit).map(item => row(item, 'listed'))}</ul>
                            {listed.length > limit && (
                                <button type="button" class="pb-pop-button pb-su-next" onClick={() => setLimit(limit + PAGE)}>
                                    {`Show ${Math.min(PAGE, listed.length - limit)} more`}
                                </button>
                            )}
                        </>
                    )}
                </section>
            )}
        </div>
    );
}
