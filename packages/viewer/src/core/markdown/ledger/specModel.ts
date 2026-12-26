/**
 * Ledger spec model: plain data parsed from a spec.md plus the cross-references
 * derived from it. Nothing here builds HTML.
 */

export interface SpecScenarioStep {
    kw: 'given' | 'when' | 'then' | 'and' | 'but' | '';
    text: string;
}

export interface SpecStory {
    n: number;
    id: string;
    title: string;
    /** 0 when the heading gives none. */
    priority: number;
    desc: string;
    why: string;
    test: string;
    scenarios: string[];
    raw: string;
}

export interface SpecItem {
    id: string;
    text: string;
}

export interface SpecEdge {
    /** Empty when the document gives none. */
    id: string;
    trigger: string;
    outcome: string;
}

export interface SpecAssumption {
    /** Empty when the document gives none. */
    id: string;
    text: string;
    confirmed: boolean;
    question?: string;
}

export interface SpecEntity {
    name: string;
    desc: string;
}

export interface SpecClarification {
    n: number;
    q: string;
    a?: string;
}

export interface SpecClarSession {
    date: string;
    items: SpecClarification[];
}

export interface SpecModel {
    title: string;
    branch: string;
    created: string;
    status: string;
    input: string;
    stories: SpecStory[];
    reqs: SpecItem[];
    criteria: SpecItem[];
    edges: SpecEdge[];
    assumptions: SpecAssumption[];
    entities: SpecEntity[];
    sessions: SpecClarSession[];
}

export interface SpecTask {
    id: string;
    done: boolean;
    story: number | null;
    refs: string[];
}

export function emptyModel(): SpecModel {
    return { title: '', branch: '', created: '', status: '', input: '', stories: [], reqs: [], criteria: [], edges: [], assumptions: [], entities: [], sessions: [] };
}

const REF_ID = /\b(?:FR|NFR|SC)-\d+[a-z]?\b/g;

export function idsIn(text: string): string[] {
    return Array.from(new Set(text.match(REF_ID) ?? []));
}

/** Tasks from a tasks.md: id, done flag, `[US2]` story marker and the requirement ids the line names. */
export function parseTasks(markdown: string): SpecTask[] {
    const tasks: SpecTask[] = [];
    for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
        const m = line.match(/^\s*-\s+\[([ xX])\]\s+\**(T\d+)\**\s*(.*)$/);
        if (!m) continue;
        const us = m[3]!.match(/\[US(\d+)\]/i);
        tasks.push({ id: m[2]!, done: m[1]!.toLowerCase() === 'x', story: us ? Number(us[1]) : null, refs: idsIn(m[3]!) });
    }
    return tasks;
}

export function taskRange(tasks: SpecTask[]): string {
    const ids = tasks.map((t) => t.id).sort();
    if (ids.length <= 2) return ids.join(', ');
    return `${ids[0]} – ${ids[ids.length - 1]}`;
}

/** Split a scenario sentence into Given / When / Then / And steps. */
export function splitScenario(line: string): SpecScenarioStep[] {
    const text = line.replace(/\s+/g, ' ').trim();
    const kws = 'Given|When|Then|And|But';
    // A bold keyword anywhere, or a capitalised one at the start or after a comma/semicolon; never a lowercase word inside a clause.
    const marker = new RegExp(`(?:^|[,;]\\s+|\\s+)\\*\\*(${kws})\\*\\*:?\\s*|(?:^|[,;]\\s+)(${kws})\\s+`, 'gi');
    const hits: { kw: string; start: number; end: number }[] = [];
    const hasBold = /\*\*(?:Given|When|Then)\*\*/i.test(text);
    for (let m = marker.exec(text); m; m = marker.exec(text)) {
        const bold = m[1] !== undefined;
        const word = (m[1] ?? m[2])!;
        const lower = word[0] !== word[0]!.toUpperCase();
        const wordOk = !hasBold && (/^(?:when|then)$/i.test(word) || (/^(?:and|but)$/i.test(word) && hits.length >= 2));
        if (!bold && lower && !wordOk) { marker.lastIndex = m.index + 1; continue; }
        hits.push({ kw: word.toLowerCase(), start: m.index, end: marker.lastIndex });
    }
    if (hits.length === 0 || hits[0]!.start !== 0) return [{ kw: '', text }];
    return hits.map((h, i) => ({
        kw: h.kw as SpecScenarioStep['kw'],
        text: text.slice(h.end, i + 1 < hits.length ? hits[i + 1]!.start : undefined).replace(/[,;\s]+$/, '').replace(/\*\*/g, '').trim(),
    }));
}

/** The story with a scenario that names the edge case by its id. */
export function scenarioFor(edge: SpecEdge, stories: SpecStory[]): SpecStory | undefined {
    if (!edge.id) return undefined;
    const named = new RegExp(`\\b${edge.id}\\b`);
    return stories.find((s) => s.scenarios.some((text) => named.test(text)));
}

const SPEC_SECTION = /^##[ \t]+(?:User Scenarios|Clarifications|(?:Functional )?Requirements)\b/i;

const OWN_LABEL = /^\*\*(?:Feature Branch|Created|Updated|Last Updated|Date|Status|Version|Priority|Author|Owner|Source|Ticket|Issue|Epic|Related|Part of|Needs)(?::\*\*|\*\*:)/i;
const CLOSING_QUOTE = /["”](?:\s*\([^)]*\))?\s*$/;

/** The lines from `at` up to the next section or header label, whichever comes first; what a code block holds is neither. */
function inputBlock(lines: string[], at: number): number {
    let end = at;
    let fence = false;
    for (let i = at + 1; i < lines.length; i++) {
        const line = lines[i]!;
        const mark = /^\s*(?:```|~~~)/.test(line);
        if (!fence && !mark && (/^#{1,2}[ \t]|^-{3,}\s*$/.test(line) || OWN_LABEL.test(line))) break;
        if (mark) fence = !fence;
        if (line.trim()) end = i;
    }
    return end;
}

const PREFIX = /^User description:\s*/i;

/** Whether quotes wrap the input. In `"Cancel" sits before "Save"` the first one closes right after a word, so they belong to the text. */
function isWrapped(value: string): boolean {
    const text = value.replace(PREFIX, '');
    return /^["“]/.test(text) && (text !== value || !/^["“][^"”\n]*[^\s(]["”][ \t]*[^\s(]/.test(text));
}

/** The input without the template's `User description: "…"` around it. */
export function unwrapInput(input: string): string {
    const text = input.replace(PREFIX, '');
    return (isWrapped(input) ? text.replace(/^["“](.*)["”]$/s, '$1') : text).trim();
}

/** The last line of the input that opens on line `at`: where its quote closes, or the end of the header when it has no closed quote. */
export function inputEnd(lines: string[], at: number, value: string): number {
    const end = inputBlock(lines, at);
    if (!isWrapped(value)) return end;
    // Quotes inside the text make the first closing one a guess, so the last one that ends a line and leaves none open closes it.
    const closes = (i: number) => CLOSING_QUOTE.test(lines[i]!) && (lines.slice(at, i + 1).join('').match(/["“”]/g)?.length ?? 0) % 2 === 0;
    for (let i = end; i > at; i--) if (closes(i)) return i;
    if (CLOSING_QUOTE.test(value.replace(PREFIX, '').slice(1))) return at;
    // A quoted request may hold headings of its own.
    for (let i = end + 1; i < lines.length && !SPEC_SECTION.test(lines[i]!) && !OWN_LABEL.test(lines[i]!); i++) if (closes(i)) return i;
    return end;
}

export function isSpecDocument(markdown: string): boolean {
    if (/^#[ \t]+.*checklist/im.test(markdown.slice(0, 400))) return false;
    if (/^##[ \t]+Phase\b/m.test(markdown)) return false;
    if (/^#[ \t]+Feature Specification\b/m.test(markdown)) return true;
    if (/^###[ \t]+User Story\s*\d+/m.test(markdown)) return true;
    return /^##[ \t]+(?:Functional )?Requirements\b/m.test(markdown) && /^-[ \t]+\*\*(?:FR|NFR)-\d+\*\*/m.test(markdown);
}
