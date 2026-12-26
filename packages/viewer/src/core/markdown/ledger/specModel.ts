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

/** The last line of a quoted input that opens on line `at`: the first one that closes the quote, or `at` itself when none does. */
export function inputEnd(lines: string[], at: number, value: string): number {
    const open = value.replace(/^User description:\s*/i, '')[0];
    if (open !== '"' && open !== '“') return at;
    const count = (text: string, mark: string) => text.split(mark).length - 1;
    let depth = 0;
    for (let i = at; i < lines.length && !SPEC_SECTION.test(lines[i]!); i++) {
        const text = i === at ? value : lines[i]!;
        depth += open === '"' ? count(text, '"') : count(text, '“') - count(text, '”');
        const closed = open === '"' ? depth % 2 === 0 : depth === 0;
        if (closed) return i;
    }
    return at;
}

export function isSpecDocument(markdown: string): boolean {
    if (/^#[ \t]+.*checklist/im.test(markdown.slice(0, 400))) return false;
    if (/^##[ \t]+Phase\b/m.test(markdown)) return false;
    if (/^#[ \t]+Feature Specification\b/m.test(markdown)) return true;
    if (/^###[ \t]+User Story\s*\d+/m.test(markdown)) return true;
    return /^##[ \t]+(?:Functional )?Requirements\b/m.test(markdown) && /^-[ \t]+\*\*(?:FR|NFR)-\d+\*\*/m.test(markdown);
}
