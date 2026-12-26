// One tab's list in Project setup: a search, then the rows. A row names what is installed and opens to say what it brings.
import { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { SetupItem } from '../../../src/protocol/setup';
import { Menu, MenuOption } from './Menu';

export interface RowAction {
    label: string;
    /** What a screen reader hears, when the label alone does not name the row. */
    says?: string;
    run: () => void;
}

export function SetupRow({ item, narrow, note, action, menu, initialOpen }: {
    item: SetupItem;
    narrow?: boolean;
    /** Said in place of a button, such as "On the board". */
    note?: string;
    action?: RowAction;
    menu?: Array<MenuOption & { run: () => void }>;
    initialOpen?: boolean;
}) {
    const [open, setOpen] = useState(Boolean(initialOpen));
    const line = item.problem ?? [
        narrow && item.version, !item.enabled && 'Off', item.facts || item.description,
    ].filter(Boolean).join(' · ');
    const more = Boolean(item.description || item.details.length);
    const text = (
        <>
            <span class="pb-su-name">
                <span class="pb-su-title">{item.name}</span>
                {!narrow && item.version && <span class="pb-mono pb-su-version">{item.version}</span>}
            </span>
            {line && <span class={`pb-su-facts${item.problem ? ' pb-su-facts--warn' : ''}`}>{line}</span>}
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
                    <button type="button" class="pb-pop-button" aria-label={action.says} onClick={action.run}>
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

export function SetupList({ items, noun, empty, row }: {
    items: SetupItem[];
    /** The kind in the plural: `extensions`. */
    noun: string;
    /** Said when nothing of this kind is installed. */
    empty: ComponentChildren;
    row: (item: SetupItem) => ComponentChildren;
}) {
    const [typed, setTyped] = useState('');
    const query = typed.trim();
    const shown = items.filter(item => matches(item, query));
    return (
        <div class="pb-su-list">
            <div class="pb-su-list-head">
                <h3 class="pb-su-label">{query ? noun : `Installed · ${items.length}`}</h3>
                {items.length > 0 && (
                    <input class="pb-input pb-su-search" type="search" value={typed}
                        placeholder={`Search ${noun}`} aria-label={`Search ${noun}`}
                        onInput={event => setTyped((event.target as HTMLInputElement).value)} />
                )}
            </div>
            {shown.length > 0 ? <ul class="pb-su-rows">{shown.map(row)}</ul>
                : query ? (
                    <p class="pb-su-empty">
                        {`Nothing matches "${query}". `}
                        <button type="button" class="builder-link" onClick={() => setTyped('')}>Clear search</button>
                    </p>
                ) : <p class="pb-su-empty">{empty}</p>}
        </div>
    );
}
