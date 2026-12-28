/**
 * Ledger components for plan.md: SummaryLede, TechnicalContext, ConstitutionCheck,
 * ComplexityTracking and ProjectTree. Each preprocessor turns one section into a
 * single line of component HTML (the renderer passes it through) and leaves a
 * section it cannot read exactly as written.
 */

import { escapeHtml, parseInline } from '../inline';
import { parseCalls } from '../callsCard';
import { parseScreen } from '../screenCard';
import { parseStates } from '../statesCard';
import { chipChars, codicon, idColumn, sectionHeading, statusDot } from './primitives';

const H2 = /^##[ \t]+(.+?)[ \t]*$/;
const ANY_HEADING = /^#{1,6}[ \t]/;

type Verdict = 'pass' | 'fail' | 'justified' | 'na' | 'pending';

const VERDICT_WORD: Record<Verdict, string> = {
    pass: 'Pass',
    fail: 'Fails',
    justified: 'Justified',
    na: 'N/A',
    pending: 'Pending',
};

function verdictMark(v: Verdict, label?: string): string {
    const dot = v === 'pass' ? statusDot('done') : v === 'fail' ? statusDot('fail') : statusDot('todo');
    return `<span class="pl-verdict pl-verdict--${v}">${dot}${escapeHtml(label ?? VERDICT_WORD[v])}</span>`;
}

/** A plan section: its heading, then its card. It folds when its heading has a count. */
function section(cls: string, id: string | null, label: string, head: string, body: string): string {
    const [box, open, top] = head.includes('lg-heading-count') ? ['details', ' open', 'summary'] : ['div', '', 'div'];
    return `<${box} class="pl-section"${id ? ` id="${id}"` : ''} data-toc="${escapeHtml(label)}"${open}><${top} class="pl-section-head">${head}</${top}><div class="pl-card ${cls}">${body}</div></${box}>`;
}

/** The lines inside a code fence, its two marks included: a `#` there is a comment, not a heading. */
function fencedLines(lines: string[]): Set<number> {
    const inside = new Set<number>();
    let open = false;
    lines.forEach((line, at) => {
        const mark = line.trim().startsWith('```');
        if (open || mark) inside.add(at);
        if (mark) open = !open;
    });
    return inside;
}

/** The section body under `## <title>` up to the next heading, as line indexes. */
function sectionRange(lines: string[], title: RegExp, from = 0): { start: number; end: number } | null {
    const fenced = fencedLines(lines);
    for (let i = from; i < lines.length; i++) {
        const m = lines[i]!.match(H2);
        if (!m || !title.test(m[1]!)) continue;
        let end = i + 1;
        while (end < lines.length && (fenced.has(end) || !ANY_HEADING.test(lines[end]!))) end++;
        return { start: i, end };
    }
    return null;
}

function splitRow(line: string): string[] {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

const isTableLine = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isSeparator = (l: string) => /^\s*\|[\s:|-]+\|\s*$/.test(l) && l.includes('-');

/** Header cells plus body rows of the first table in the lines, or null. */
function readTable(lines: string[]): { head: string[]; rows: string[][] } | null {
    const at = lines.findIndex(isTableLine);
    if (at < 0 || !lines[at + 1] || !isSeparator(lines[at + 1]!)) return null;
    const rows: string[][] = [];
    for (let i = at + 2; i < lines.length && isTableLine(lines[i]!); i++) rows.push(splitRow(lines[i]!));
    return { head: splitRow(lines[at]!), rows };
}

// ── Technical Context ───────────────────────────────────────────

const OPEN_VALUE = /NEEDS[ \t]+CLARIFICATION/i;

export function preprocessTechnicalContext(markdown: string): string {
    const lines = markdown.split('\n');
    const out: string[] = [];
    let inSection = false;
    let facts: Array<{ key: string; val: string }> = [];
    let lastIsOpen = false;

    const cell = (f: { key: string; val: string }) => {
        const open = OPEN_VALUE.test(f.val);
        const val = open
            ? `<span class="pl-open">${statusDot('todo')}Needs clarification</span>`
            : parseInline(f.val);
        return `<div class="tech-cell"><span class="tech-key">${parseInline(f.key)}</span><span class="tech-val">${val}</span></div>`;
    };
    const flush = () => {
        lastIsOpen = false;
        if (!facts.length) return;
        const open = facts.filter((f) => OPEN_VALUE.test(f.val)).length;
        const visible = facts.length === 7 ? 7 : 6;
        const shown = facts.slice(0, visible).map(cell).join('');
        const rest = facts.slice(visible);
        const more = rest.length
            ? `<details class="pl-more"><summary>${rest.length} more facts · ${escapeHtml(rest.map((f) => f.key.replace(/[*`]/g, '')).join(', '))}</summary><div class="tech-grid">${rest.map(cell).join('')}</div></details>`
            : '';
        out.push(section('lg-fam-data', null, 'Technical context', sectionHeading('Technical context', facts.length, open ? `${open} open` : ''), `<div class="tech-grid">${shown}</div>${more}`));
        facts = [];
    };

    for (const line of lines) {
        if (/^##[ \t]+Technical Context\b/i.test(line)) { flush(); inSection = true; continue; }
        if (inSection && /^#{1,6}[ \t]/.test(line)) { inSection = false; flush(); out.push(line); continue; }
        if (inSection) {
            const m = line.match(/^(?:[-*+][ \t]+)?\*\*(.+?)\*\*:[ \t]*(.+)$/) ?? line.match(/^[-*+][ \t]+([A-Za-z][^:`*|]{0,38}):[ \t]+(.+)$/);
            if (m) { facts.push({ key: m[1]!, val: m[2]!.trim() }); lastIsOpen = true; continue; }
            const bare = !facts.length && line.match(/^[-*+][ \t]+(\S.*)$/);
            if (bare) { facts.push({ key: 'Stack', val: bare[1]!.trim() }); lastIsOpen = true; continue; }
            if (!line.trim()) { lastIsOpen = false; continue; }
            if (facts.length && lastIsOpen && !/^\s*([-*+]\s|\d+\.\s|\||<|>|[-*_]{3,}\s*$)/.test(line)) {
                facts[facts.length - 1]!.val += ' ' + line.trim();
                continue;
            }
            flush();
        }
        out.push(line);
    }
    flush();
    return out.join('\n');
}

// ── Constitution Check ──────────────────────────────────────────

interface GateRow { numeral: string; name: string; verdict: Verdict; note: string }

function classify(cell: string): Verdict | null {
    const text = cell.replace(/\*/g, '').trim();
    const t = text.replace(/^[\s✅❌⚠️✔✓☑✗✘-]+/u, '').toLowerCase();
    const raw = text.toLowerCase();
    if (/^justif/.test(t)) return 'justified';
    if (/^(fail|violat)|❌|✗|✘/.test(raw.trim()) || /^(fail|violat)/.test(t)) return 'fail';
    if (/^(pass|ok\b|compliant|yes|met\b|complies)/.test(t) || /^[✅✔✓☑]/u.test(raw.trim())) return 'pass';
    if (/justif|exception|deviat|⚠/.test(raw)) return 'justified';
    if (/^(n\/a|na\b|not applicable|skip)/.test(t)) return 'na';
    if (/^(pending|tbd|todo|\[ \])/.test(t)) return 'pending';
    return null;
}

function stripVerdictWord(text: string): string {
    return text.replace(/^(\W*)\*\*(.+?)\*\*/u, '$1$2').replace(/^[\s✅❌⚠️✔✓☑✗✘]*(pass(?:ed)?|fail(?:s|ed)?|violation|justified|n\/a|ok|compliant)\b[\s.:—–-]*/iu, '').trim();
}

function splitPrinciple(raw: string): { numeral: string; name: string } {
    const text = raw.replace(/\*\*/g, '').trim();
    const m = text.match(/^(?:Principle[ \t]+)?([IVXLC]+|\d+)[.:)\s—–-]+[ \t]*(.+)$/);
    return m ? { numeral: m[1]!, name: m[2]! } : { numeral: '', name: text };
}

const GATE_BULLET = /^-[ \t]+\*\*(?:.+?)\*\*:?[ \t]*(?:[✅❌⚠️]\s*)?(?:PASS|FAIL|JUSTIFIED|N\/A)\b|^-[ \t]+\*\*(?:.+?)\*\*[ \t]*[—–:-]?[ \t]*.*?[ \t]*(?:[✅❌]\s*)?(?:PASS|FAIL)\b\.?[ \t]*$/iu;

function readGateRows(body: string[]): GateRow[] {
    const rows: GateRow[] = [];
    const table = readTable(body);
    if (table) {
        const col = (re: RegExp, fallback: number) => {
            const i = table.head.findIndex((h, at) => at > 0 && re.test(h));
            return i >= 0 ? i : fallback;
        };
        const statusAt = col(/status|result|verdict|assessment|check|pass/i, 1);
        const notesAt = col(/note|detail|rationale|comment|reason/i, table.head.length > 2 ? 2 : -1);
        for (const r of table.rows) {
            const cellStatus = r[statusAt] ?? '';
            const verdict = classify(cellStatus) ?? 'pending';
            if (!r[0]) continue;
            const p = splitPrinciple(r[0]);
            const note = notesAt >= 0 && notesAt !== statusAt ? (r[notesAt] ?? '') : stripVerdictWord(cellStatus);
            rows.push({ ...p, verdict, note });
        }
        if (!rows.length && table.head.length === 2) {
            for (const r of table.rows) if (r[0]) rows.push({ ...splitPrinciple(r[0]), verdict: 'pending', note: r[1] ?? '' });
        }
        return rows;
    }
    for (const line of body) {
        let m = line.match(/^-[ \t]+\*\*(.+?)\*\*:?[ \t]*(?:[✅❌⚠️]\s*)?(PASS|FAIL|JUSTIFIED|N\/A)\b[ \t]*[.—–:-]?[ \t]*(.*)$/iu);
        let name: string, verdict: string, note: string;
        if (m) { [, name, verdict, note] = m as [string, string, string, string]; }
        else if ((m = line.match(/^-[ \t]+\*\*(.+?)\*\*[ \t]*[—–:-]?[ \t]*(.*?)[ \t]*(?:[✅❌]\s*)?(PASS|FAIL)\b\.?[ \t]*$/iu))) {
            [, name, note, verdict] = m as [string, string, string, string];
        } else continue;
        rows.push({ ...splitPrinciple(name), verdict: classify(verdict) ?? 'pass', note: note.trim() });
    }
    return rows;
}

/** What needs a look comes first. */
const GATE_ORDER: Verdict[] = ['fail', 'justified', 'pending', 'pass', 'na'];

/** The check in a few words, and its worst verdict. */
function gateOf(rows: GateRow[]): { word: string; verdict: Verdict } {
    const count = (v: Verdict): number => rows.filter((r) => r.verdict === v).length;
    const [fail, justified, pending, pass, na] = GATE_ORDER.map(count) as [number, number, number, number, number];
    const words = [
        fail ? `${fail} of ${rows.length} ${fail === 1 ? 'fails' : 'fail'}` : '', justified ? `${justified} justified` : '', pending ? `${pending} pending` : '',
    ].filter(Boolean);
    if (words.length) return { word: words.join(' · '), verdict: fail ? 'fail' : justified ? 'justified' : 'pending' };
    return na ? { word: `${pass ? `${pass} pass · ` : ''}${na} not applicable`, verdict: 'pass' } : { word: pass === 1 ? 'Pass' : `All ${pass} pass`, verdict: 'pass' };
}

/** `numbered` is whether any row of the check has a number; without one there is no column for it. */
function gateRowHtml(r: GateRow, numbered: boolean): string {
    const num = numbered ? `<span class="pl-gate-num">${escapeHtml(r.numeral)}</span>` : '';
    const note = r.note ? `<span class="pl-gate-note${r.verdict === 'justified' ? ' pl-gate-note--why' : ''}">${parseInline(r.note)}</span>` : '';
    return `<div class="pl-gate-row pl-gate-row--${r.verdict}">${num}<span class="pl-gate-body"><span class="pl-gate-name">${parseInline(r.name)}</span>${note}</span>${verdictMark(r.verdict)}</div>`;
}

export function preprocessConstitution(markdown: string): string {
    const lines = markdown.split('\n');
    const fenced = fencedLines(lines);
    const out: string[] = [];
    let i = 0;
    while (i < lines.length) {
        const m = lines[i]!.match(H2);
        if (!m || !/^Constitution Check\b/i.test(m[1]!)) { out.push(lines[i++]!); continue; }
        let end = i + 1;
        while (end < lines.length && (fenced.has(end) || !ANY_HEADING.test(lines[end]!))) end++;
        const body = lines.slice(i + 1, end);
        const rows = readGateRows(body);
        if (!rows.length) { out.push(...lines.slice(i, end)); i = end; continue; }
        const gate = gateOf(rows);
        const sorted = [...rows].sort((a, b) => GATE_ORDER.indexOf(a.verdict) - GATE_ORDER.indexOf(b.verdict));
        out.push(`<details class="pl-section pl-gate" id="plan-gate" data-toc="Constitution check"${gate.verdict === 'pass' ? '' : ' open'}>` +
            `<summary class="pl-section-head">${sectionHeading('Constitution check', rows.length)}${verdictMark(gate.verdict, gate.word)}</summary>` +
            `<div class="pl-card lg-fam-guard"${idColumn(...rows.map((r) => chipChars(r.numeral)))}>${sorted.map((r) => gateRowHtml(r, rows.some((row) => row.numeral))).join('')}</div>`);
        // Prose that is not the gate banner, a table or a verdict bullet stays under the rows.
        const keep = body.filter((l, k) => fenced.has(i + 1 + k) || (l.trim() && !isTableLine(l) && !GATE_BULLET.test(l) && !/^\*?GATE\b/i.test(l.replace(/^\*+/, ''))));
        if (keep.length) out.push('', ...keep, '');
        out.push('</details>');
        i = end;
    }
    return out.join('\n');
}

// ── Complexity Tracking ─────────────────────────────────────────

export function preprocessComplexity(markdown: string): string {
    const lines = markdown.split('\n');
    const fenced = fencedLines(lines);
    const out: string[] = [];
    let i = 0;
    while (i < lines.length) {
        const m = lines[i]!.match(H2);
        if (!m || !/^Complexity Tracking\b/i.test(m[1]!)) { out.push(lines[i++]!); continue; }
        let end = i + 1;
        while (end < lines.length && (fenced.has(end) || !ANY_HEADING.test(lines[end]!))) end++;
        const body = lines.slice(i + 1, end);
        const table = readTable(body);
        const real = table ? table.rows.filter((r) => r[0] && !/^[[<{]/.test(r[0])) : [];
        const empty = body.find((l) => /\bno\b.*\b(violations?|deviations?)\b/i.test(l));
        if (table && real.length) {
            const cx = real.map((r) => {
                const why = (r[1] ?? '').trim();
                const alt = (r[2] ?? '').trim();
                const v: Verdict = why ? 'justified' : 'pending';
                const whyHtml = why ? `<span class="pl-cx-v pl-cx-why">${parseInline(why)}</span>` : '<span class="pl-cx-v pl-cx-missing">Why needed: missing</span>';
                const altHtml = alt ? `<span class="pl-cx-v">${parseInline(alt)}</span>` : '<span class="pl-cx-v pl-cx-missing">Simpler way: missing</span>';
                return `<div class="pl-cx-row"><div class="pl-cx-cell"><span class="pl-cx-k">Breaks</span><span class="pl-cx-v pl-cx-name">${parseInline(r[0]!)}</span></div><div class="pl-cx-cell"><span class="pl-cx-k">Why</span>${whyHtml}</div><div class="pl-cx-cell"><span class="pl-cx-k">Simpler way turned down</span>${altHtml}</div>${verdictMark(v, v === 'pending' ? 'Needs justification' : 'Justified')}</div>`;
            });
            const open = real.filter((r) => !(r[1] ?? '').trim()).length;
            out.push(section('lg-fam-guard', 'plan-complexity', 'Complexity tracking', sectionHeading('Complexity tracking', real.length, open ? `${open} without a reason` : ''), cx.join('')));
        } else if (empty) {
            const clear = `<span class="pl-verdict pl-verdict--pass">${codicon('check')}Clear</span>`;
            out.push(section('lg-fam-guard', 'plan-complexity', 'Complexity tracking', sectionHeading('Complexity tracking'), `<div class="pl-empty"><span>${parseInline(empty.trim())}</span>${clear}</div>`));
        } else { out.push(...lines.slice(i, end)); }
        i = end;
    }
    return out.join('\n');
}

// ── Project Structure ───────────────────────────────────────────

type Change = 'new' | 'modified' | 'deleted' | '';
interface TreeEntry { depth: number; name: string; dir: boolean; path: string; change: Change; note: string }

const NEW = 'NEW|ADD(?:ED)?|CREATE[D]?';
const MODIFIED = 'MODIFY|MODIFIED|UPDATE[D]?|CHANGE[D]?|EDIT(?:ED)?|EXTEND(?:ED)?';
// "delete" alone also opens an instruction ("delete the old helper"), so it counts only when it stands as a mark.
const DELETED = 'DELETED|REMOVED|DELETE(?=\\s*(?:[:\\])*—–-]|$))';
const MARK = `(?:(${NEW})|(${DELETED})|(?:${MODIFIED}))`;
// A mark opens the note plain ("NEW: x", never "created by x"), opens it wrapped on its own ("[NEW] x", "**new**: x"), or closes it ("x (new)").
const CHANGE_MARKS = [
    new RegExp(`^(?:already\\s+)?${MARK}\\b(?!\\s+by\\b)[\\s:—–-]*`, 'i'),
    new RegExp(`^(?:\\[|\\(|\\*+)${MARK}:?(?:\\]|\\)|\\*+)[\\s:—–-]*`, 'i'),
    new RegExp(`\\s*[[(]${MARK}[\\])]\\s*$`, 'i'),
];
const SAYS_OTHERWISE = /^\(?(?:unchanged|untouched|existing|as is|no change|keep|kept|delete[ds]?|remove[ds]?)\b/i;
const FILE_NAME = /^[\w.@\-/*{}]+$/;

/** Where a tree line's note starts: a comment sign, or a bracketed mark right after the name. */
const NOTE_START = new RegExp(`\\s+(?:(?:#|//|←|<--?|[+~])(?:\\s|$)|[[(](?:${NEW}|${DELETED}|${MODIFIED})[\\])])`, 'i');

function readChange(note: string): { change: Change; note: string } {
    for (const mark of CHANGE_MARKS) {
        const m = note.match(mark);
        if (m) return { change: m[1] ? 'new' : m[2] ? 'deleted' : 'modified', note: note.replace(m[0], '').replace(/^(?:#|\/\/)\s*/, '') };
    }
    return { change: '', note };
}

export function parseTree(codeLines: string[]): TreeEntry[] | null {
    const entries: TreeEntry[] = [];
    /** What each open folder says about the files in it. */
    const covers: Change[] = [];
    const indents: number[] = [];
    const parents: string[] = [];
    let marks = 0;
    for (const raw of codeLines) {
        if (!raw.trim()) continue;
        const pre = raw.match(/^(?:[\s│|]|[├└┬┼+\\`]|[─-]{2,})*/)![0];
        const rest = raw.slice(pre.length);
        if (!rest.trim()) continue;
        if (/[├└│]|^\s*[|+\\]--/.test(raw)) marks++;
        const hash = rest.search(NOTE_START);
        const name = (hash >= 0 ? rest.slice(0, hash) : rest).trim();
        let comment = hash >= 0 ? rest.slice(hash).replace(/^\s*(?:#|\/\/|←|<--?)?\s*/, '').trim() : '';
        const mark = comment.match(/^([+~])(?:\s+|$)/);
        if (mark) comment = `${mark[1] === '+' ? 'new' : 'modified'}: ${comment.slice(mark[0].length)}`;
        if (!name) continue;
        while (indents.length && indents[indents.length - 1]! >= pre.length) indents.pop();
        const depth = indents.length;
        indents.push(pre.length);
        parents.length = depth;
        const dir = name.endsWith('/');
        const path = parents.join('') + name;
        if (dir) parents[depth] = name;
        const own = readChange(comment);
        const covered = depth > 0 && FILE_NAME.test(name) && !SAYS_OTHERWISE.test(comment);
        const change = own.change || (covered ? covers[depth - 1]! : '');
        covers[depth] = dir ? change : '';
        entries.push({ depth, name, dir, path, change, note: own.note });
    }
    const looksLikeTree = entries.length >= 2 && (marks > 0 || entries.some((e) => e.dir) || entries.some((e) => e.depth > 0));
    return looksLikeTree ? entries : null;
}

const CHANGE_LABEL: Record<Exclude<Change, ''>, { letter: string; word: string }> = {
    new: { letter: 'A', word: 'New' },
    modified: { letter: 'M', word: 'Modified' },
    deleted: { letter: 'D', word: 'Deleted' },
};

function treeIcon(e: TreeEntry): string {
    if (e.dir) return codicon('folder');
    if (/[.-](test|spec)\.\w+$/.test(e.name)) return codicon('beaker');
    return codicon(/\.(tsx?|jsx?|mjs|py|rs|go|rb|java|kt|swift|cs|vue|svelte)$/.test(e.name) ? 'file-code' : 'file');
}

function treeName(e: TreeEntry): string {
    const cut = e.name.replace(/\/$/, '').lastIndexOf('/') + 1;
    const pre = cut ? `<span class="pl-tree-pre">${escapeHtml(e.name.slice(0, cut))}</span>` : '';
    const base = escapeHtml(e.name.slice(cut));
    if (e.dir || !FILE_NAME.test(e.name)) return `<span class="pl-tree-name pl-tree-dir">${pre}${base}</span>`;
    return `<span class="pl-tree-name lg-file" data-file="${escapeHtml(e.path).replace(/"/g, '&quot;')}">${pre}${base}</span>`;
}

/** `title` is the section heading the tree stands right under; a tree under a subheading keeps that subheading and shows its counts on the card. */
function treeHtml(entries: TreeEntry[], withId: boolean, title: string): string {
    const files = entries.filter((e) => !e.dir);
    const added = files.filter((e) => e.change === 'new').length;
    const changed = files.filter((e) => e.change === 'modified').length;
    const deleted = files.filter((e) => e.change === 'deleted').length;
    const news = [added ? `${added} new` : '', changed ? `${changed} modified` : '', deleted ? `${deleted} deleted` : ''].filter(Boolean).join(' · ');
    const rows = entries.map((e) => {
        const note = e.note ? `<span class="pl-tree-note" title="${escapeHtml(e.note.replace(/`/g, '')).replace(/"/g, '&quot;')}">${parseInline(e.note)}</span>` : '';
        const stat = e.change && !e.dir
            ? `<span class="pl-tree-stat pl-tree-stat--${e.change}" title="${CHANGE_LABEL[e.change].word}"><span aria-hidden="true">${CHANGE_LABEL[e.change].letter}</span><span class="sr-only">${CHANGE_LABEL[e.change].word}</span></span>`
            : '';
        // A tree that marks nothing says nothing about its files, so none of them goes grey.
        const tone = e.dir || !news ? '' : ` pl-tree-row--${e.change || 'same'}`;
        return `<div class="pl-tree-row${e.dir ? ' pl-tree-row--dir' : ''}${tone}" style="--d:${e.depth}">${treeIcon(e)}${treeName(e)}${note}${stat}</div>`;
    }).join('');
    const id = withId ? 'plan-structure' : null;
    if (title) return section('pl-tree', id, title, sectionHeading(title, files.length, news), rows);
    const count = `${files.length} ${files.length === 1 ? 'file' : 'files'}${news ? ` · ${news}` : ''}`;
    return `<div class="pl-card pl-tree"${id ? ` id="${id}"` : ''}><div class="pl-tree-count">${count}</div>${rows}</div>`;
}

const STRUCTURE_SECTION = /^(Project Structure|Source Code|Structure)\b/i;

export function preprocessProjectTree(markdown: string): string {
    const lines = markdown.split('\n');
    const out: string[] = [];
    let inStructure = false;
    let idUsed = false;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const h = line.match(/^(#{2,3})[ \t]+(.+?)[ \t]*$/);
        if (h) { inStructure = h[1] === '##' ? STRUCTURE_SECTION.test(h[2]!) : inStructure; out.push(line); continue; }
        const fence = line.match(/^```[ \t]*([\w-]*)[ \t]*$/);
        if (!inStructure || !fence || !/^(|text|plaintext|tree|txt)$/i.test(fence[1]!)) { out.push(line); continue; }
        let end = i + 1;
        while (end < lines.length && !/^```/.test(lines[end]!)) end++;
        const entries = end < lines.length ? parseTree(lines.slice(i + 1, end)) : null;
        if (!entries) { out.push(line); continue; }
        let above = out.length - 1;
        while (above >= 0 && !out[above]!.trim()) above--;
        const title = (out[above]?.match(H2)?.[1] ?? '').replace(/[*`]/g, '');
        if (title) out.length = above;
        out.push(treeHtml(entries, !idUsed, title));
        idUsed = true;
        i = end;
    }
    return out.join('\n');
}

// ── Summary ─────────────────────────────────────────────────────

function treeStats(lines: string[]): { files: number; added: number } | null {
    let best: { files: number; added: number } | null = null;
    let inStructure = false;
    for (let i = 0; i < lines.length; i++) {
        const h = lines[i]!.match(/^(#{2,3})[ \t]+(.+?)[ \t]*$/);
        if (h) { if (h[1] === '##') inStructure = STRUCTURE_SECTION.test(h[2]!); continue; }
        if (!inStructure || !/^```[ \t]*(|text|plaintext|tree|txt)[ \t]*$/i.test(lines[i]!)) continue;
        let end = i + 1;
        while (end < lines.length && !/^```/.test(lines[end]!)) end++;
        const entries = parseTree(lines.slice(i + 1, end));
        i = end;
        if (!entries) continue;
        const files = entries.filter((e) => !e.dir);
        if (!best || files.length > best.files) best = { files: files.length, added: files.filter((e) => e.change === 'new').length };
    }
    return best;
}

const SUMMARY_SIGNALS = /^##[ \t]+(Technical Context|Constitution Check|Project Structure)\b/im;

/** How many sentences follow the first before the rest folds. */
const SUMMARY_SHOWN = 6;

/** A plan opens with its lede: the first sentence in weight, the rest quieter, and a strip of what can be counted. */
export function preprocessPlanSummary(markdown: string): string {
    if (!SUMMARY_SIGNALS.test(markdown)) return markdown;
    const lines = markdown.split('\n');
    const range = sectionRange(lines, /^Summary$/i);
    if (!range) return markdown;
    const body = lines.slice(range.start + 1, range.end);
    const prose = body.filter((l) => l.trim());
    if (!prose.length || prose.some((l) => /^\s*([-*+]\s|\d+\.\s|\||```|<|>|\[)/.test(l))) return markdown;
    const text = prose.join(' ').replace(/\s+/g, ' ').trim();
    const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z`*])/);
    const first = `<strong>${parseInline(sentences[0]!)}</strong>`;
    const rest = sentences.slice(1);
    let restHtml = '';
    if (rest.length > SUMMARY_SHOWN) {
        restHtml = `<details class="pl-more"><summary>Read the rest · ${rest.length} more sentences</summary><span class="pl-lede-rest">${parseInline(rest.join(' '))}</span></details>`;
    } else if (rest.length) {
        restHtml = ` ${parseInline(rest.join(' '))}`;
    }

    const stats: string[] = [];
    const cellOf = (k: string, v: string) => `<div class="pl-stat"><span class="pl-stat-k">${k}</span><span class="pl-stat-v">${v}</span></div>`;
    const tree = treeStats(lines);
    if (tree && tree.files) {
        const sub = tree.added ? ` <span class="pl-stat-sub">· ${tree.added} new</span>` : '';
        stats.push(cellOf('Files', `<a href="#plan-structure">${tree.files}</a>${sub}`));
    }
    const gateRange = sectionRange(lines, /^Constitution Check\b/i);
    const gateRows = gateRange ? readGateRows(lines.slice(gateRange.start + 1, gateRange.end)) : [];
    if (gateRows.length) {
        // A passed check says so on its own line below.
        const g = gateOf(gateRows);
        if (g.verdict !== 'pass') stats.push(cellOf('Constitution check', `<a href="#plan-gate">${verdictMark(g.verdict, g.word)}</a>`));
    }
    const strip = stats.length ? `<div class="pl-stats">${stats.join('')}</div>` : '';
    const head = `<span class="lg-eyebrow">${codicon('dash')}Summary</span>`;
    // The Summary's first source line, hidden: a review comment on the Summary anchors to it, as it does on the screen card.
    const quote = `<span class="line-content" hidden>${escapeHtml(prose[0]!.trim())}</span>`;
    const html = `<div class="pl-card pl-summary" data-toc="Summary"><div class="pl-head">${head}</div>${quote}<div class="pl-lede">${first}${restHtml}</div>${strip}</div>`;
    return [...lines.slice(0, range.start), html, ...lines.slice(range.end)].join('\n');
}

/** The whole plan pipeline, in the order that lets the summary read the sections before they turn into components. */
export function preprocessPlan(markdown: string): string {
    let md = preprocessPlanSummary(markdown);
    md = preprocessTechnicalContext(md);
    md = preprocessConstitution(md);
    md = preprocessComplexity(md);
    md = preprocessProjectTree(md);
    return preprocessBlockHeadings(md);
}

/** How much a fence draws; 0 when it cannot be read and stays code. */
const BLOCK_COUNTS: Record<string, { fence: RegExp; count: (body: string) => number }> = {
    'call paths': { fence: /^```calls\b/, count: (body) => (parseCalls(body, 0).ok ? 1 : 0) },
    states: { fence: /^```states\b/, count: (body) => { const s = parseStates(body); return s.ok ? s.states.length : 0; } },
    screens: { fence: /^```screen\b/, count: (body) => (parseScreen(body).ok ? 1 : 0) },
};

/** The headings of call paths, states and screens carry their count, as every other section heading does. */
function preprocessBlockHeadings(markdown: string): string {
    const lines = markdown.split('\n');
    const fenced = fencedLines(lines);
    return lines.map((line, at) => {
        const title = line.match(H2)?.[1];
        const block = title && BLOCK_COUNTS[title.toLowerCase()];
        if (!block || fenced.has(at)) return line;
        let total = 0;
        for (let i = at + 1; i < lines.length && (fenced.has(i) || !H2.test(lines[i]!)); i++) {
            if (!block.fence.test(lines[i]!)) continue;
            let end = i + 1;
            while (end < lines.length && !lines[end]!.trim().startsWith('```')) end++;
            total += block.count(lines.slice(i + 1, end).join('\n'));
            i = end;
        }
        if (!total) return line;
        return `<div class="pl-section" id="${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}" data-toc="${escapeHtml(title)}"><div class="pl-section-head">${sectionHeading(title, total)}</div></div>`;
    }).join('\n');
}
