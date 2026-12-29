/**
 * Ledger spec document: turns a spec.md into SpecHeader, StoryIndex, StoryCard,
 * RequirementRow, SuccessCriteria, EdgeCaseList, AssumptionList, EntityGlossary,
 * ClarificationList and the request. Works on stock spec-kit text alone; a
 * tasks.md, when the viewer has one, adds progress, coverage and "built by".
 *
 * Each component is one HTML line (the renderer passes such lines through and
 * wraps them as commentable lines). Every repository string goes through
 * escapeHtml or parseInline.
 */

import { escapeHtml, parseInline } from '../inline';
import { formatReportDate } from '../../reports/reportMeta';
import { chipChars, foldSection, idChip, idColumn, partOf, priorityMark, refAnchor, sectionHeading, slugForId, statusDot, textChars, type Family, type Status } from './primitives';
import { renderRequest } from './request';
import {
    emptyModel, idsIn, inputEnd, isSpecDocument, parseTasks, scenarioFor, splitScenario, unwrapInput,
    type SpecAssumption, type SpecEdge, type SpecModel, type SpecStory, type SpecTask,
} from './specModel';

export const SPEC_LEDGER_LINE = /^<div (?:data-src="[^"]*" )?class="lg-sp[ "]/;

const FOLD_AFTER = 2;

let tasks: SpecTask[] = [];
let recordedRequest = '';

/** Give the spec components the tasks.md that belongs to the spec (or none). */
export function setSpecLedgerTasks(tasksMarkdown: string | null | undefined): void {
    tasks = tasksMarkdown ? parseTasks(tasksMarkdown) : [];
}

/** Give the spec page the request its record holds; the document's own `**Input**` goes before it. */
export function setSpecRequest(request: string | null | undefined): void {
    recordedRequest = request ?? '';
}

const inl = (text: string): string => parseInline(text.trim());

function plural(n: number, one: string, many = `${one}s`): string {
    return `${n} ${n === 1 ? one : many}`;
}

const ANCHOR_KIND: [string, Family, string][] = [
    ['lg-sp-story', 'story', 'User story'],
    ['lg-sp-req', 'req', 'Requirement'],
    ['lg-sp-sc', 'req', 'Success criterion'],
    ['lg-sp-edge', 'guard', 'Edge case'],
    ['lg-sp-assume', 'guard', 'Assumption'],
];

/** `column` is the row's id column, sized over its whole list so every row of it lines up. */
function root(cls: string, inner: string, id?: string, column = ''): string {
    const kind = ANCHOR_KIND.find(([c]) => cls.split(' ').includes(c));
    const anchor = id ? ` ${refAnchor(id, kind ? { family: kind[1], label: kind[2] } : {})}` : '';
    return `<div class="lg-sp ${cls}"${anchor}><div class="lg-sp-grid"${column}>${inner}</div></div>`;
}

const columnFor = (rows: { id: string }[], chars = textChars): string => idColumn(...rows.map((row) => chars(row.id)));

/** Names the file line a comment on this row goes to, for a row the page draws away from its place in the file. */
function from(html: string, line: string): string {
    return html.replace('<div ', `<div data-src="${encodeURIComponent(line.trim()).replace(/\*/g, '%2A')}" `);
}

function emphasizeModals(html: string): string {
    return html.split(/(<[^>]+>)/).map((part) => part.startsWith('<') ? part : part.replace(/\b(MUST NOT|MUST|SHOULD NOT|SHOULD|SHALL NOT|SHALL)\b/g, '<strong>$1</strong>')).join('');
}

function emphasizeNumbers(html: string): string {
    return html.split(/(<[^>]+>)/).map((part) => part.startsWith('<') ? part : part.replace(/(?<![\w-])(\d+(?:[.,]\d+)?(?:%|\s+(?:seconds?|minutes?|ms|hours?|days?|MB|GB)\b)?)/g, '<strong class="lg-sp-num">$1</strong>')).join('');
}

function status(kind: Status, word: string): string {
    return `<span class="lg-sp-status">${statusDot(kind)}${escapeHtml(word)}</span>`;
}

function chips(ids: string[], limit = 6): string {
    const shown = ids.slice(0, limit).map((id) => idChip(id));
    const rest = ids.length > limit ? `<span class="lg-sp-note">+${ids.length - limit}</span>` : '';
    return shown.join(' ') + rest;
}

const taskIds = (list: SpecTask[]): string[] => list.map((t) => t.id).sort();

function mentions(text: string, id: string): boolean {
    return new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(text);
}

function sectionHead(label: string, count: number, tail = ''): string {
    return `<div class="lg-sp lg-sp-head" data-toc="${escapeHtml(label)}">${sectionHeading(label, count || undefined, tail)}</div>`;
}

/** The id lane of a row: the document's own id, or a mark when it gives none. */
function idLane(id: string): string {
    return id ? `<span class="lg-sp-id">${escapeHtml(id)}</span>` : '<span class="lg-sp-id"><i class="lg-sp-square"></i></span>';
}

/** The status lane of a row; a row with nothing to say has none, so its text takes the full width. */
function trailLane(html: string): string {
    return html && `<span class="lg-sp-trail">${html}</span>`;
}

const EDGE_OR_ASSUMPTION = '(?:(?:EC|EDGE|AS|ASM)-|[EA]-?)\\d{1,4}';
const OWN_ID = new RegExp(`^(?:\\*\\*\\[?(${EDGE_OR_ASSUMPTION})\\]?:?\\*\\*:?|(${EDGE_OR_ASSUMPTION}):)\\s*`);

/** Splits a bullet's own id from its text; empty when it has none, and never a requirement's id it only cites. */
function ownId(text: string): { id: string; text: string } {
    const m = text.match(OWN_ID);
    return m ? { id: m[1] ?? m[2]!, text: text.slice(m[0].length) } : { id: '', text };
}

/* ---------- header and index ---------- */

function progress(done: number, total: number): string {
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `<span class="lg-sp-bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="lg-sp-count">${done} of ${total}</span>`;
}

function slug(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function renderSpecHeader(model: SpecModel): string {
    const meta = [model.branch, model.created ? `Created ${formatReportDate(model.created) ?? model.created}` : ''].filter(Boolean)
        .map((text) => `<span>${escapeHtml(text)}</span>`).concat(model.status ? `<span class="lg-sp-statuschip">${escapeHtml(model.status)}</span>` : '').filter(Boolean).join(' · ');
    return root('lg-sp-header',
        `<h1 class="lg-sp-title" id="${slug(model.title) || 'spec'}">${inl(model.title)}</h1>` +
        (meta && `<div class="lg-sp-meta">${meta}</div>`));
}

/** What the feature changes: the first sentence carries the weight, the rest follows. */
export function renderOpening(text: string): string {
    const [, lead, rest] = text.match(/^(.+?[.!?])\s+(?=[^a-z])(.+)$/) ?? [];
    return root('lg-sp-opening', `<p class="lg-sp-lead">${inl(lead ?? text)}</p>${rest ? `<p>${inl(rest)}</p>` : ''}`);
}

function storyProgress(story: SpecStory): { done: number; total: number } | null {
    const mine = tasks.filter((t) => t.story === story.n);
    return mine.length ? { done: mine.filter((t) => t.done).length, total: mine.length } : null;
}

export function renderStoryIndex(model: SpecModel): string {
    if (model.stories.length === 0) return '';
    const p1 = model.stories.filter((s) => s.priority === 1).length;
    const tail = partOf(p1, model.stories.length, `${p1 === 1 ? 'one is' : `${p1} are`} P1`);
    // A list of one repeats the card right under it.
    const rows = model.stories.length === 1 ? '' : model.stories.map((s) => {
        return `<a class="lg-sp-index-row" href="#${slugForId(s.id)}" data-ref="${escapeHtml(s.id)}"><span class="lg-fam-story"><span class="lg-chip">${escapeHtml(s.id)}</span></span>` +
            `<span class="lg-sp-rowtitle">${inl(s.title)}</span>${trailLane(s.priority ? priorityMark(s.priority) : '')}</a>`;
    }).join('');
    const heading = sectionHeading('User stories', model.stories.length, tail);
    const list = `<div class="lg-sp-grid"${columnFor(model.stories, chipChars)}>${rows}</div>`;
    return `<div class="lg-sp lg-sp-index" data-toc="User stories">${rows ? foldSection(heading, list) : heading}</div>`;
}

/* ---------- story card ---------- */

function scenarioHtml(scenario: string): string {
    const rows = splitScenario(scenario).map((step) => {
        const kw = step.kw ? `<span class="lg-sp-kw lg-sp-kw--${step.kw}">${step.kw[0]!.toUpperCase()}${step.kw.slice(1)}</span>` : '<span class="lg-sp-kw"></span>';
        return `<div class="lg-sp-step">${kw}<span class="lg-sp-steptext">${inl(step.text)}</span></div>`;
    }).join('');
    return `<div class="lg-sp-scn">${rows}</div>`;
}

export function renderStoryCard(story: SpecStory, model: SpecModel): string {
    const pr = storyProgress(story);
    const trail = pr ? `<div class="lg-sp-headtrail"><span class="lg-sp-prog">${progress(pr.done, pr.total)}</span></div>` : '';
    const why = story.why ? `<div class="lg-sp-why"><span class="lg-sp-whylabel">WHY${story.priority ? ` P${story.priority}` : ''}</span> ${inl(story.why)}</div>` : '';
    const test = story.test
        ? `<div class="lg-sp-test lg-fam-story lg-wash"><div class="lg-sp-testlabel">Test it alone</div><div>${inl(story.test)}</div></div>`
        // A short spec writes no tests at all, so only a story that lacks what its neighbours have is a gap.
        : model.stories.some((s) => s.test) ? `<div class="lg-sp-notest">${statusDot('warn')}No independent test written.</div>` : '';
    // A fold that hides one scenario costs a press and saves no room.
    const visible = story.scenarios.length === FOLD_AFTER + 1 ? FOLD_AFTER + 1 : FOLD_AFTER;
    const shown = story.scenarios.slice(0, visible).map(scenarioHtml).join('');
    const hidden = story.scenarios.slice(visible);
    const fold = hidden.length
        ? `<details class="lg-sp-fold"><summary><span class="lg-sp-more">${plural(hidden.length, 'more scenario')}</span><span class="lg-sp-less">Hide ${plural(hidden.length, 'other scenario')}</span></summary>${hidden.map(scenarioHtml).join('')}</details>`
        : '';
    const requires = idsIn(story.raw).filter((id) => !id.startsWith('SC-'));
    const proves = model.criteria.filter((c) => mentions(c.text, story.id) || new RegExp(`User Story ${story.n}\\b`, 'i').test(c.text)).map((c) => c.id);
    const mine = tasks.filter((t) => t.story === story.n);
    const links: string[] = [];
    if (requires.length) links.push(`<span class="lg-sp-linkgroup"><span class="lg-sp-note">Requires</span> ${chips(requires)}</span>`);
    if (proves.length) links.push(`<span class="lg-sp-linkgroup"><span class="lg-sp-note">Proved by</span> ${chips(proves)}</span>`);
    if (mine.length) links.push(`<span class="lg-sp-linkgroup"><span class="lg-sp-note">Built by</span> ${chips(taskIds(mine), 3)}</span>`);
    else if (tasks.some((t) => t.story)) links.push('<span class="lg-sp-linkgroup"><span class="lg-sp-note">Built by no tasks yet</span></span>');
    return root('lg-sp-story lg-fam-story',
        `<div class="lg-sp-lane"><span class="lg-chip">${escapeHtml(story.id)}</span>${story.priority ? priorityMark(story.priority) : ''}</div>` +
        `<div class="lg-sp-body"><div class="lg-sp-titlerow"><h3 class="lg-sp-storytitle">${inl(story.title)}</h3>${trail}</div>` +
        `${story.desc ? `<div class="lg-sp-desc">${inl(story.desc)}</div>` : ''}${why}${test}` +
        `${shown}${fold}${links.length ? `<div class="lg-sp-links">${links.join('')}</div>` : ''}</div>`,
        story.id, columnFor(model.stories, chipChars));
}

/* ---------- requirement, criteria ---------- */

function referencedBy(id: string, model: SpecModel): string {
    const refs: string[] = [];
    model.stories.filter((s) => mentions(s.raw, id)).forEach((s) => refs.push(idChip(s.id, { title: s.title })));
    model.criteria.filter((c) => c.id !== id && mentions(c.text, id)).forEach((c) => refs.push(idChip(c.id)));
    const t = tasks.filter((task) => task.refs.includes(id));
    if (t.length) refs.push(chips(taskIds(t), 3));
    return refs.length ? `<span class="lg-sp-note">Referenced by</span> ${refs.join(' ')}` : '';
}

export function renderRequirement(id: string, text: string, model: SpecModel): string {
    const t = tasks.filter((task) => task.refs.includes(id));
    const done = t.filter((task) => task.done).length;
    // A tasks file that names no requirement says nothing about any of them, so a missing one is not a gap.
    const missing = t.length === 0 && tasks.some((task) => task.refs.some((ref) => !/^(?:SC|US)-/.test(ref)));
    let trail = '';
    if (t.length && done === t.length) trail = `${status('done', 'Covered')}<span class="lg-sp-note">${plural(t.length, 'task')}</span>`;
    else if (t.length) trail = `${status('todo', 'Planned')}<span class="lg-sp-note">${done} of ${plural(t.length, 'task')}</span>`;
    else if (missing) trail = status('warn', 'Untested');
    const by = referencedBy(id, model);
    const gap = missing ? ' <span class="lg-sp-note">· no task builds it</span>' : '';
    return root('lg-sp-row lg-sp-req lg-fam-req',
        `<span class="lg-sp-id">${escapeHtml(id)}</span>` +
        `<span class="lg-sp-main"><span class="lg-sp-text">${emphasizeModals(inl(text))}</span>${by || gap ? `<span class="lg-sp-sub">${by}${gap}</span>` : ''}</span>` +
        trailLane(trail), id, columnFor(model.reqs));
}

export function renderUnresolved(id: string, model: SpecModel): string {
    const by = model.stories.filter((s) => mentions(s.raw, id)).map((s) => s.id);
    const named = by.length ? `Named by ${by.join(', ')} but not found in this spec.` : 'Named but not found in this spec.';
    return root('lg-sp-row lg-sp-unresolved',
        `<span class="lg-sp-id lg-sp-id--missing">${escapeHtml(id)}</span>` +
        `<span class="lg-sp-main"><span class="lg-sp-text">${escapeHtml(named)}</span><span class="lg-sp-sub">Not a link: there is nowhere to jump to.</span></span>` +
        '<span class="lg-sp-trail"><span class="lg-sp-note">unresolved</span></span>', undefined, columnFor([...model.reqs, { id }]));
}

export function renderCriterion(id: string, text: string, model: SpecModel): string {
    const withdrawn = /~~|\(withdrawn/i.test(text);
    const body = inl(text.replace(/\*?\(withdrawn[^)]*\)\*?/i, ''));
    const proves = [...model.stories.filter((s) => mentions(text, s.id) || mentions(text, `US-${s.n}`)).map((s) => s.id), ...idsIn(text).filter((r) => r !== id)];
    const sub = !withdrawn && proves.length ? `<span class="lg-sp-sub"><span class="lg-sp-note">Proves</span> ${chips(proves)}</span>` : '';
    return root(`lg-sp-row lg-sp-sc lg-fam-req${withdrawn ? ' lg-sp-withdrawn' : ''}`,
        `<span class="lg-sp-id">${escapeHtml(id)}</span>` +
        `<span class="lg-sp-main"><span class="lg-sp-text">${withdrawn ? body : emphasizeNumbers(body)}</span>${sub}</span>` +
        trailLane(withdrawn ? '<span class="lg-sp-note">withdrawn</span>' : ''), id, columnFor(model.criteria));
}

/* ---------- edge cases, assumptions, entities ---------- */

export function renderEdge(edge: SpecEdge, model: SpecModel): string {
    const hit = scenarioFor(edge, model.stories);
    const trail = hit
        ? `${status('done', 'Covered by a scenario')}<span class="lg-sp-note">${idChip(hit.id, { title: hit.title })}</span>`
        : '';
    return root('lg-sp-row lg-sp-edge lg-fam-guard',
        idLane(edge.id) +
        `<span class="lg-sp-main"><span class="lg-sp-text lg-sp-strong">${inl(edge.trigger)}</span>` +
        `${edge.outcome ? `<span class="lg-sp-sub">→ ${inl(edge.outcome)}</span>` : ''}</span>` +
        trailLane(trail), edge.id, columnFor(model.edges));
}

export function renderAssumption(a: SpecAssumption, model: SpecModel): string {
    const { id, text, confirmed, question } = a;
    // "Assumed" on every row only repeats the heading.
    const allAssumed = model.assumptions.every((x) => !x.confirmed);
    const trail = confirmed ? `${status('done', 'Confirmed')}${question ? `<span class="lg-sp-note">${escapeHtml(question)}</span>` : ''}` : allAssumed ? '' : status('todo', 'Assumed');
    return root('lg-sp-row lg-sp-assume lg-fam-guard',
        idLane(id) +
        `<span class="lg-sp-main"><span class="lg-sp-text">${emphasizeNumbers(inl(text))}</span></span>` +
        trailLane(trail), id, columnFor(model.assumptions));
}

export function renderEntity(name: string, desc: string, model: SpecModel): string {
    const key = name.toLowerCase();
    const users = key.length >= 4 ? model.reqs.filter((r) => r.text.toLowerCase().includes(key)).map((r) => r.id) : [];
    const used = users.length ? `<span class="lg-sp-note">used by</span> ${chips(users, 4)}` : '';
    return root('lg-sp-row lg-sp-entity lg-fam-data',
        '<span class="lg-sp-id"><i class="lg-sp-square"></i></span>' +
        `<span class="lg-sp-main"><span class="lg-sp-text lg-sp-strong">${inl(name)}</span>${desc ? `<span class="lg-sp-sub">${inl(desc)}</span>` : ''}</span>` +
        trailLane(used), undefined, idColumn());
}

/* ---------- clarifications ---------- */

export function renderClarifications(model: SpecModel): string[] {
    return model.sessions.map((session) => {
        const answered = session.items.filter((q) => q.a !== undefined).length;
        const open = session.items.length - answered;
        const column = columnFor(session.items.map((q) => ({ id: `Q${q.n}` })));
        const rows = session.items.map((q) => {
            const trail = q.a !== undefined ? status('done', 'Answered') : status('warn', 'Open');
            const body = q.a !== undefined ? `<span class="lg-sp-answer">${inl(q.a)}</span>` : '<span class="lg-sp-sub">No answer yet.</span>';
            return `<div class="lg-sp-row lg-sp-clar"><div class="lg-sp-grid"${column}><span class="lg-sp-id">Q${q.n}</span>` +
                `<span class="lg-sp-main"><span class="lg-sp-text lg-sp-strong">${inl(q.q)}</span>${body}</span><span class="lg-sp-trail">${trail}</span></div></div>`;
        }).join('');
        const news = [session.date ? `session ${formatReportDate(session.date) ?? session.date}` : '', open ? `${open} open` : ''].filter(Boolean).join(' · ');
        const summary = sectionHeading('Clarifications', session.items.length, news);
        return `<div class="lg-sp lg-sp-clars lg-fam-decision" data-toc="Clarifications"><details class="lg-sp-clarfold"${open || session.items.length === 1 ? ' open' : ''}><summary>${summary}</summary>${rows}</details></div>`;
    });
}

/* ---------- the preprocessor ---------- */

type Slot = string | { render: () => string };

const MANDATORY = /\s*\*?\((?:mandatory|include if[^)]*)\)\*?\s*$/i;

function cleanHeading(text: string): string {
    return text.replace(MANDATORY, '').trim();
}

function balanceBold(text: string): string {
    const marks = (text.match(/\*\*/g) ?? []).length;
    return marks % 2 === 1 && !text.startsWith('**') ? `**${text}` : text;
}

function continuation(lines: string[], from: number): { text: string; next: number } {
    let text = '';
    let j = from;
    while (j < lines.length && /^\s{2,}\S/.test(lines[j]!) && !/^\s*[-*]\s/.test(lines[j]!) && !/^\s*\d+[.)]\s/.test(lines[j]!)) {
        text += ` ${lines[j]!.trim()}`;
        j++;
    }
    return { text, next: j };
}

function parseStory(lines: string[], start: number, head: RegExpMatchArray): { story: SpecStory; next: number } {
    const n = Number(head[1]);
    const story: SpecStory = { n, id: `US${n}`, title: head[2]!.trim(), priority: Number(head[3] ?? 0), desc: '', why: '', test: '', scenarios: [], raw: '' };
    let mode: 'desc' | 'why' | 'test' | 'scen' = 'desc';
    let j = start + 1;
    const raw: string[] = [];
    for (; j < lines.length && !/^#{1,3}[ \t]/.test(lines[j]!); j++) {
        const line = lines[j]!;
        raw.push(line);
        if (/^-{3,}\s*$/.test(line)) continue;
        const label = line.match(/^\*\*(.+?)\*\*:?\s*(.*)$/);
        const name = label ? label[1]!.toLowerCase().replace(/:$/, '') : '';
        if (label && name.startsWith('why')) { mode = 'why'; story.why = label[2]!; continue; }
        if (label && name.startsWith('independent test')) { mode = 'test'; story.test = label[2]!; continue; }
        if (label && name.startsWith('acceptance scenario')) { mode = 'scen'; continue; }
        if (!line.trim()) { if (mode !== 'scen') mode = 'desc'; continue; }
        if (mode === 'scen') {
            const item = line.match(/^\s*(?:\d+[.)]|[-*])\s+(.*)$/);
            if (item) story.scenarios.push(item[1]!);
            else if (story.scenarios.length) story.scenarios[story.scenarios.length - 1] += ` ${line.trim()}`;
            continue;
        }
        if (mode === 'why') story.why += ` ${line.trim()}`;
        else if (mode === 'test') story.test += ` ${line.trim()}`;
        else story.desc += `${story.desc ? ' ' : ''}${line.trim()}`;
    }
    story.raw = raw.join('\n');
    return { story, next: j };
}

type Section = '' | 'stories' | 'req' | 'sc' | 'edges' | 'assume' | 'entities';

export function preprocessSpecLedger(markdown: string): string {
    if (!isSpecDocument(markdown)) return markdown;

    const lines = markdown.split('\n');
    const model = emptyModel();
    const out: Slot[] = [];
    let inFence = false;
    let section: Section = '';
    let sawH1 = false;
    let reqOpen = false;
    let indexed = false;
    let questionN = 0;
    let requested = false;
    let requestLine = '';

    const slot = (render: () => string) => out.push({ render });
    const indexStories = () => {
        if (indexed) return;
        indexed = true;
        let above = out.length - 1;
        while (above >= 0 && typeof out[above] === 'string' && !(out[above] as string).trim()) above--;
        // The story list's heading takes the place of the template's title right above it.
        if (model.stories.length && /^## User Scenarios\b/i.test(String(out[above]))) out.length = above;
        slot(() => renderStoryIndex(model));
    };
    // Last in the opening, so whatever the document says before its first section stays above it.
    const showRequest = () => {
        if (requested || !sawH1) return;
        requested = true;
        const html = renderRequest(unwrapInput(model.input) || recordedRequest);
        if (html) slot(() => from(root('lg-sp-request', html), requestLine));
    };
    const closeReq = () => {
        if (!reqOpen) return;
        reqOpen = false;
        slot(() => {
            const known = new Set([...model.reqs, ...model.criteria].map((r) => r.id));
            const missing = idsIn([...model.stories.map((s) => s.raw), ...model.criteria.map((c) => c.text)].join('\n')).filter((id) => !id.startsWith('SC-') && !known.has(id));
            return missing.map((id) => renderUnresolved(id, model)).join('\n');
        });
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; out.push(line); continue; }
        if (inFence) { out.push(line); continue; }

        const h1 = !sawH1 && line.match(/^#[ \t]+(.+)$/);
        if (h1) {
            sawH1 = true;
            model.title = cleanHeading(h1[1]!).replace(/^(?:Feature )?Specification:\s*/i, '');
            requestLine = line;
            const unknown: string[] = [];
            let j = i + 1;
            for (; j < lines.length; j++) {
                if (!lines[j]!.trim()) continue;
                const meta = lines[j]!.match(/^\*\*([^*]+?):?\*\*:?\s*(.*)$/);
                if (!meta) break;
                const label = meta[1]!.trim().toLowerCase();
                const value = meta[2]!.replace(/`/g, '').trim();
                if (label.startsWith('feature branch')) model.branch = value;
                else if (label === 'created' || label === 'date') model.created = value;
                else if (label === 'status') model.status = value;
                else if (label === 'input') {
                    requestLine = lines[j]!;
                    const end = inputEnd(lines, j, meta[2]!);
                    model.input = [meta[2]!, ...lines.slice(j + 1, end + 1)].join('\n').trim();
                    j = end;
                } else unknown.push(lines[j]!, '');
            }
            slot(() => renderSpecHeader(model));
            if (unknown.length) out.push('', ...unknown);
            const heading = j;
            if (/^##[ \t]+What changes\s*$/i.test(lines[j] ?? '')) while (++j < lines.length && !lines[j]!.trim());
            const start = j;
            const said: string[] = [];
            for (; j < lines.length && /^(?:[^\s#>|<`~*+\-\d]|\*\*|`[^`]|\d+(?![.)]))/.test(lines[j]!); j++) said.push(lines[j]!.trim());
            if (said.length) slot(() => from(renderOpening(said.join(' ')), lines[start]!));
            else j = heading;
            i = j - 1;
            continue;
        }

        const head = line.match(/^(#{1,6})[ \t]+(.*)$/);
        if (head) {
            showRequest();
            const level = head[1]!.length;
            const text = cleanHeading(head[2]!);
            const lower = text.toLowerCase();
            const story = level === 3 ? line.match(/^###[ \t]+User Story\s*(\d+)\s*[-–—:]\s*(.+?)(?:\s*\((?:Priority:\s*)?P(\d)\))?\s*$/i) : null;
            if (story) {
                const parsed = parseStory(lines, i, story);
                model.stories.push(parsed.story);
                const s = parsed.story;
                indexStories();
                slot(() => renderStoryCard(s, model));
                i = parsed.next - 1;
                continue;
            }
            if (/^clarifications\b/.test(lower)) {
                closeReq();
                section = '';
                let j = i + 1;
                let session = { date: '', items: [] as { n: number; q: string; a?: string }[] };
                const sessions = [session];
                const rest: string[] = [];
                for (; j < lines.length && !/^#{1,2}[ \t]/.test(lines[j]!); j++) {
                    const sm = lines[j]!.match(/^###[ \t]+Session\s*(.*)$/i);
                    if (sm) { if (session.items.length || session.date) { session = { date: '', items: [] }; sessions.push(session); } session.date = sm[1]!.trim(); continue; }
                    const bullet = lines[j]!.match(/^[-*]\s+\**Q\d*\**:?\**:?\s*(.+)$/);
                    if (bullet) {
                        const c = continuation(lines, j + 1);
                        const joined = `${bullet[1]}${c.text}`;
                        const qa = joined.match(/^(.*?)\s*\**(?:->|\u2192|\u2014>)\s*\**A\**:?\**:?\s*(.*)$/);
                        j = c.next - 1;
                        if (qa) session.items.push({ n: ++questionN, q: qa[1]!.replace(/\*\*/g, '').trim(), a: balanceBold(qa[2]!.trim()) });
                        else session.items.push({ n: ++questionN, q: joined.replace(/\*\*/g, '').trim() });
                        continue;
                    }
                    if (lines[j]!.trim() && !/^###/.test(lines[j]!)) rest.push(lines[j]!);
                }
                model.sessions.push(...sessions.filter((s) => s.items.length));
                slot(() => renderClarifications(model).join('\n'));
                rest.forEach((r) => out.push(r));
                i = j - 1;
                continue;
            }

            const prev = section;
            if (/^user scenarios/.test(lower)) section = 'stories';
            else if (/^edge cases/.test(lower)) section = 'edges';
            else if (/^(?:functional )?requirements\b/.test(lower) && level <= 2) section = 'req';
            else if (/^success criteria/.test(lower)) section = 'sc';
            else if (/key entities/.test(lower)) section = 'entities';
            else if (/^assumptions/.test(lower)) section = 'assume';
            else if (level <= 2 || (level === 3 && section === 'stories')) section = '';
            if (prev === 'req' && section !== 'req') closeReq();

            if (section === 'edges' && prev !== 'edges') { slot(() => sectionHead('Edge cases', model.edges.length)); continue; }
            if (section === 'sc' && /^success criteria/.test(lower)) {
                slot(() => {
                    const withdrawn = model.criteria.filter((c) => /~~|\(withdrawn/i.test(c.text)).length;
                    return sectionHead('Success criteria', model.criteria.length, partOf(withdrawn, model.criteria.length, `${withdrawn} withdrawn`));
                });
                continue;
            }
            if (section === 'entities' && prev !== 'entities') { slot(() => sectionHead('Key entities', model.entities.length)); continue; }
            if (section === 'assume' && prev !== 'assume') {
                slot(() => {
                    const open = model.assumptions.filter((a) => !a.confirmed).length;
                    return sectionHead('Assumptions', model.assumptions.length, partOf(open, model.assumptions.length, `${open} unconfirmed`));
                });
                continue;
            }
            if (prev === 'sc' && section === 'sc' && /^measurable outcomes/.test(lower)) continue;
            if (prev === 'req' && section === 'req' && /^functional requirements$/.test(lower)) continue;
            if (section === 'req' && /^(?:functional )?requirements\b/.test(lower) && prev !== 'req') {
                reqOpen = true;
                slot(() => {
                    const untested = tasks.length ? model.reqs.filter((r) => !tasks.some((t) => t.refs.includes(r.id))).length : 0;
                    return sectionHead('Requirements', model.reqs.length, partOf(untested, model.reqs.length, `${untested} untested`));
                });
                continue;
            }
            out.push(`${head[1]} ${text}`);
            continue;
        }

        if (section === 'req' || section === 'sc') {
            const m = line.match(/^[-*]\s+\**((?:[A-Z]{2,5})-\d+[a-z]?)\**:?\s*(.*)$/);
            if (m) {
                const c = continuation(lines, i + 1);
                const text = `${m[2]}${c.text}`.trim();
                const id = m[1]!;
                if (section === 'req') { model.reqs.push({ id, text }); slot(() => renderRequirement(id, text, model)); }
                else { model.criteria.push({ id, text }); slot(() => renderCriterion(id, text, model)); }
                i = c.next - 1;
                continue;
            }
        }
        if (section === 'edges') {
            const m = line.match(/^[-*]\s+(.+)$/);
            if (m) {
                const c = continuation(lines, i + 1);
                const { id, text: body } = ownId(`${m[1]}${c.text}`.trim());
                const split = body.match(/^(.+?)(?::\s+|\?\s+(?=\S))(.*)$/);
                const edge: SpecEdge = { id, trigger: split ? (body.includes('?') && !body.includes(': ') ? `${split[1]}?` : split[1]!) : body, outcome: split ? split[2]! : '' };
                model.edges.push(edge);
                slot(() => renderEdge(edge, model));
                i = c.next - 1;
                continue;
            }
        }
        if (section === 'assume') {
            const m = line.match(/^[-*]\s+(.+)$/);
            if (m) {
                const c = continuation(lines, i + 1);
                const { id, text } = ownId(`${m[1]}${c.text}`.trim());
                const q = text.match(/\bQ(\d+)\b/);
                const confirmed = /\(confirmed\)|confirmed in Q\d/i.test(text) || !!q;
                const assumption: SpecAssumption = { id, text, confirmed, question: q ? `Q${q[1]}` : undefined };
                model.assumptions.push(assumption);
                slot(() => renderAssumption(assumption, model));
                i = c.next - 1;
                continue;
            }
        }
        if (section === 'entities') {
            const m = line.match(/^[-*]\s+\*\*(.+?)\*\*\s*(\([^)]*\))?\s*[:—–-]?\s*(.*)$/);
            if (m) {
                const c = continuation(lines, i + 1);
                const entity = { name: m[1]!.replace(/:$/, ''), desc: `${m[2] ? `${m[2]} ` : ''}${m[3]}${c.text}`.trim() };
                model.entities.push(entity);
                slot(() => renderEntity(entity.name, entity.desc, model));
                i = c.next - 1;
                continue;
            }
        }
        out.push(line);
    }
    closeReq();
    showRequest();

    return out.map((s) => typeof s === 'string' ? s : s.render()).join('\n');
}
