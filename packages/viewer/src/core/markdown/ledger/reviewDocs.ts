/** Turns each review section into one line of component HTML; a document without the section stays as written. */

import { REVIEW_FIELD_LABELS, type ReviewField } from '../../../contract/viewer';
import { planQuestionOf } from '../../planQuestion';
import { escapeHtml, parseInline } from '../inline';

/** The opening tag of a line these preprocessors emit, which the renderer passes through as HTML. */
export const REVIEW_DOC_LINE = /^<section class="sk-(?:rf|dc|vc)" (?:data-kind|id)="/;

// Only lines built here pass through, so authored text that copies the tag is still escaped.
const emitted = new Set<string>();

function emit(html: string): string {
    emitted.add(html);
    return html;
}

export function resetReviewDocLines(): void {
    emitted.clear();
}

export function isReviewDocLine(line: string): boolean {
    return REVIEW_DOC_LINE.test(line) && emitted.has(line);
}

const FENCE = /^\s*(```|~~~)/;
const ANY_HEADING = /^#{1,6}[ \t]/;

/** The file line (1-based) of the first source line at or after `from` that reads as `raw`; 0 when none does. */
function lineOf(source: string[], raw: string, from = 0): number {
    const want = raw.trim();
    for (let i = from; i < source.length; i++) if (source[i]!.trim() === want) return i + 1;
    for (let i = 0; i < from && i < source.length; i++) if (source[i]!.trim() === want) return i + 1;
    return 0;
}

function lineAttr(n: number): string {
    return n > 0 ? ` data-line="${n}"` : '';
}


export type UnverifiedState = 'no-check' | 'not-run';

const UNVERIFIED_WORD: Record<UnverifiedState, string> = {
    'no-check': 'unverified',
    'not-run': 'not run',
};

const UNVERIFIED_TITLE: Record<UnverifiedState, string> = {
    'no-check': 'Nothing checks this yet',
    'not-run': 'A check exists but has no result yet',
};

/** One amber pill with a hollow dot: the dot keeps it readable without color. */
export function unverifiedPill(state: UnverifiedState): string {
    return `<span class="sk-unverified" data-unverified="${state}" title="${UNVERIFIED_TITLE[state]}"><span class="sk-unverified-dot" aria-hidden="true"></span>${UNVERIFIED_WORD[state]}</span>`;
}

const UNVERIFIED_TEXT = /\s*\(unverified\)/gi;

/** A claim that ends "(unverified)" gets the "unverified" pill. Only text between tags changes, never code. */
export function markUnverified(html: string): string {
    if (!/\(unverified\)/i.test(html)) return html;
    let inCode = 0;
    return html.split(/(<[^>]*>)/).map((part) => {
        if (part.startsWith('<')) {
            if (/^<(pre|code)\b/i.test(part)) inCode++;
            else if (/^<\/(pre|code)>/i.test(part)) inCode = Math.max(0, inCode - 1);
            return part;
        }
        return inCode ? part : part.replace(UNVERIFIED_TEXT, ` ${unverifiedPill('no-check')}`);
    }).join('');
}


type FieldId = ReviewField;

const FIELDS: { id: FieldId; label: string; kind: 'understand' | 'solve' }[] = (
    [['problem', 'understand'], ['unknown', 'understand'], ['assumption', 'understand'], ['decide', 'solve'], ['risky', 'solve'], ['mustnot', 'solve']] as const
).map(([id, kind]) => ({ id, label: REVIEW_FIELD_LABELS[id], kind }));

const FIELD_LINE = new RegExp(`^\\s*(?:[-*+]\\s+)?\\*{0,2}(${FIELDS.map((f) => f.label).join('|')})\\*{0,2}\\s*:\\s*\\*{0,2}\\s*(.*)$`, 'i');
const REVIEW_HEADING = /^(#{2,3})[ \t]+\**(?:Decisions needed|Review this first)\**[ \t]*$/i;

const PLAN_DOC = /^#[ \t]+(?:Implementation )?Plan\b/i;

interface FieldRow {
    id: FieldId;
    label: string;
    text: string;
    line: number;
}

function button(choice: string, label: string): string {
    return `<button type="button" class="secondary sk-rf-btn" data-rf-choice="${choice}" aria-pressed="false">${label}</button>`;
}

/** An answered question about a project rule; the options do not answer it. */
const RULE_ANSWER = /^(?:follow the rule|make an exception)\b[^?]*$/i;

function answerButtons(answers: string[]): string {
    return answers.map((a) => `<button type="button" class="secondary sk-rf-btn" data-rf-answer>${escapeHtml(a)}</button>`).join('')
        + '<button type="button" class="ghost sk-rf-btn" data-rf-answer="own">Answer in your own words</button>'
        + '<span class="sk-rf-sent" role="status"></span>';
}

function rowActions(row: FieldRow, hasOptions: boolean): string {
    if (row.id === 'unknown') return button('answer', 'Answer');
    if (row.id === 'assumption') return button('keep', 'Keep') + button('overrule', 'Overrule');
    if (row.id === 'decide' && hasOptions && !/^none\b/i.test(row.text) && !RULE_ANSWER.test(row.text)) {
        return '<button type="button" class="secondary sk-rf-btn" data-rf-compare="plan-options">Compare options</button>';
    }
    return '';
}

/** The card for a spec's or a plan's "Decisions needed", written "Review this first" before. */
export function renderReviewFirst(rows: FieldRow[], hasOptions: boolean, inPlan: boolean): string {
    const kind = rows.some((r) => FIELDS.find((f) => f.id === r.id)!.kind === 'understand') ? 'understand' : 'solve';
    const body = rows.map((r) => {
        const asked = inPlan && r.id === 'decide' ? planQuestionOf(`Decide: ${r.text}`) : undefined;
        const compare = rowActions(r, hasOptions);
        const actions = asked ? answerButtons(asked.answers) + (asked.answers.length ? '' : compare) : compare;
        // A row with a line is a commentable line, so an Overrule or Answer comment mounts under it.
        const line = r.line > 0;
        return `<div class="sk-rf-row${line ? ' line' : ''}" data-field="${r.id}"${asked ? ' data-waiting="true"' : ''}${lineAttr(r.line)}><span class="sk-rf-label">${escapeHtml(r.label)}</span><div class="sk-rf-text line-content">${parseInline(asked?.question ?? r.text)}</div>${actions ? `<div class="sk-rf-actions">${actions}</div>` : ''}${line ? '<div class="line-comment-slot"></div>' : ''}</div>`;
    }).join('');
    return `<section class="sk-rf" data-kind="${kind}" id="decisions-needed" data-toc="Decisions needed"><div class="sk-rf-head"><span class="sk-rf-title">Decisions needed</span><span class="sk-rf-meta">${inPlan ? 'Plan' : 'Spec'}</span></div>${body}</section>`;
}

export function preprocessReviewFirst(markdown: string, source = markdown): string {
    const lines = markdown.split('\n');
    const at = lines.findIndex((l) => REVIEW_HEADING.test(l));
    if (at < 0) return markdown;
    let end = at + 1;
    while (end < lines.length && !ANY_HEADING.test(lines[end]!)) end++;

    const src = source.split('\n');
    const rows: FieldRow[] = [];
    for (let i = at + 1; i < end; i++) {
        const raw = lines[i]!;
        const m = raw.match(FIELD_LINE);
        if (m) {
            const field = FIELDS.find((f) => f.label.toLowerCase() === m[1]!.toLowerCase())!;
            rows.push({ id: field.id, label: field.label, text: m[2]!.trim(), line: lineOf(src, raw) });
        } else if (raw.trim() && rows.length) {
            rows[rows.length - 1]!.text += ` ${raw.trim()}`;
        }
    }
    if (!rows.length) return markdown;
    const group = findOptionGroup(lines);
    const hasOptions = !!group && !group.settled;
    return [...lines.slice(0, at), emit(renderReviewFirst(rows, hasOptions, lines.some((l) => PLAN_DOC.test(l)))), ...lines.slice(end)].join('\n');
}


interface Picture {
    lang: string;
    code: string;
}

export interface PlanOption {
    letter: string;
    name: string;
    line: string;
    cost: string;
    costLabel: 'Costs' | 'Why not';
    recommended: boolean;
    picture?: Picture;
    sourceLine: number;
    raw: string;
}

const ONE_WAY = /^\s*(?:[-*+]\s+)?\*{0,2}One way\*{0,2}\s*:\s*\*{0,2}\s*(.+)$/i;
const NOT_WAY = /^\s*(?:[-*+]\s+)?\*{0,2}Not ([^:*]+?)\*{0,2}\s*:\s*\*{0,2}\s*(.+)$/;
const LETTERED = /^\s*(?:[-*+]\s+|#{3,4}[ \t]+)?\*{0,2}(?:Option\s+([A-F])\b[.)]?|([A-F])[.)])\s*(?:[—–-]\s*)?([^:*]*?)\*{0,2}\s*:\s*\*{0,2}\s*(.+)$/;

interface OptionGroup {
    start: number;
    end: number;
    options: PlanOption[];
    /** A "One way" group: the plan already chose, so nothing is left to pick. */
    settled: boolean;
}

function splitFirstSentence(text: string): [string, string] {
    const m = text.match(/^(.+?[.!?])\s+(.+)$/);
    return m ? [m[1]!, m[2]!] : [text, ''];
}

function splitCost(text: string): [string, string] {
    const m = text.match(/^(.*?)\s*\**Costs?\**\s*:?\s+(.+)$/i);
    return m ? [m[1]!.replace(/[\s;,—–-]+$/, ''), m[2]!] : [text, ''];
}

/** A fenced block right under an option line is that option's picture. */
function readPicture(lines: string[], from: number): { picture: Picture; next: number } | null {
    let i = from;
    while (i < lines.length && !lines[i]!.trim()) i++;
    const open = lines[i]?.match(/^\s*(```|~~~)\s*([\w-]*)/);
    if (!open) return null;
    let j = i + 1;
    while (j < lines.length && !lines[j]!.trimStart().startsWith(open[1]!)) j++;
    return { picture: { lang: open[2]!.toLowerCase(), code: lines.slice(i + 1, j).join('\n') }, next: j + 1 };
}

/** The plan's "One way" and "Not …" lines, or its lettered options: the first run of two or more. Null outside a plan. */
export function findOptionGroup(lines: string[]): OptionGroup | null {
    if (!lines.some((l) => PLAN_DOC.test(l))) return null;
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
        if (FENCE.test(lines[i]!)) { inFence = !inFence; continue; }
        if (inFence) continue;
        const one = lines[i]!.match(ONE_WAY);
        const lettered = lines[i]!.match(LETTERED);
        if (!one && !lettered) continue;

        const options: PlanOption[] = [];
        let j = i;
        while (j < lines.length) {
            const raw = lines[j]!;
            if (!raw.trim()) { j++; continue; }
            const letter = String.fromCharCode(65 + options.length);
            let option: PlanOption | null = null;
            const o = one && !options.length ? raw.match(ONE_WAY) : null;
            const n = one && options.length ? raw.match(NOT_WAY) : null;
            const l = lettered ? raw.match(LETTERED) : null;
            if (o) {
                const [name, rest] = splitFirstSentence(o[1]!.trim());
                const [line, cost] = splitCost(rest);
                option = { letter, name, line, cost, costLabel: 'Costs', recommended: true, sourceLine: 0, raw };
            } else if (n) {
                const alt = n[1]!.trim();
                option = { letter, name: alt.charAt(0).toUpperCase() + alt.slice(1), line: '', cost: n[2]!.trim(), costLabel: 'Why not', recommended: false, sourceLine: 0, raw };
            } else if (l) {
                const text = l[4]!.trim();
                const recommended = /\(recommended\)|\brecommended\b/i.test(`${l[3]} ${text}`);
                const clean = (s: string) => s.replace(/\s*\((?:recommended)\)\s*/gi, ' ').trim();
                const named = clean(l[3]!);
                const [first, rest] = named ? [named, clean(text)] : splitFirstSentence(clean(text));
                const [line, cost] = splitCost(rest);
                option = { letter: (l[1] ?? l[2])!, name: first, line, cost, costLabel: 'Costs', recommended, sourceLine: 0, raw };
            }
            if (!option) break;
            const pic = readPicture(lines, j + 1);
            if (pic) { option.picture = pic.picture; j = pic.next; } else j++;
            options.push(option);
        }
        while (j > i && !lines[j - 1]!.trim()) j--;
        if (options.length >= 2) return { start: i, end: j, options, settled: !!one };
        i = Math.max(i, j - 1);
    }
    return null;
}

const OPEN_ICON = '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9"/></svg>';

// The card is one emitted line: a raw line break would split it, and the renderer would wrap each code line as a commentable line.
const pictureCode = (code: string) => escapeHtml(code).replace(/\r?\n/g, '&#10;');

function pictureHtml(p: Picture): string {
    if (p.lang === 'mermaid') return `<div class="mermaid-container"><pre class="mermaid">${pictureCode(p.code)}</pre></div>`;
    return `<pre class="sk-dc-pre"><code>${pictureCode(p.code)}</code></pre>`;
}

function optionText(o: PlanOption): string {
    const line = o.line ? `<p class="sk-dc-line">${parseInline(o.line)}</p>` : '';
    const cost = o.cost ? `<p class="sk-dc-cost"><strong>${o.costLabel}</strong> ${parseInline(o.cost)}</p>` : '';
    return line + cost;
}

function optionCard(o: PlanOption): string {
    const thumb = o.picture
        ? `<div class="sk-dc-thumb" data-dc-thumb="${o.letter}"><div class="sk-dc-picture" data-dc-picture="${o.letter}">${pictureHtml(o.picture)}</div><button type="button" class="sk-dc-open" data-dc-open="${o.letter}" aria-label="Open the picture of option ${o.letter}">${OPEN_ICON}</button></div>`
        : '';
    const badge = o.recommended ? '<span class="sk-dc-badge">Recommended</span>' : '';
    return `<article class="sk-dc-card" data-option="${o.letter}"${lineAttr(o.sourceLine)}>${thumb}<div class="sk-dc-body"><div class="sk-dc-meta"><span class="sk-dc-letter">Option ${o.letter}</span>${badge}</div><p class="sk-dc-name">${parseInline(o.name)}</p>${optionText(o)}</div><label class="sk-dc-pick"><input type="radio" name="sk-dc-pick" value="${o.letter}" data-dc-pick><span class="sk-dc-pick-text">Pick option ${o.letter}</span></label></article>`;
}

/** A plan that already chose: the approach as one card and the alternatives as a list, with nothing to pick. */
function renderSettledCard([chosen, ...dropped]: PlanOption[]): string {
    const picture = (o: PlanOption) => (o.picture ? `<div class="sk-dc-picture">${pictureHtml(o.picture)}</div>` : '');
    const rows = dropped.map((o) => `<li${lineAttr(o.sourceLine)}><strong>${parseInline(o.name)}</strong> ${parseInline(o.cost)}${picture(o)}</li>`).join('');
    return `<section class="sk-dc" id="plan-options" data-toc="Approach"><div class="sk-dc-head"><span class="sk-dc-title">Approach</span></div><article class="sk-dc-chosen"${lineAttr(chosen!.sourceLine)}><p class="sk-dc-name">${parseInline(chosen!.name)}</p>${optionText(chosen!)}${picture(chosen!)}</article><div class="sk-dc-dropped"><span class="sk-dc-dropped-title">Considered and dropped</span><ul>${rows}</ul></div></section>`;
}

/** Options side by side, each with its picture as a thumbnail that opens full width, and one radio to pick. */
export function renderDecisionCard(options: PlanOption[], settled = false): string {
    if (settled) return renderSettledCard(options);
    const opened = options.some((o) => o.picture)
        ? '<div class="sk-dc-opened" data-dc-panel><div class="sk-dc-opened-head"><span class="sk-dc-opened-title" data-dc-title></span><button type="button" class="ghost sk-dc-close" data-dc-close>Close</button></div><div class="sk-dc-opened-body" data-dc-body></div></div>'
        : '';
    return `<section class="sk-dc" id="plan-options" data-toc="Options"><div class="sk-dc-head"><span class="sk-dc-title">Ways to make the change</span><span class="sk-dc-hint">Pick one</span></div><div class="sk-dc-grid" data-count="${options.length}" role="radiogroup" aria-label="Ways to make the change">${options.map(optionCard).join('')}${opened}</div></section>`;
}

/** Lifts the options out of their section and puts the card at the end of it, so the section keeps reading as prose. */
export function preprocessOptions(markdown: string, source = markdown): string {
    const lines = markdown.split('\n');
    const group = findOptionGroup(lines);
    if (!group) return markdown;
    const src = source.split('\n');
    for (const o of group.options) o.sourceLine = lineOf(src, o.raw);
    let sectionEnd = group.end;
    while (sectionEnd < lines.length && !ANY_HEADING.test(lines[sectionEnd]!)) sectionEnd++;
    return [
        ...lines.slice(0, group.start),
        ...lines.slice(group.end, sectionEnd),
        emit(renderDecisionCard(group.options, group.settled)),
        ...lines.slice(sectionEnd),
    ].join('\n');
}


export type StepState = 'pass' | 'fail' | 'skip' | '';

export interface VerifyStep {
    n: number;
    doText: string;
    see: string;
    state: StepState;
    note: string;
    line: number;
}

const STEP = /^\s*[-*][ \t]+\[([ xX])\][ \t]+\*\*Do:\*\*\s*(.*?)\s*(?:\*\*See:\*\*\s*(.*))?$/;
const SEE = /^\s+\*\*See:\*\*\s*(.+)$/;
const FAILED_HEADING = /^#{2,3}[ \t]+What did not work\b/i;
const SKIPPED_HEADING = /^#{2,3}[ \t]+Skipped[ \t]*$/i;
const FAILED_ENTRY = /^\s*[-*][ \t]+\*{0,2}Step\s+(\d+)\*{0,2}\s*[:.—–-]?\*{0,2}\s*(.+)$/i;
const VERIFY_DOC = /^#[ \t]+Verify by hand\b/im;
/** Above this many steps the list folds, so the rows that need a person stay in view. */
const FOLD_OVER = 5;
const FOLD_KEEP = 3;

const PASS_ICON = '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3 8.5l3.2 3.2L13 4.8"/></svg>';
const FAIL_ICON = '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4 4l8 8M12 4l-8 8"/></svg>';

const pad = (n: number) => String(n).padStart(2, '0');

export function verifyCounts(steps: VerifyStep[]): { pass: number; fail: number; skip: number; open: number; started: boolean } {
    const pass = steps.filter((s) => s.state === 'pass').length;
    const fail = steps.filter((s) => s.state === 'fail').length;
    const skip = steps.filter((s) => s.state === 'skip').length;
    return { pass, fail, skip, open: steps.length - pass - fail - skip, started: pass + fail + skip > 0 };
}

function countsHtml(steps: VerifyStep[]): string {
    const c = verifyCounts(steps);
    if (!c.started) return `${steps.length} steps · 0 checked`;
    const parts = [`<span class="sk-vc-count" data-kind="pass">${c.pass} pass</span>`, `<span class="sk-vc-count" data-kind="fail">${c.fail} fail</span>`];
    if (c.skip) parts.push(`<span class="sk-vc-count" data-kind="skip">${c.skip} skipped</span>`);
    if (c.open) parts.push(`<span class="sk-vc-count" data-kind="open">${c.open} not run</span>`);
    return parts.join('');
}

/** Which rows start folded: past the first three before anything is marked, the passed ones after. */
export function foldedSteps(steps: VerifyStep[]): Set<number> {
    if (steps.length <= FOLD_OVER) return new Set();
    if (!verifyCounts(steps).started) return new Set(steps.slice(FOLD_KEEP).map((s) => s.n));
    const folded = steps.slice(1).filter((s) => s.state === 'pass').map((s) => s.n);
    return folded.length >= 2 ? new Set(folded) : new Set();
}

function stepRow(s: VerifyStep, interactive: boolean, folded: boolean): string {
    const see = s.see ? `<p class="sk-vc-see">See: ${parseInline(s.see)}</p>` : '';
    const skipped = s.state === 'skip';
    const note = s.note
        ? `<div class="sk-vc-note sk-vc-note--${skipped ? 'skip' : 'fail'}"><span class="sk-vc-note-label">${skipped ? 'Skipped' : 'What did not work'}</span><p>${parseInline(s.note)}</p></div>`
        : '';
    const notRun = interactive ? `<span class="sk-vc-notrun">${unverifiedPill('not-run')}</span>` : '';
    const actions = interactive
        ? `<div class="sk-vc-actions"><button type="button" class="secondary sk-vc-btn" data-vc-result="pass" aria-pressed="${s.state === 'pass'}">${PASS_ICON}Pass</button><button type="button" class="secondary sk-vc-btn" data-vc-result="fail" aria-pressed="${s.state === 'fail'}">${FAIL_ICON}Fail</button><button type="button" class="secondary sk-vc-btn" data-vc-result="skip" aria-pressed="${skipped}">Skip</button></div>`
        : '';
    return `<li class="sk-vc-row" data-step="${s.n}" data-state="${s.state}" data-saved="${s.state}"${folded ? ' data-folded="true"' : ''}${lineAttr(s.line)}><span class="sk-vc-num">${pad(s.n)}</span><div class="sk-vc-main"><p class="sk-vc-do">${parseInline(s.doText)}${notRun}</p>${see}${note}</div>${actions}</li>`;
}

/** One list per group of steps, with Pass, Fail and Skip when the document is verify.md. The first holds the total, the last the loose notes and the fix button. */
export function renderVerifyChecklists(groups: VerifyStep[][], interactive: boolean, looseNotes: string[] = []): string[] {
    const all = groups.flat();
    const begun = verifyCounts(all).started;
    return groups.map((steps, g) => {
        const first = g === 0;
        const last = g === groups.length - 1;
        const folded = interactive ? foldedSteps(steps) : new Set<number>();
        const started = verifyCounts(steps).started;
        const rows: string[] = [];
        for (let i = 0; i < steps.length; i++) {
            const s = steps[i]!;
            const isFolded = folded.has(s.n);
            if (isFolded && started && !folded.has(steps[i - 1]?.n ?? -1)) {
                let end = s;
                for (let j = i + 1; j < steps.length && folded.has(steps[j]!.n); j++) end = steps[j]!;
                const span = end === s ? `${pad(s.n)} passed` : `${pad(s.n)} to ${pad(end.n)} passed`;
                rows.push(`<li class="sk-vc-fold"><span class="sk-vc-fold-text">${span}</span><button type="button" class="sk-vc-showall" data-vc-showall>Show all ${steps.length} steps</button></li>`);
            }
            rows.push(stepRow(s, interactive, isFolded));
        }
        const empty = first && interactive
            ? '<p class="sk-vc-empty"><strong>Nothing checked yet.</strong> Run the app, try each step, then mark it Pass, Fail or Skip.</p>'
            : '';
        const loose = last && looseNotes.length
            ? `<div class="sk-vc-note sk-vc-note--loose"><span class="sk-vc-note-label">What did not work</span>${looseNotes.map((n) => `<p>${parseInline(n)}</p>`).join('')}</div>`
            : '';
        const more = folded.size
            ? `<div class="sk-vc-foot"><button type="button" class="sk-vc-showall" data-vc-showall>Show all ${steps.length} steps</button><span class="sk-vc-more">${started ? `${verifyCounts(steps).pass} passed` : `${folded.size} more`}</span></div>`
            : '';
        const fix = last && interactive && all.some((s) => s.state === 'fail')
            ? '<div class="sk-vc-fix"><button type="button" class="secondary" data-vc-fix>Fix failed steps</button></div>'
            : '';
        const counts = interactive ? `<span class="sk-vc-counts" data-vc-counts>${countsHtml(all)}</span>` : `<span class="sk-vc-counts">${all.length} steps</span>`;
        const head = first ? `<div class="sk-vc-head"><span class="sk-vc-title">Check by hand</span>${counts}</div>` : '';
        const anchor = first ? ' id="check-by-hand" data-toc="Check by hand"' : '';
        return `<section class="sk-vc"${anchor} data-interactive="${interactive}" data-started="${begun}">${head}${empty}<ol class="sk-vc-list">${rows.join('')}</ol>${more}${loose}${fix}</section>`;
    });
}

const CHECKLIST = '\u0000CHECKLIST\u0000';

interface VerifyDoc { steps: VerifyStep[]; groups: VerifyStep[][]; looseNotes: string[]; interactive: boolean; out: string[] }

/** Every do-this, see-that step with what a person marked it, grouped by list and numbered through the document; null when there is none. */
export function readVerifyDoc(markdown: string, source = markdown): VerifyDoc | null {
    const interactive = VERIFY_DOC.test(markdown);
    const lines = markdown.split(/\r?\n/);
    const src = source.split(/\r?\n/);
    const steps: VerifyStep[] = [];
    const groups: VerifyStep[][] = [];
    let group: VerifyStep[] | null = null;
    let out: string[] = [];
    let inFence = false;
    let cursor = 0;
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i]!;
        if (FENCE.test(raw)) inFence = !inFence;
        const m = inFence ? null : raw.match(STEP);
        if (!m) {
            if (raw.trim()) group = null;
            out.push(raw);
            continue;
        }
        if (!group) {
            groups.push(group = []);
            out.push(CHECKLIST);
        }
        let see = (m[3] ?? '').trim();
        const next = lines[i + 1]?.match(SEE);
        if (next && !see) { see = next[1]!.trim(); i++; }
        const line = lineOf(src, raw, cursor);
        if (line) cursor = line;
        const step: VerifyStep = { n: steps.length + 1, doText: m[2]!.trim(), see, state: m[1] === ' ' ? '' : 'pass', note: '', line };
        steps.push(step);
        group.push(step);
    }
    if (!groups.length) return null;

    const looseNotes: string[] = [];
    if (interactive) {
        for (const [heading, state] of [[SKIPPED_HEADING, 'skip'], [FAILED_HEADING, 'fail']] as const) {
            const at = out.findIndex((l) => heading.test(l));
            if (at < 0) continue;
            let stop = at + 1;
            while (stop < out.length && !ANY_HEADING.test(out[stop]!)) stop++;
            const unmatched: string[] = [];
            for (const l of out.slice(at + 1, stop)) {
                const f = l.match(FAILED_ENTRY);
                const step = f ? steps[Number(f[1]) - 1] : undefined;
                if (f && step) { step.state = state; step.note = f[2]!.trim(); continue; }
                const text = l.replace(/^\s*[-*][ \t]+/, '').trim();
                if (!text || /^_?\(leave empty/i.test(text)) continue;
                if (state === 'fail' && l !== CHECKLIST) looseNotes.push(text);
                else unmatched.push(l);
            }
            // A skip line that names no step stays on the page as written.
            const kept = unmatched.length ? [out[at]!, '', ...unmatched, ''] : [];
            out = [...out.slice(0, at), ...kept, ...out.slice(stop)];
        }
    }
    return { steps, groups, looseNotes, interactive, out };
}

export function preprocessVerifyChecklist(markdown: string, source = markdown): string {
    const doc = readVerifyDoc(markdown, source);
    if (!doc) return markdown;
    const lists = renderVerifyChecklists(doc.groups, doc.interactive, doc.looseNotes).map(emit);
    return doc.out.map((l) => (l === CHECKLIST ? lists.shift()! : l)).join('\n');
}
