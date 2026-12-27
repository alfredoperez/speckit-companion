/**
 * Reads tasks.md into phases, waves and tasks. Pure: no HTML, no DOM. Works on
 * stock spec-kit files (no run record) and on Companion files alike.
 */

import { isKnownFile } from '../inline';

export type TaskState ='done' | 'running' | 'blocked' | 'todo';

export interface LgTask {
    id: string | null;
    done: boolean;
    parallel: boolean;
    story: string | null;
    phaseStory: string | null;
    desc: string;
    files: string[];
    doneWhen: string | null;
    waitsOn: string | null;
    blocked: boolean;
    wave: number | null;
}

export interface LgWave {
    num: number;
    note: string;
    /** The wave it waits for; 0 when it follows something else, null when it opens the phase. */
    after: number | null;
    tasks: LgTask[];
}

export interface LgPhase {
    key: string;
    /** "Phase 2" or "Final phase"; empty when the heading names itself only. */
    label: string;
    title: string;
    story: string | null;
    storyTitle: string | null;
    priority: number | null;
    mvp: boolean;
    marked: boolean;
    goal: string | null;
    files: string[];
    tasks: LgTask[];
    waves: LgWave[];
}

export interface LgTasksModel {
    phases: LgPhase[];
    /** The lines that open a phase, in the order of `phases`. */
    headingLines: Set<number>;
    tasks: LgTask[];
    stories: Map<string, string>;
}

export const TASK_LINE = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
/** "Phase 2: Setup", stock Spec Kit's "Phase N: Polish", and "Final Phase: Polish". */
const PHASE_HEADING = /^#{2,3}\s+(?:Phase\s+(\d+[a-z]?|[a-z])|((?:Final|Last)\s+Phase))\s*(?:[:\-–—]\s*(.+?))?\s*$/i;
const ID_TASK = /^\s{0,1}[-*+]\s+\[[ xX]\]\s+(?:\*\*)?T\d+/i;
/** A path or a file name inside a sentence; no part of a web address is one. */
const PATH_IN_PROSE = /(?<![\w:/.@[\]-])\/?(?:[\w@.[\]-]+\/)*[\w@.[\]-]+\.[A-Za-z][A-Za-z0-9]{0,7}\b/g;
const WAVE_LINE = /^\*\*Wave\s+(\d+)\s*[—–:-]?\s*(.*?):?\*\*\s*$/i;
const WAIT_LINE = /^\*\*[^*]*\bWait for\b.*\*\*\s*$/i;
const GOAL_LINE = /^\*\*Goal(?:\s*:)?\*\*\s*:?\s*(.+)$/i;
const FILES_LINE = /^(?:\*\*)?Files(?:\s*:)?(?:\*\*)?\s*:\s*(.+)$/i;
const CHECKPOINT_LINE = /^\*\*Checkpoint(?:\s*:)?\*\*\s*:?\s*(.*)$/i;
const FENCE = /^\s*(```|~~~)/;
const DONE_MARK = /\s*✅\s*/g;

export const lineKinds = { WAVE_LINE, WAIT_LINE, GOAL_LINE, FILES_LINE, CHECKPOINT_LINE, FENCE };

const looksLikePath = (s: string): boolean => /^[\w@.\-/\\]+\.[A-Za-z0-9]{1,8}$/.test(s) || /^[\w@.\-]+\/[\w@.\-/]+\/?$/.test(s);

function splitPaths(text: string): string[] {
    const ticked = [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
    const parts = ticked.length ? ticked : text.split(/[,;]\s*/).map((s) => s.trim());
    return parts.filter(looksLikePath);
}

/** Parse one task line's text (after the `[ ]`). `raw` keeps inline markdown for the caller to render. */
export function parseTaskText(text: string, done: boolean): LgTask {
    let rest = text.trim();
    const idm = rest.match(/^(?:\*\*)?(T\d+[a-z]?)(?:\*\*)?(?=\s|$)\s*/i);
    const id = idm ? idm[1]!.toUpperCase() : null;
    if (idm) rest = rest.slice(idm[0].length);
    let parallel = false;
    let story: string | null = null;
    for (;;) {
        const m = rest.match(/^\[(P|US\d+)\]\s*/i);
        if (!m) break;
        if (m[1]!.toUpperCase() === 'P') parallel = true;
        else story = m[1]!.toUpperCase();
        rest = rest.slice(m[0].length);
    }

    let files: string[] = [];
    const segs = rest.split(/\s+[·•]\s+/);
    if (segs.length > 1) {
        const tail = splitPaths(segs[segs.length - 1]!.replace(/^in\s+/i, ''));
        if (tail.length) {
            files = tail;
            rest = segs.slice(0, -1).join(' · ');
        }
    }

    let doneWhen: string | null = null;
    const dw = rest.match(/(?:\s[—–;-]\s*|\s*\()(?:done when|acceptance)\s*:?\s*(.+?)\)?\s*$/i);
    if (dw && dw.index !== undefined) {
        doneWhen = dw[1]!.trim();
        rest = rest.slice(0, dw.index).trim();
    }

    const waits = rest.match(/\b(?:waits?\s+on|blocked\s+(?:by|on))\s+(T\d+[a-z]?)/i);
    const blocked = !done && (/⛔|\[blocked\]/i.test(rest) || /\bblocked\s+(?:by|on)\b/i.test(rest));
    return { id, done, parallel, story, phaseStory: null, desc: rest.replace(/\s*⛔\s*/g, ' ').trim(), files, doneWhen, waitsOn: waits ? waits[1]!.toUpperCase() : null, blocked, wave: null };
}

const PRIORITY_TAG = /\(\s*(?:Priority\s*:?\s*)?P([1-5])\s*\)/i;

function parsePhaseTitle(raw: string): Pick<LgPhase, 'title' | 'story' | 'storyTitle' | 'priority' | 'mvp' | 'marked'> {
    let title = raw;
    const marked = /✅/.test(title);
    title = title.replace(DONE_MARK, ' ');
    const mvp = /🎯|\bMVP\b/.test(title);
    title = title.replace(/🎯/g, '').replace(/,?\s*\bMVP\b/g, '');
    let priority: number | null = null;
    const p = title.match(PRIORITY_TAG);
    if (p) {
        priority = Number(p[1]);
        title = title.replace(PRIORITY_TAG, '');
    }
    title = title.replace(/\s{2,}/g, ' ').trim();
    const us = title.match(/^User Story\s+(\d+)\s*[:\-–—]\s*(.+)$/i);
    if (us) return { title: us[2]!.trim(), story: `US${us[1]}`, storyTitle: us[2]!.trim(), priority, mvp, marked };
    return { title, story: null, storyTitle: null, priority, mvp, marked };
}

/** Rows of a `| US1 | User Story 5 — Title (P1) |` mapping table. */
export function parseStoryMapping(lines: string[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const line of lines) {
        const m = line.match(/^\|\s*(US\d+)\s*\|\s*(.+?)\s*\|\s*$/);
        if (!m) continue;
        const title = m[2]!.replace(/^User Story\s+\d+\s*[:\-–—]\s*/i, '').replace(new RegExp(`\\s*${PRIORITY_TAG.source}\\s*$`, 'i'), '').trim();
        map.set(m[1]!.toUpperCase(), title);
    }
    return map;
}

export function isTasksDocument(lines: string[]): boolean {
    let inFence = false;
    let tasks = 0;
    let phases = 0;
    let checklist = false;
    for (const line of lines) {
        if (FENCE.test(line)) { inFence = !inFence; continue; }
        if (inFence) continue;
        if (/^#\s+.*checklist/i.test(line)) checklist = true;
        if (PHASE_HEADING.test(line)) phases++;
        const m = line.match(TASK_LINE);
        if (m && /^(?:\*\*)?T\d+/i.test(m[2]!)) tasks++;
    }
    return !checklist && tasks > 0 && phases > 0;
}

/** Every line that opens a phase: a phase heading, or any other section that holds tasks with ids. */
function phaseHeadings(lines: string[]): Map<number, Pick<LgPhase, 'key' | 'label'> & { text: string }> {
    const found = new Map<number, Pick<LgPhase, 'key' | 'label'> & { text: string }>();
    let inFence = false;
    let open: { at: number; key: string; label: string; text: string; task: RegExp; counts: boolean } | null = null;
    let named = false;
    const settle = (): void => {
        if (open?.counts) found.set(open.at, { key: open.key, label: open.label, text: open.text });
        open = null;
    };
    lines.forEach((line, at) => {
        if (FENCE.test(line)) inFence = !inFence;
        if (inFence) return;
        const section = line.match(/^##\s+(.+?)\s*$/);
        const phase = line.match(PHASE_HEADING);
        // A "### Phase 1" under a phase is that phase's own subheading; under "## Tasks" it is the phase.
        if (phase && (section || !named)) {
            settle();
            named = !!section;
            const id = phase[1]?.toLowerCase();
            const label = id ? `Phase ${/^\d/.test(id) ? id : id.toUpperCase()}` : 'Final phase';
            open = { at, key: id ?? 'final', label: phase[3] ? label : '', text: phase[3] ?? label, task: TASK_LINE, counts: named };
        } else if (section) {
            settle();
            named = false;
            const text = section[1]!;
            open = { at, key: text.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label: '', text, task: ID_TASK, counts: false };
        } else if (open?.task.test(line)) {
            open.counts = true;
        }
    });
    settle();
    return found;
}

/** "Node.js" in a sentence is a name, so a bare `.js` file counts only between backticks. */
const isFileInProse = (name: string, desc: string): boolean =>
    name.includes('/') || (isKnownFile(name) && (!name.endsWith('.js') || desc.includes(`\`${name}\``)));

/** The files a phase and its tasks name, each once. A short name in a task's sentence gives way to the path that ends in it. */
function phaseFiles(p: LgPhase): string[] {
    const listed = new Set([...p.files, ...p.tasks.flatMap((t) => t.files)]);
    const inProse = p.tasks.flatMap((t) => (t.desc.match(PATH_IN_PROSE) ?? []).filter((f) => isFileInProse(f, t.desc)));
    const all = [...new Set([...listed, ...inProse])];
    return all.filter((f) => listed.has(f) || !all.some((other) => other.endsWith(`/${f}`)));
}

export function parseTasksModel(lines: string[]): LgTasksModel {
    const headings = phaseHeadings(lines);
    const phases: LgPhase[] = [];
    const tasks: LgTask[] = [];
    let cur: LgPhase | null = null;
    let wave: LgWave | null = null;
    let waitSeen = false;
    let inFence = false;

    for (const [at, line] of lines.entries()) {
        if (FENCE.test(line)) { inFence = !inFence; continue; }
        if (inFence) continue;
        const heading = headings.get(at);
        if (heading) {
            cur = { key: heading.key, label: heading.label, ...parsePhaseTitle(heading.text), goal: null, files: [], tasks: [], waves: [] };
            phases.push(cur);
            wave = null;
            waitSeen = false;
            continue;
        }
        if (/^##\s/.test(line)) { cur = null; wave = null; continue; }

        const t = line.match(TASK_LINE);
        if (t && /^\s{0,1}[-*+]/.test(line)) {
            const task = parseTaskText(t[2]!, t[1]!.toLowerCase() === 'x');
            if (!cur && !task.id) continue;
            task.wave = wave ? wave.num : null;
            task.phaseStory = cur?.story ?? null;
            task.story ??= task.phaseStory;
            cur?.tasks.push(task);
            tasks.push(task);
            wave?.tasks.push(task);
            waitSeen = false;
            continue;
        }
        if (!cur) continue;

        const w = line.match(WAVE_LINE);
        if (w) {
            const num = Number(w[1]);
            wave = { num, note: w[2]!.trim(), after: waitSeen ? num - 1 : cur.tasks.length ? 0 : null, tasks: [] };
            cur.waves.push(wave);
            waitSeen = false;
            continue;
        }
        if (WAIT_LINE.test(line)) { waitSeen = true; wave = null; continue; }
        if (CHECKPOINT_LINE.test(line)) { wave = null; continue; }
        const goal = line.match(GOAL_LINE);
        if (goal) { cur.goal = goal[1]!.trim(); continue; }
        const files = line.match(FILES_LINE);
        if (files) { cur.files = splitPaths(files[1]!); continue; }

    }
    for (const p of phases) p.files = phaseFiles(p);

    const stories = new Map<string, string>();
    for (const p of phases) if (p.story && p.storyTitle) stories.set(p.story, p.storyTitle);
    for (const [k, v] of parseStoryMapping(lines)) if (!stories.has(k)) stories.set(k, v);
    return { phases, headingLines: new Set(headings.keys()), tasks, stories };
}

export function taskState(t: LgTask, runningId: string | null): TaskState {
    if (t.done) return 'done';
    if (runningId && t.id === runningId) return 'running';
    if (t.blocked) return 'blocked';
    return 'todo';
}

export function phaseDone(p: LgPhase): boolean {
    return p.marked || (p.tasks.length > 0 && p.tasks.every((t) => t.done));
}
