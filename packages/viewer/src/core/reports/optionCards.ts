import { headerField } from './reportMeta';
import { statedValue } from './reportValues';
import { inline } from './reportInline';
import { SCALES, scaleWord } from './scale';

/** One line of an option: a labelled bullet, a plain bullet or a paragraph, with the bullets under it. */
interface Entry {
    term?: string;
    text: string;
    bullet: boolean;
    subs: string[];
}

interface Option {
    /** "Option A", when the heading numbers it. */
    label: string;
    name: string;
    entries: Entry[];
}

const FIELD = /^\*\*([^*]+?)(?::\*\*|\*\*\s*:)\s*(.*)$/;
const OTHER_BLOCK = /^\s*(?:#{1,6}\s|>|\||<!--|`{3}|~{3}|\d+[.)]\s|[-*_]{3,}\s*$)/;
const RECOMMENDED = '<span class="rp-pill">Recommended</span>';

const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const listHtml = (items: string[]): string => (items.length ? `<ul>${items.map(item => `<li>${inline(item)}</li>`).join('')}</ul>` : '');
const labelled = (label: string, html: string): string => `<div class="rp-option__part"><div class="rp-option__label">${inline(label)}</div>${html}</div>`;

/** The lines of one option, or nothing when they hold a block a card has no place for. */
function entriesOf(lines: string[]): Entry[] | undefined {
    const entries: Entry[] = [];
    let open = false;
    let indent = 0;
    for (const line of lines) {
        if (!line.trim()) {
            open = false;
            continue;
        }
        if (OTHER_BLOCK.test(line)) return undefined;
        const bullet = /^(\s*)[-*+]\s+(.*)$/.exec(line);
        const last = entries[entries.length - 1];
        if (bullet && !bullet[1]) {
            const field = FIELD.exec(bullet[2]!);
            entries.push({ term: field?.[1]!.trim(), text: (field ? field[2]! : bullet[2]!).trim(), bullet: true, subs: [] });
        } else if (bullet) {
            if (!last?.bullet || (last.subs.length && bullet[1]!.length !== indent)) return undefined;
            indent = bullet[1]!.length;
            last.subs.push(bullet[2]!.trim());
        } else if (open && last && !FIELD.test(line.trim())) {
            if (last.subs.length) last.subs[last.subs.length - 1] += ` ${line.trim()}`;
            else last.text = `${last.text} ${line.trim()}`.trim();
        } else {
            const field = FIELD.exec(line.trim());
            entries.push({ term: field?.[1]!.trim(), text: (field ? field[2]! : line).trim(), bullet: false, subs: [] });
        }
        open = true;
    }
    return entries;
}

/** Where a sentence opens with this label. Inside a sentence it is only a word. */
const labelAt = (label: string): RegExp => new RegExp(`(?:^|(?<=[.;]\\s))${label}:\\s*`, 'i');
const SACRIFICES = labelAt('sacrifices');
const TRADE_OFF = labelAt('trade-off');

/** "Wins: a. Sacrifices: b." on one line or as two bullets, split at its two labels. */
function sidesOf({ text, subs }: Entry): [string, string] | undefined {
    if (subs.length && (text || subs.length !== 2)) return undefined;
    const said = [text, ...subs].join(' ').trim();
    const wins = /^wins:\s*/i.exec(said);
    const sacrifices = SACRIFICES.exec(said);
    if (!wins || !sacrifices) return undefined;
    return [said.slice(wins[0].length, sacrifices.index).trim().replace(/;$/, ''), said.slice(sacrifices.index + sacrifices[0].length)];
}

function entryHtml(entry: Entry): string {
    const { term, text, subs } = entry;
    const label = term?.toLowerCase();
    if (label === 'appetite' && text) {
        const { html, rest } = scaleWord('appetite', text);
        return `<div class="rp-option__size">${html}${rest ? ` <span>${inline(rest)}</span>` : ''}</div>${listHtml(subs)}`;
    }
    const sides = label === 'trade-offs' ? sidesOf(entry) : undefined;
    if (sides) {
        const [wins, sacrifices] = sides.map(side => `<p>${inline(capitalised(side))}</p>`);
        return `<div class="rp-option__sides">${labelled('Wins', wins!)}${labelled('Sacrifices', sacrifices!)}</div>`;
    }
    const said = `${text ? `<p>${inline(term && label !== 'sketch' ? capitalised(text) : text)}</p>` : ''}${listHtml(subs)}`;
    return term && label !== 'sketch' ? labelled(term, said) : said;
}

function bodyHtml(entries: Entry[]): string {
    const parts: string[] = [];
    for (let i = 0; i < entries.length; i++) {
        const plain: string[] = [];
        for (let entry = entries[i]; entry && entry.bullet && !entry.term && !entry.subs.length; entry = entries[++i]) plain.push(entry.text);
        parts.push(listHtml(plain));
        if (entries[i]) parts.push(entryHtml(entries[i]!));
    }
    return parts.join('');
}

const cardHtml = (title: string, body: string, pill = ''): string => `<div class="rp-option"><h3>${title}${pill}</h3>${body}</div>`;

/** Whether the header names this option: "B", "Option B — name" or the option's own name. */
function isRecommended({ label, name }: Option, recommended: string): boolean {
    const letter = label.replace(/^option\s+/i, '').toLowerCase();
    const named = /^(option\s+)?([a-z]|\d+)(?=\s*$|\s*[.:(—–]|\s+-\s|(\s))/i.exec(recommended);
    if (letter && named && named[2]!.toLowerCase() === letter) return named[3] === undefined || (!!named[1] && !/^\s+(?:(?:or|and|then|plus)\b|[+&])/i.test(recommended.slice(named[0].length)));
    return !!name && recommended.toLowerCase() === name.toLowerCase();
}

/** An idea's options: one strip to compare them, then a card for each. Nothing when a card would lose something the section holds. */
export function conceptOptionsHtml(body: string, markdown: string): { body: string; count: number } | undefined {
    const lines = body.split('\n');
    const starts = lines.flatMap((line, index) => (/^###\s+\S/.test(line) ? [index] : []));
    if (!starts.length || /^\s*(?:`{3}|~{3})/m.test(body)) return undefined;
    const options: Option[] = [];
    for (const [index, start] of starts.entries()) {
        const heading = lines[start]!.replace(/^###\s+/, '').trim();
        const entries = entriesOf(lines.slice(start + 1, starts[index + 1]));
        if (!entries) return undefined;
        const numbered = /^(option\s+(?:[a-z]|\d+))(?:\s*[—–:.]\s*|\s+-\s+|$)(.*)$/i.exec(heading);
        options.push(numbered ? { label: numbered[1]!, name: numbered[2]!, entries } : { label: '', name: heading, entries });
    }
    // A heading without a number among numbered ones is not an option.
    if (options.some(option => option.label) && options.some(option => !option.label)) return undefined;

    const recommended = headerField(markdown, 'recommended option') ?? '';
    const marked = options.filter(option => isRecommended(option, recommended));
    const pill = (option: Option): string => (marked.length === 1 && marked[0] === option ? RECOMMENDED : '');
    const strip = options.length < 2 ? '' : `<ul class="rp-compare">${options.map(option => {
        const appetite = option.entries.find(entry => entry.term?.toLowerCase() === 'appetite')?.text;
        const size = statedValue(SCALES.appetite.values, appetite) ? scaleWord('appetite', appetite ?? '').html : '';
        return `<li><span class="rp-option__label">${inline(option.label)}</span>${pill(option)}<strong>${inline(option.name)}</strong>${size}</li>`;
    }).join('')}</ul>`;
    const cards = options.map(option => {
        const letter = option.label.replace(/^option\s+/i, '');
        return cardHtml(inline(option.name ? [letter, option.name].filter(Boolean).join(' · ') : option.label), bodyHtml(option.entries), pill(option));
    });
    return { body: [...lines.slice(0, starts[0]), '', `<div>${strip}${cards.join('')}</div>`].join('\n'), count: options.length };
}

/** An assessment's preferred change and its alternatives as cards. The rest of the section stays as written. */
export function remediationHtml(body: string): string | undefined {
    const lines = body.split('\n');
    const preferred = lines.findIndex(line => /^\*\*preferred(?::\*\*|\*\*\s*:)\s*\S/i.test(line));
    const next = lines.findIndex((line, index) => index > preferred && /^\*\*[^*]+(?::\*\*|\*\*\s*:)/.test(line));
    if (preferred < 0 || next < 0 || !/^\*\*alternatives?(?::\*\*|\*\*\s*:)\s*$/i.test(lines[next]!)) return undefined;
    // A wrapped line may start at the margin: only a new label, or text after a blank line, ends the list.
    let end = lines.findIndex((line, index) => index > next && !!line.trim() && !/^(?:[-*+]\s|\s)/.test(line) && (FIELD.test(line) || (index > next + 1 && !lines[index - 1]!.trim())));
    if (end < 0) end = lines.length;
    const chosen = entriesOf(lines.slice(preferred, next));
    const others = entriesOf(lines.slice(next + 1, end));
    if (!chosen || !others?.length || others.some(entry => !entry.bullet)) return undefined;

    chosen[0]!.term = undefined;
    const cards = others.map(({ term, text, subs }) => {
        const cost = TRADE_OFF.exec(text);
        const said = cost ? text.slice(0, cost.index).trim() : text;
        const parts = [(term || said) && `<p>${term ? `<strong>${inline(term)}</strong>: ` : ''}${inline(said)}</p>`, listHtml(subs)];
        if (cost) parts.push(labelled('Trade-off', `<p>${inline(capitalised(text.slice(cost.index + cost[0].length)))}</p>`));
        return cardHtml('Alternative', parts.join(''));
    });
    return [...lines.slice(0, preferred), '', `<div>${cardHtml('Preferred', bodyHtml(chosen))}${cards.join('')}</div>`, '', ...lines.slice(end)].join('\n');
}
