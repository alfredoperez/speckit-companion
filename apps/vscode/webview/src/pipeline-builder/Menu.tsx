/**
 * A menu that belongs to this panel.
 *
 * Two pickers were native `<select>`s — "+ node" on a phase, and "Replace…" on a
 * node. Everything around them is drawn by this panel; a native select is drawn
 * by the operating system, so those two controls arrived in a different visual
 * language, with a blue system highlight and a popup nothing here can style. In
 * a board this dense they read as somebody else's UI dropped into ours.
 *
 * The panel already had the answer: the workflow switcher in the header is a
 * button and a list. This is that, extracted, so both pickers use it.
 *
 * A `<select>` also flattened every option to one line, which is why the add-on
 * marker arrived as "review-gaps — add-on" glued to the name. An option here has
 * a label and a note, and the note gets its own line.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface MenuOption {
    id: string;
    label: string;
    /** A second line — what this option does, or what kind of thing it is. */
    note?: string;
    /**
     * Offered, and impossible here. Shown rather than omitted so the note can
     * say why — "one node here, so there is nothing to split off" teaches that
     * a phase can be split at the same moment it explains why this one cannot.
     * An omitted row teaches nothing.
     */
    disabled?: boolean;
    /** A heading drawn above the first option of each new group, with a rule. */
    group?: string;
    /** Starts a ruled section without a heading. */
    rule?: boolean;
    /** The one in force among several: read as a checked radio item, drawn with a check. */
    checked?: boolean;
    /** A quiet word at the row's end, such as "built". */
    trail?: string;
    /** The quiet word says something is still to do. */
    waiting?: boolean;
    /** A name that is a file stem, set in the mono face. */
    mono?: boolean;
    /** The row opens something further, drawn with a chevron. */
    more?: boolean;
}

interface Props {
    /** What the closed control shows. A word, or a drawn mark. */
    trigger: preact.ComponentChildren;
    /** What a screen reader says when the trigger is a mark rather than a word. */
    label?: string;
    /** A mark that is already an affordance does not need a caret beside it. */
    caret?: boolean;
    /** Which edge the list hangs from, for a trigger near the right of a lane. */
    align?: 'left' | 'right';
    title: string;
    options: MenuOption[];
    onPick: (id: string) => void;
    /** A person opened it, so what it lists can be read again. */
    onOpen?: () => void;
    /** Styling hook, so a phase tool and an inspector action can differ. */
    class?: string;
    /** Shown, and inert, when there is nothing to offer. */
    disabled?: boolean;
    disabledTitle?: string;
    /**
     * Render it already open.
     *
     * For a story and a documentation capture: an open menu is a state worth
     * reviewing and worth a screenshot, and driving it there with a click means
     * the shot depends on a `play` function having run.
     */
    defaultOpen?: boolean;
    /** Hang the list from the viewport on the side with room, for a trigger inside a pane that clips. */
    floating?: boolean;
    /** A quiet line above the options naming what they act on. */
    heading?: string;
}

/** How far a floating list keeps from the trigger, and from the panel's edges. */
const GAP = 4;
const EDGE = 8;

/** Below the trigger when the list fits there, else the roomier side, capped so it scrolls. */
export function placeFloating(
    list: HTMLElement, trigger: HTMLElement, align: 'left' | 'right',
): void {
    const width = document.documentElement.clientWidth || window.innerWidth;
    const height = document.documentElement.clientHeight || window.innerHeight;
    const at = trigger.getBoundingClientRect();
    const below = height - at.bottom - GAP - EDGE;
    const above = at.top - GAP - EDGE;
    const down = below >= list.scrollHeight || below >= above;

    list.style.maxWidth = `${width - EDGE * 2}px`;
    list.style.minWidth = `${Math.min(220, width - EDGE * 2)}px`;
    list.style.maxHeight = `${Math.max(down ? below : above, 0)}px`;
    // Measured from wherever `fixed` puts 0,0, since a contained ancestor can move it.
    list.style.left = '0px';
    list.style.top = '0px';
    list.style.right = 'auto';
    list.style.bottom = 'auto';
    const origin = list.getBoundingClientRect();

    const hang = align === 'right' ? at.right - origin.width : at.left;
    const left = Math.max(EDGE, Math.min(hang, width - EDGE - origin.width));
    const top = down ? at.bottom + GAP : at.top - GAP - origin.height;
    list.style.left = `${left - origin.left}px`;
    list.style.top = `${top - origin.top}px`;
    list.dataset.side = down ? 'below' : 'above';
}

/** Whether a clipping or scrolling ancestor has scrolled the element fully out of its view. */
function clippedAway(element: HTMLElement): boolean {
    const box = element.getBoundingClientRect();
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (!/auto|scroll|hidden|clip/.test(`${style.overflowX} ${style.overflowY}`)) { continue; }
        const view = parent.getBoundingClientRect();
        if (box.bottom <= view.top || box.top >= view.bottom
            || box.right <= view.left || box.left >= view.right) { return true; }
    }
    return false;
}

/** Down while closed, up while open. */
export function Caret({ open, class: name }: { open: boolean; class: string }) {
    return (
        <svg class={name} width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor"
            stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"
            aria-hidden="true" focusable="false">
            <path d={open ? 'M3.5 9L7 5.5L10.5 9' : 'M3.5 5.5L7 9L10.5 5.5'} />
        </svg>
    );
}

export function Menu({
    trigger, title, options, onPick, onOpen, disabled, disabledTitle, defaultOpen,
    label, caret = true, align = 'left', floating = false, heading, ...rest
}: Props) {
    const [open, setOpen] = useState(Boolean(defaultOpen));
    const root = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLUListElement>(null);
    const button = useRef<HTMLButtonElement>(null);
    // Whether a person opened it. A story that renders one open is a picture of
    // a menu, and a picture should not take the focus off the page.
    const byHand = useRef(false);

    const items = () => Array.from(
        list.current?.querySelectorAll<HTMLButtonElement>('.pb-menu-option') ?? []);

    const show = () => {
        byHand.current = true;
        setOpen(true);
        onOpen?.();
    };

    /** Close, and give the keyboard back where it came from. */
    const shut = () => {
        setOpen(false);
        button.current?.focus();
    };

    // The keyboard lands on the first entry, the way every other menu behaves.
    // Without it opening this from the keyboard left focus on the trigger, with
    // the only way into the list being a Tab through it.
    // Nothing to land on when every row is inert: the fallback drew an accent
    // ring on the first one, which reads as a selection on a list that offers
    // no selection. The keyboard still reaches the rows by Tab.
    useEffect(() => {
        if (!open || !byHand.current) { return; }
        items().find(item => item.getAttribute('aria-disabled') !== 'true')?.focus();
    }, [open]);

    useLayoutEffect(() => {
        if (!open || !floating) { return undefined; }
        const place = (event?: Event) => {
            if (!list.current || !button.current) { return; }
            if (event?.type === 'scroll' && list.current.contains(event.target as Node)) { return; }
            if (event?.type === 'scroll' && clippedAway(button.current)) {
                setOpen(false);
                return;
            }
            placeFloating(list.current, button.current, align);
        };
        place();
        window.addEventListener('resize', place);
        document.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            document.removeEventListener('scroll', place, true);
        };
    }, [open, floating, align]);

    // A menu that stays open after you look away is a menu you have to dismiss.
    useEffect(() => {
        if (!open) { return undefined; }
        const away = (event: Event) => {
            if (!root.current?.contains(event.target as Node)) { setOpen(false); }
        };
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') { shut(); }
        };
        document.addEventListener('mousedown', away);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('mousedown', away);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);

    /**
     * Arrows walk the list, Home and End jump to its ends.
     *
     * A Map rather than an object literal: an object's prototype answers to
     * `toString` and `constructor`, so a key named either would look up a
     * truthy function and be called as an index.
     */
    const steer = (event: KeyboardEvent) => {
        const entries = items();
        if (entries.length === 0) { return; }
        const at = entries.indexOf(document.activeElement as HTMLButtonElement);
        const to = new Map<string, number>([
            ['ArrowDown', (at + 1) % entries.length],
            ['ArrowUp', (at <= 0 ? entries.length : at) - 1],
            ['Home', 0],
            ['End', entries.length - 1],
        ]).get(event.key);
        if (to === undefined) { return; }
        event.preventDefault();
        entries[to].focus();
    };

    if (disabled || options.length === 0) {
        return (
            <span class={`pb-menu-trigger pb-menu-trigger--inert ${rest.class ?? ''}`}
                title={disabledTitle ?? title} aria-label={label}>
                {trigger}
            </span>
        );
    }

    return (
        <div class="pb-menu" ref={root}>
            {/* `type="button"`, here and on every option: a button inside a
                form submits it by default, and this menu is used inside the
                hook form. Picking "after" from Runs was attaching the hook. */}
            <button type="button" class={`pb-menu-trigger ${rest.class ?? ''}`}
                title={title} ref={button}
                aria-label={label} aria-expanded={open} aria-haspopup="menu"
                onClick={() => (open ? setOpen(false) : show())}
                onKeyDown={(event: KeyboardEvent) => {
                    if (event.key !== 'ArrowDown' || open) { return; }
                    event.preventDefault();
                    show();
                }}>
                {trigger}
                {caret && <Caret class="pb-menu-caret" open={open} />}
            </button>
            {open && (
                <ul class={`pb-menu-list${align === 'right' ? ' pb-menu-list--right' : ''}${
                    floating ? ' pb-menu-list--floating' : ''}`}
                    role="menu" aria-label={title} ref={list} onKeyDown={steer}>
                    {heading && <li role="presentation" class="pb-menu-heading">{heading}</li>}
                    {options.flatMap((option, index) => {
                        const before = options[index - 1];
                        const opensGroup = option.group && option.group !== before?.group;
                        const ruled = index > 0 && (opensGroup || option.rule);
                        const radio = option.checked !== undefined;
                        const rich = radio || option.trail || option.more;
                        return [
                            ruled && <li key={`${option.id}-rule`} role="separator" class="pb-menu-rule" />,
                            opensGroup && (
                                <li key={`${option.id}-group`} role="presentation"
                                    class="pb-menu-heading pb-menu-group">{option.group}</li>
                            ),
                            <li key={option.id} role="none">
                                {/* `aria-disabled` rather than the native attribute,
                                    which would take the row out of the focus order
                                    and take its note with it. */}
                                <button type="button" role={radio ? 'menuitemradio' : 'menuitem'}
                                    class={`pb-menu-option${
                                        option.disabled ? ' pb-menu-option--inert' : ''}${
                                        rich ? ' pb-menu-option--rich' : ''}${
                                        option.checked ? ' pb-menu-option--on' : ''}`}
                                    aria-checked={radio ? option.checked : undefined}
                                    aria-disabled={option.disabled ? 'true' : undefined}
                                    onClick={() => {
                                        if (option.disabled) { return; }
                                        shut();
                                        onPick(option.id);
                                    }}>
                                    <span class="pb-menu-label-wrap">
                                        <span class={`pb-menu-label${option.mono ? ' pb-menu-label--mono' : ''}`}>
                                            {option.label}
                                        </span>
                                        {option.note && (
                                            <span class="pb-menu-note">{option.note}</span>
                                        )}
                                    </span>
                                    {option.trail && (
                                        <span class={`pb-menu-trail${option.waiting ? ' pb-menu-trail--waiting' : ''}`}>
                                            {option.trail}
                                        </span>
                                    )}
                                    {option.checked && (
                                        <svg class="pb-menu-check" width="14" height="14" viewBox="0 0 14 14"
                                            fill="none" stroke="currentColor" stroke-width="1.5"
                                            stroke-linecap="round" stroke-linejoin="round"
                                            aria-hidden="true" focusable="false">
                                            <path d="M2.5 7.5L5.5 10.5L11.5 3.5" />
                                        </svg>
                                    )}
                                    {option.more && (
                                        <svg class="pb-menu-chevron" width="14" height="14" viewBox="0 0 14 14"
                                            fill="none" stroke="currentColor" stroke-width="1.5"
                                            stroke-linecap="round" stroke-linejoin="round"
                                            aria-hidden="true" focusable="false">
                                            <path d="M5.5 3.5L9 7L5.5 10.5" />
                                        </svg>
                                    )}
                                </button>
                            </li>,
                        ];
                    })}
                </ul>
            )}
        </div>
    );
}
