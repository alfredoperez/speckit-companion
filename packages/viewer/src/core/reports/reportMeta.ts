import { parseInline } from '../markdown/inline';
import { plainWord, scaleWord, type ScaleName } from './scale';

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})(?![\d])/;
const PLACEHOLDER = '[NEEDS CLARIFICATION';
const FIELD = /^\s*[-*]\s+\*\*([^*]+)\*\*\s*:(.*)$/;

/** "Oct 1, 2026" for anything that parses as a date, at noon UTC so the day never shifts. */
export function formatReportDate(raw: string | undefined): string | undefined {
    if (!raw) return undefined;
    const value = raw.trim();
    // `new Date` reads "3" and "Option 2" as dates. A date names its year.
    if (!/\b\d{4}\b/.test(value)) return undefined;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return undefined;
    const iso = ISO_DAY.exec(value);
    const noon = iso
        ? Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12)
        : Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 12);
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(noon);
}

/** The labels drawn as a mark and a word, and the noun a bare size needs beside it. */
const MARKS: Array<{ label: RegExp; scale: ScaleName; kind?: RegExp; noun?: string }> = [
    { label: /^verdict$/, scale: 'ideaVerdict', kind: /^decision$/ },
    { label: /^verdict$/, scale: 'bugVerdict' },
    { label: /^severity$/, scale: 'severity', noun: ' severity' },
    { label: /^status$/, scale: 'fixStatus' },
    { label: /^result$/, scale: 'testResult' },
    { label: /^(evidence|overall) confidence\b/, scale: 'confidence', noun: ' confidence' },
    { label: /^appetite$/, scale: 'appetite', noun: ' appetite' },
];
const DATE = /^(created|fixed|tested|decided)$/;
/** A line that only points at another report, which the rail already holds. */
const isPointer = (label: string, value: string): boolean => /^(assessment|fix|test)$/.test(label) && /^\S+\.md(\s+\(created [^)]*\))?$/.test(value);
const LEAD_IN = new Map([['inputs used', 'from '], ['artifacts reviewed', 'reviewed ']]);

interface Header {
    /** The bullets' lines, `start` up to but not including `end`. */
    start: number;
    end: number;
    fields: Array<{ label: string; value: string }>;
}

/** The bullets right under the title, a value wrapped onto the next line included. */
function headerOf(lines: string[]): Header | undefined {
    const first = lines.findIndex(line => line.trim() !== '' && !/^(---|\w[\w-]*:.*)$/.test(line.trim()));
    if (first < 0 || !/^#\s+/.test(lines[first]!.trim())) return undefined;
    let start = first + 1;
    while (start < lines.length && lines[start]!.trim() === '') start++;
    const fields: Header['fields'] = [];
    let end = start;
    for (; end < lines.length; end++) {
        const field = FIELD.exec(lines[end]!);
        if (field) fields.push({ label: field[1]!.trim(), value: field[2]!.trim() });
        else if (fields.length && /^\s+[^\s*-]/.test(lines[end]!)) fields[fields.length - 1]!.value += ` ${lines[end]!.trim()}`;
        else break;
    }
    return fields.length ? { start, end, fields } : undefined;
}

/** A field of the header, as the document wrote it. */
export function headerField(markdown: string, label: string): string | undefined {
    return headerOf(markdown.split(/\r?\n/))?.fields.find(field => field.label.toLowerCase() === label)?.value;
}

/** A report's own facts on one line, read from the bullets under its title. Undefined when it has none to show. */
export function headerStrip(kind: string, markdown: string): string | undefined {
    const marks: string[] = [];
    const notes: string[] = [];
    const meta: Array<{ rank: number; text: string }> = [];
    for (const { label: written, value } of headerOf(markdown.split(/\r?\n/))?.fields ?? []) {
        const label = written.toLowerCase();
        if (!value || value.includes(PLACEHOLDER) || isPointer(label, value)) continue;
        const mark = MARKS.find(entry => entry.label.test(label) && (!entry.kind || entry.kind.test(kind)));
        if (mark) {
            const { html, rest } = scaleWord(mark.scale, value, mark.noun);
            marks.push(html);
            if (rest) notes.push(rest);
        } else if (label === 'type') {
            marks.push(plainWord(value.replace(/-/g, ' ')));
        } else if (label === 'recommended option') {
            const aside = /^(.*\S)\s+\(([^()]*)\)$/.exec(value);
            marks.push(`<span class="rp-strip__label">Recommended</span>${plainWord(aside ? aside[1]! : value)}`);
            if (aside) notes.push(aside[2]!);
        } else if (DATE.test(label)) {
            meta.push({ rank: 0, text: formatReportDate(value) ?? value });
        } else if (label === 'source') {
            meta.push({ rank: 1, text: value });
        } else if (label === 'slug') {
            meta.push({ rank: 2, text: value });
        } else {
            meta.push({ rank: 3, text: (LEAD_IN.get(label) ?? `${written}: `) + value });
        }
    }
    const small = meta.sort((a, b) => a.rank - b.rank).map(fact => parseInline(fact.text, false)).join(' · ');
    const parts = [
        marks.length && `<span class="rp-strip__marks">${marks.join('')}</span>`,
        ...notes.map(note => `<span class="rp-strip__note">${parseInline(note, false)}</span>`),
        small && `<span class="rp-strip__meta">${small}</span>`,
    ].filter(Boolean);
    return parts.length ? `<div class="rp-strip">${parts.join('')}</div>` : undefined;
}

/** The report with its header bullets replaced by the strip of its facts. */
export function withHeaderLine(kind: string, markdown: string): string {
    const strip = headerStrip(kind, markdown);
    const lines = markdown.split(/\r?\n/);
    const header = headerOf(lines);
    if (!strip || !header) return markdown;
    // A field still waiting on an answer stays as written, so its question keeps its place and its button.
    const open = header.fields.filter(field => field.value.includes(PLACEHOLDER)).map(field => `- **${field.label}**: ${field.value}`);
    return [...lines.slice(0, header.start), strip, ...(open.length ? ['', ...open] : []), ...lines.slice(header.end)].join('\n');
}
