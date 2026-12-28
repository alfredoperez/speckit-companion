/**
 * Ledger primitives: small HTML-string builders shared by every Ledger
 * component. All repository text goes through escapeHtml; attributes are
 * restricted to values these functions build themselves.
 */

import { escapeHtml } from '../inline';

export type Family = 'story' | 'req' | 'decision' | 'task' | 'data' | 'guard';
export type Status = 'done' | 'running' | 'warn' | 'fail' | 'todo' | 'neutral';

const FAMILY_ICON: Record<Family, string> = {
    story: 'person',
    req: 'checklist',
    decision: 'law',
    task: 'tasklist',
    data: 'database',
    guard: 'shield',
};

const ID_PATTERN = /^[A-Z]{1,4}-?\d{1,4}[a-zA-Z]?$/;

export function familyClass(family: Family): string {
    return `lg-fam-${family}`;
}

// Comment icon SVG for line action buttons
export const COMMENT_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M14 6h8m-4-4v8M6.099 19.5q-1.949-.192-2.927-1.172C2 17.157 2 15.271 2 11.5V11c0-3.771 0-5.657 1.172-6.828S6.229 3 10 3h1.5m-5 15c-.205 1.002-1.122 3.166-.184 3.865c.49.357 1.271-.024 2.834-.786c1.096-.535 2.206-1.148 3.405-1.424c.438-.1.885-.143 1.445-.155c3.771 0 5.657 0 6.828-1.172C21.947 17.21 21.998 15.44 22 12M8 14h6M8 9h3"/></svg>`;

export function codicon(name: string): string {
    return `<span class="codicon codicon-${name.replace(/[^a-z0-9-]/g, '')}" aria-hidden="true"></span>`;
}

export function eyebrow(family: Family, label: string, count?: string | number): string {
    const tail = count === undefined ? '' : ` <span class="lg-eyebrow-count">${escapeHtml(String(count))}</span>`;
    return `<span class="lg-eyebrow ${familyClass(family)}">${codicon(FAMILY_ICON[family])}${escapeHtml(label)}${tail}</span>`;
}

/** A main section's heading: its text, then its count as a light numeral, then a small tail when there is news. */
export function sectionHeading(label: string, count?: number, tail = ''): string {
    const number = count === undefined ? '' : ` <span class="lg-heading-count">${count}</span>`;
    const news = tail ? ` <span class="lg-heading-tail">· ${escapeHtml(tail)}</span>` : '';
    return `<h2 class="lg-heading">${escapeHtml(label)}${number}${news}</h2>`;
}

/** A section whose heading has a count: it folds, and starts open. */
export function foldSection(heading: string, body: string): string {
    return `<details open><summary>${heading}</summary>${body}</details>`;
}

/** How wide an id is, in characters: as text, and inside its chip. */
export const textChars = (id: string): number => id.length;
export const chipChars = (id: string): number => id.length + 1.5;

/** Style attribute (leading space included) that fits a list's id column to its widest id. */
export function idColumn(...chars: number[]): string {
    return ` style="--sk-ledger-lane-id:${Math.max(1, ...chars) / 2}em"`;
}

/** A tail is news only when it covers some rows and not all: "1 withdrawn", never "0 withdrawn" or "5 unconfirmed" of 5. */
export function partOf(n: number, total: number, words: string): string {
    return n > 0 && n < total ? words : '';
}

/** `US1` and `US-1` share one anchor; every other id keeps its own shape. */
export function slugForId(id: string): string {
    const slug = id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^us-?(\d)/, 'us-$1');
    return `ref-${slug}`;
}

export interface RefAnchorOptions {
    family?: Family;
    status?: Status;
    /** Short name the hover card shows above the text, e.g. "Requirement". */
    label?: string;
}

/** Attribute string (no leading space) that makes a row the target of an id chip. Every value is escaped. */
export function refAnchor(id: string, opts: RefAnchorOptions = {}): string {
    const attr = (name: string, value: string | undefined) => (value ? ` ${name}="${escapeHtml(value)}"` : '');
    return `id="${slugForId(id)}" data-ref-target="${escapeHtml(id)}"${attr('data-family', opts.family)}${attr('data-status', opts.status)}${attr('data-label', opts.label)}`;
}

export interface IdChipOptions {
    /** A document the id lives in ("research" for `research.md R12`); the click switches to it. */
    doc?: string;
    status?: Status;
    title?: string;
}

/** A neutral id chip. Ids are anchors to `#ref-<id>`; the hover card and Back pill attach by `data-ref`. */
export function idChip(id: string, opts: IdChipOptions = {}): string {
    const safe = escapeHtml(id);
    if (!ID_PATTERN.test(id)) return safe;
    const dot = opts.status ? statusDot(opts.status) : '';
    const title = opts.title ? ` title="${escapeHtml(opts.title).replace(/"/g, '&quot;')}"` : '';
    const doc = opts.doc && /^[a-z][a-z-]*$/.test(opts.doc) ? opts.doc : '';
    const docAttr = doc ? ` data-doc="${doc}"` : '';
    const label = doc ? `${doc}.md ${safe}` : safe;
    return `<a class="lg-chip" href="#${slugForId(id)}" data-ref="${safe}"${docAttr}${title}>${dot}${label}</a>`;
}

export function fileChip(path: string): string {
    const safe = escapeHtml(path);
    const name = escapeHtml(path.split('/').pop() ?? path);
    return `<span class="lg-chip lg-file" data-file="${safe.replace(/"/g, '&quot;')}">${codicon('file')}${name}</span>`;
}

export function statusDot(status: Status): string {
    return `<span class="lg-dot lg-dot--${status}" aria-hidden="true"></span>`;
}

const bars = (on: number, of: number): string => Array.from({ length: of }, (_, n) => `<i${n < on ? ' class="on"' : ''}></i>`).join('');

/** A size as `on` of `of` bars, for a mark whose word stands beside it. */
export function levelBars(on: number, of: number, alarm = false): string {
    return `<span class="lg-bars${alarm ? ' lg-bars--alarm' : ''}" aria-hidden="true">${bars(on, of)}</span>`;
}

/** P1 = three bars on, P3 = one. Neutral ink only. */
export function priorityMark(priority: number): string {
    return `<span class="lg-priority" aria-label="Priority ${priority}">${bars(Math.max(1, 4 - priority), 3)}<span>P${priority}</span></span>`;
}
