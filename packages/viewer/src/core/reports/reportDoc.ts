export interface ReportSection {
    heading: string;
    body: string;
}

export interface ReportDoc {
    sections: ReportSection[];
}

export interface ReportField {
    term: string;
    text: string;
}

export interface FencedBlock {
    language: string;
    code: string;
}

export type TableRow = Record<string, string>;

type LineKind = 'text' | 'open' | 'code' | 'close';

interface Line {
    text: string;
    kind: LineKind;
    language: string;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/;
const HEADING = /^(#{1,6})\s+(\S.*)$/;

/** A heading's text without its closing hashes. Done in code: one pattern with adjacent optional runs backtracks cubically. */
function headingText(raw: string): string {
    return raw.trimEnd().replace(/#+$/, '').trimEnd();
}
const TABLE_DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const LIST_ITEM = /^(?:[-*+]|\d+[.)])\s+(.*)$/;
const FIELD = /^\*\*([^*]+?)\*\*\s*:?\s*([\s\S]*)$/;

function scan(source: string): Line[] {
    let marker = '';
    return String(source ?? '')
        .split(/\r?\n/)
        .map((text) => {
            const fence = FENCE.exec(text);
            if (!marker) {
                if (!fence) {
                    return { text, kind: 'text' as const, language: '' };
                }
                marker = fence[1]!;
                return { text, kind: 'open' as const, language: fence[2]! };
            }
            const closes =
                !!fence && fence[1]![0] === marker[0] && fence[1]!.length >= marker.length && !text.trim().slice(fence[1]!.length).trim();
            if (closes) {
                marker = '';
                return { text, kind: 'close' as const, language: '' };
            }
            return { text, kind: 'code' as const, language: '' };
        });
}

function isTableStart(lines: Line[], i: number): boolean {
    const next = lines[i + 1];
    return lines[i]!.kind === 'text' && lines[i]!.text.includes('|') && !!next && next.kind === 'text' && TABLE_DIVIDER.test(next.text);
}

function isTableRow(line: Line | undefined): boolean {
    return !!line && line.kind === 'text' && line.text.trim().startsWith('|');
}

function splitCells(row: string): string[] {
    const cells: string[] = [];
    const trimmed = row.trim().replace(/^\|/, '').replace(/\|$/, '');
    let cell = '';
    let inCode = false;
    for (let i = 0; i < trimmed.length; i++) {
        const ch = trimmed[i];
        if (ch === '\\' && trimmed[i + 1] === '|') {
            cell += '|';
            i++;
        } else if (ch === '|' && !inCode) {
            cells.push(cell.trim());
            cell = '';
        } else {
            if (ch === '`') {
                inCode = !inCode;
            }
            cell += ch;
        }
    }
    cells.push(cell.trim());
    return cells;
}

export function parseReportDoc(source: string): ReportDoc {
    const sections: ReportSection[] = [];
    let body: string[] | undefined;
    const close = () => {
        if (body) {
            sections[sections.length - 1]!.body = body.join('\n').trim();
        }
    };
    for (const line of scan(source)) {
        const heading = line.kind === 'text' ? HEADING.exec(line.text) : null;
        if (heading && heading[1]!.length === 2) {
            close();
            sections.push({ heading: headingText(heading[2]!), body: '' });
            body = [];
        } else if (body) {
            body.push(line.text);
        }
    }
    close();
    return { sections };
}

export function findSection(doc: ReportDoc, prefix: string): ReportSection | undefined {
    const wanted = String(prefix ?? '').trim().toLowerCase();
    if (!wanted) {
        return undefined;
    }
    return doc?.sections?.find((section) => section.heading.toLowerCase().startsWith(wanted));
}

export function parseTable(body: string): TableRow[] {
    const lines = scan(body);
    for (let i = 0; i < lines.length; i++) {
        if (!isTableStart(lines, i)) {
            continue;
        }
        const headers = splitCells(lines[i]!.text).map((header) => header.toLowerCase());
        const rows: TableRow[] = [];
        for (let j = i + 2; isTableRow(lines[j]); j++) {
            const cells = splitCells(lines[j]!.text);
            const row: TableRow = {};
            headers.forEach((header, column) => {
                if (header) {
                    row[header] = cells[column] ?? '';
                }
            });
            rows.push(row);
        }
        return rows;
    }
    return [];
}

export function parseItems(body: string): string[] {
    const items: string[][] = [];
    let current: string[] | undefined;
    for (const line of scan(body)) {
        const item = line.kind === 'text' ? LIST_ITEM.exec(line.text) : null;
        if (item) {
            current = [item[1]!];
            items.push(current!);
        } else if (current && (line.kind !== 'text' || !line.text.trim() || /^\s+\S/.test(line.text))) {
            current.push(line.text.replace(/^ {2,4}/, ''));
        } else {
            current = undefined;
        }
    }
    return items.map((parts) => parts.join('\n').trim());
}

export function parseFields(body: string): ReportField[] {
    const fields: ReportField[] = [];
    for (const item of parseItems(body)) {
        const field = FIELD.exec(item);
        if (field) {
            fields.push({ term: field[1]!.replace(/:$/, '').trim(), text: field[2]!.trim() });
        }
    }
    return fields;
}

export function fencedBlocks(body: string): FencedBlock[] {
    const blocks: FencedBlock[] = [];
    let code: string[] = [];
    for (const line of scan(body)) {
        if (line.kind === 'open') {
            code = [];
            blocks.push({ language: line.language, code: '' });
        } else if (line.kind === 'code') {
            code.push(line.text);
            blocks[blocks.length - 1]!.code = code.join('\n');
        }
    }
    return blocks;
}

export function sectionProse(body: string): string {
    const lines = scan(body);
    const kept: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        if (lines[i]!.kind !== 'text') {
            continue;
        }
        if (isTableStart(lines, i)) {
            i++;
            while (isTableRow(lines[i + 1])) {
                i++;
            }
            continue;
        }
        kept.push(lines[i]!.text);
    }
    return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The body with each paragraph `draw` returns something for replaced by it. A paragraph of labelled lines is never offered, since each keeps its own line. */
export function replaceParagraphs(body: string, draw: (text: string) => string | undefined): string {
    const lines = scan(body);
    const out: string[] = [];
    for (let i = 0; i < lines.length;) {
        let end = i;
        while (lines[end]?.kind === 'text' && lines[end]!.text.trim()) end++;
        if (end === i) {
            out.push(lines[i++]!.text);
            continue;
        }
        const block = lines.slice(i, end).map((line) => line.text);
        const plain = /^\S/.test(block[0]!) && block.every((text, index) => CONTINUES.test(text) && !LIST_ITEM.test(text.trim()) && (index === 0 || !text.startsWith('**')));
        const drawn = plain ? draw(block.map((text) => text.trim()).join(' ')) : undefined;
        out.push(...(drawn === undefined ? block : [drawn]));
        i = end;
    }
    return out.join('\n');
}

/** What a section becomes: its body, and a heading of its own when it has a count to show. */
export interface DrawnSection {
    heading?: string;
    body: string;
}

/** The document with each second-level section passed through `draw`, and the part before the first one with no heading. A section `draw` returns nothing for stays as written. */
export function mapSections(source: string, draw: (heading: string | undefined, body: string) => DrawnSection | undefined): string {
    const out: string[] = [];
    let heading: string | undefined;
    let body: string[] = [];
    let written = '';
    const flush = () => {
        const drawn = draw(heading, body.join('\n'));
        if (heading !== undefined) out.push(drawn?.heading ?? written);
        if (drawn === undefined) out.push(...body);
        else out.push('', ...drawn.body.trim().split('\n'), '');
        body = [];
    };
    for (const line of scan(source)) {
        const match = line.kind === 'text' ? HEADING.exec(line.text) : null;
        if (match && match[1]!.length === 2) {
            flush();
            written = line.text;
            heading = headingText(match[2]!);
        } else {
            body.push(line.text);
        }
    }
    flush();
    return out.join('\n');
}

/** The body with its first table replaced by what `draw` makes of its rows. */
export function replaceTable(body: string, draw: (rows: TableRow[]) => string | undefined): string | undefined {
    const lines = scan(body);
    const start = lines.findIndex((_, i) => isTableStart(lines, i));
    if (start < 0) return undefined;
    let end = start + 2;
    while (isTableRow(lines[end])) end++;
    const text = lines.map((line) => line.text);
    // Rows are read by their header, so a blank or repeated one would lose a cell.
    const headers = splitCells(text[start]!).map((header) => header.toLowerCase());
    if (headers.includes('') || new Set(headers).size < headers.length) return undefined;
    const drawn = draw(parseTable(text.slice(start, end).join('\n')));
    return drawn === undefined ? undefined : [...text.slice(0, start), '', drawn, '', ...text.slice(end)].join('\n');
}

/** A line that goes on with the paragraph above it: not blank, and not the start of a block. */
const CONTINUES = /^(?!\s*(?:#{1,6}\s|>|\||<|[-*_]{3,}\s*$))\s*\S/;

/** The body with each list replaced by what `draw` makes of its top-level items and, for a numbered list, its first number. A list that holds code or a deeper list is never offered. */
export function replaceLists(body: string, draw: (items: string[], first?: number) => string | undefined): string | undefined {
    const lines = scan(body);
    const isItem = (line: Line | undefined) => !!line && line.kind === 'text' && LIST_ITEM.test(line.text);
    const out: string[] = [];
    let changed = false;
    for (let i = 0; i < lines.length; i++) {
        if (!isItem(lines[i])) {
            out.push(lines[i]!.text);
            continue;
        }
        let end = i + 1;
        while (end < lines.length && lines[end]!.kind === 'text' && (isItem(lines[end]) || CONTINUES.test(lines[end]!.text))) end++;
        const block = lines.slice(i, end).map((line) => line.text);
        const plain = lines[end]?.kind !== 'open' && !block.some((text) => /^\s+(?:[-*+]|\d+[.)])\s/.test(text));
        // A wrapped line may start at the margin; indented, it reads as part of its item.
        const items = parseItems(block.map((text) => (LIST_ITEM.test(text) ? text : `  ${text.trim()}`)).join('\n'));
        const drawn = plain ? draw(items.map((item) => item.split('\n').map((part) => part.trim()).join(' ')), /^\d/.test(block[0]!) ? parseInt(block[0]!, 10) : undefined) : undefined;
        if (drawn === undefined) {
            out.push(...block);
        } else {
            out.push('', drawn, '');
            changed = true;
        }
        i = end - 1;
    }
    return changed ? out.join('\n') : undefined;
}
