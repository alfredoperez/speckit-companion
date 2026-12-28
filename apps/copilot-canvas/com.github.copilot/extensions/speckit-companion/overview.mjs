// The Overview dossier as HTML: the viewer's own section components rendered to a string, then the board's run log.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { escapeHtml } from './vendor/viewer-markdown.mjs';
import { deriveViewerState, formatElapsed, markMissingTests, withFacts } from './vendor/viewer-core.mjs';
import { convergePill, renderDossier, waitingRound } from './vendor/viewer-overview.mjs';
import { phaseTimings, timingSummaryText } from './spec-rules.mjs';

export { stepTiming } from './spec-rules.mjs';


const e = escapeHtml;
const text = v => (typeof v === 'string' ? v.trim() : '');
const list = v => (Array.isArray(v) ? v : []);

/** What a time means on a record the board kept, said where the times are shown. */
export const BOARD_TIMED_NOTE = 'Timed by the board: from the moment it sent a step to the end of that chat turn. A step run any other way has no time.';
export const BOARD_UNTIMED_NOTE = 'No step has a time. The board times a step it sends, from the send to the end of that chat turn.';

/** What the board's rail says under each step it knows more about than "Done", and the line on time over the run history. */
export function railFacts(ctx, { facts = null, boardTimed = false } = {}) {
    const record = derived(ctx);
    if (!record) return { labels: {}, converged: false, time: null, note: null };
    const { converge } = facts ? withFacts(record, facts) : record;
    const timings = phaseTimings(ctx);
    const labels = Object.fromEntries(timings.phases.filter(p => p.durationMs != null).map(p => [p.step, formatElapsed(p.durationMs)]));
    const found = convergePill(converge)?.label;
    if (found) labels.converge = found;
    return {
        labels,
        round: waitingRound(converge),
        converged: Boolean(found) || timings.phases.some(p => p.step === 'converge' && !p.inFlight),
        time: timings.phases.length ? timingSummaryText(timings) : null,
        note: boardTimed && timings.phases.length ? (timings.measuredPhases > 0 ? BOARD_TIMED_NOTE : BOARD_UNTIMED_NOTE) : null,
    };
}

/** The viewer's derived rows, or null for a record too malformed to derive (the board then reads it as written). */
function derived(ctx) {
    try {
        return deriveViewerState(ctx);
    } catch {
        return null;
    }
}

/** The pull request a run opened, as the header links it, or null. */
export function pullRequestOf(ctx) {
    const vs = derived(ctx);
    return vs?.prUrl ? { url: vs.prUrl, number: vs.prNumber ?? null } : null;
}

/** Coverage rows from the viewer's derivation, with named test files checked against the workspace. */
export function coverageRows(ctx, root) {
    const rows = derived(ctx ?? {})?.coverage ?? [];
    const checked = root ? markMissingTests(rows, p => existsSync(join(root, p))) : rows;
    return [...checked].sort((a, b) => a.req.localeCompare(b.req, undefined, { numeric: true }));
}

function runLog(ctx, vs) {
    const lastAction = text(ctx.last_action);
    // The dossier lists them; only a record too malformed to derive has them here, as written.
    const concerns = vs ? [] : list(ctx.concerns).map(c => (typeof c === 'string' ? c : c?.note)).filter(c => typeof c === 'string');
    const files = vs?.filesModified ?? [];
    if (!lastAction && !concerns.length && !files.length) return '';
    return '<details class="dossier-log"><summary>Run log</summary><div class="dossier-log__body">'
        + (lastAction ? `<p class="dossier-log__last-action">${e(lastAction)}</p>` : '')
        + (concerns.length ? `<h3>Concerns</h3><ul>${concerns.map(c => `<li>${e(c)}</li>`).join('')}</ul>` : '')
        + (files.length ? `<h3>Files touched</h3><ul>${files.slice(0, 40).map(f => `<li><code>${e(f)}</code></li>`).join('')}</ul>` : '')
        + '</div></details>';
}

/** The whole dossier, or an empty string when the record carries nothing worth a page. */
export function renderOverview(ctx, root, options = {}) {
    if (!ctx || typeof ctx !== 'object') return '';
    const record = derived(ctx);
    const vs = record && options.facts ? withFacts(record, options.facts) : record;
    let sections = '';
    if (vs) {
        // No step history: the board's rail stands right above and carries the steps and their times.
        sections = renderDossier({ ...vs, ...options.links, stepHistory: {}, coverage: coverageRows(ctx, root) });
    } else if (text(ctx.intent)) {
        sections = `<section class="dossier-intent" aria-label="Intent"><p class="dossier-kicker">Intent</p><p class="dossier-intent__statement">${e(text(ctx.intent))}</p></section>`;
    }
    const body = sections + runLog(ctx, vs);
    return body ? `<div class="dossier">${body}</div>` : '';
}
