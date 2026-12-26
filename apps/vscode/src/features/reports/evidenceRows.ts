import { statusDot } from 'speckit-viewer/core/markdown/ledger/primitives';
import { BUG_CHECK_RESULTS } from '../bugs/bugValues';
import type { TableRow } from './reportDoc';
import { commandText, inline } from './reportInline';
import { knownValue } from './reportValues';
import { scaleWord } from './scale';

export interface CheckEvidence {
    name: string;
    /** As the document wrote it. */
    result?: string;
    notes?: string[];
    command?: string;
}

const NOTHING = /^(?:n\/a|none|-|—|–)?$/i;
const NOTE = /^notes?$/;
/** A table column that holds what was run. */
export const COMMAND = /^(?:command|action)/;

const commandHtml = (command: string): string =>
    `<details class="rp-ev__cmd"><summary>Command</summary><div class="rp-ev__code">${commandText(command)}</div></details>`;

const ORDER: Record<string, number> = { fail: 0, pass: 1, skipped: 3, 'not-run': 3 };
const rank = (check: CheckEvidence): number => ORDER[knownValue(BUG_CHECK_RESULTS, check.result) ?? ''] ?? 2;

/** The checks of a table with a check and a result column. Any column it does not know joins the note, so no cell is lost. */
export function checksOf(rows: TableRow[]): CheckEvidence[] | undefined {
    if (!rows.length || !('check' in rows[0]) || !('result' in rows[0])) return undefined;
    return rows.map(row => {
        const columns = Object.entries(row);
        const [commandColumn, command = ''] = columns.find(([header]) => COMMAND.test(header)) ?? [];
        const notes = columns
            .filter(([header, cell]) => cell && header !== 'check' && header !== 'result' && header !== commandColumn)
            .map(([header, cell]) => (NOTE.test(header) ? cell : `${header.charAt(0).toUpperCase()}${header.slice(1)}: ${cell}`));
        return { name: row.check, result: row.result, notes, command: NOTHING.test(command) ? undefined : command };
    });
}

/** Each check as a row: how it came out, its name, its note. A failed one comes first. */
export function checkRowsHtml(checks: CheckEvidence[]): string {
    const rows = [...checks].sort((a, b) => rank(a) - rank(b)).map(check => {
        const result = check.result ? scaleWord('check', check.result) : undefined;
        const note = [result?.rest ?? '', ...(check.notes ?? [])].filter(Boolean).map(text => inline(text)).join(' · ');
        return `<li class="rp-ev__row"><div class="rp-ev__mark">${result?.html ?? ''}</div><div class="rp-ev__name">${inline(check.name)}</div>` +
            `${note ? `<div class="rp-ev__note">${note}</div>` : ''}${check.command ? commandHtml(check.command) : ''}</li>`;
    });
    return `<div><ul class="rp-ev">${rows.join('')}</ul></div>`;
}

/** A Fix's `Commands run: `npm test` → ok (note)` lines as check rows. Nothing when no line says what a command gave. */
export function verificationRowsHtml(items: string[]): string | undefined {
    const checks = items.map((item): CheckEvidence | undefined => {
        const line = /^([^`:]+):\s+(.*)$/.exec(item);
        if (!line) return undefined;
        const ran = /^(`[^`]+`)\s*(?:→|->|=>)\s*(.+?)\.?$/.exec(line[2]);
        if (!ran) return { name: line[1], notes: [line[2]] };
        const gave = /^(\S{1,12})\s+\((.*)\)$/.exec(ran[2]);
        const result = (gave ? gave[1] : ran[2]).replace(/^`([^`]*)`$/, '$1');
        return result.length > 12 ? { name: line[1], command: ran[1], notes: [ran[2]] } : { name: line[1], command: ran[1], result, notes: gave ? [gave[2]] : [] };
    });
    if (!checks.some(check => check?.command) || checks.some(check => !check)) return undefined;
    return checkRowsHtml(checks as CheckEvidence[]);
}

interface Finding {
    text: string;
    source?: string;
    confidence?: string;
}

/** Split `text — [source: x] (confidence: y)` at its last source. An item without one is all text. Cut by position: a pattern over this backtracks. */
function findingOf(item: string): Finding {
    const lower = item.toLowerCase();
    const at = lower.lastIndexOf('[source:');
    if (at < 0) return { text: item };
    let end = item.trimEnd().replace(/\.$/, '').trimEnd();
    let confidence: string | undefined;
    const bracket = lower.lastIndexOf('(confidence:');
    if (bracket > at && end.endsWith(')')) {
        confidence = end.slice(bracket + '(confidence:'.length, -1).trim();
        end = end.slice(0, bracket).trimEnd();
    }
    if (!end.endsWith(']')) return { text: item };
    return {
        text: item.slice(0, at).trimEnd().replace(/[—–-]$/, '').trimEnd(),
        source: end.slice(at + '[source:'.length, -1).trim(),
        confidence,
    };
}

const ASSUMPTION = /\bassumption\b/i;

/** Research findings as rows, each with where it comes from and how sure it is. Nothing when no item names a source, or when the items are numbered. */
export function findingRowsHtml(items: string[], first?: number): string | undefined {
    if (first !== undefined) return undefined;
    const findings = items.map(findingOf);
    if (!findings.some(finding => finding.source)) return undefined;
    const rows = findings.map(({ text, source = '', confidence }) => {
        const assumed = ASSUMPTION.test(source);
        const named = source.replace(/^assumption\b[\s,;:.]*/i, '');
        // "high that the signal is missing" states high; what follows says of what.
        const level = confidence?.replace(/^(high|medium|low)\s+(?=(?:that|on|for|about|in|because|since)\b)/i, '$1, ');
        const sure = level ? scaleWord('confidence', level, ' confidence') : undefined;
        const meta = [
            assumed && `<span class="rp-scale">${statusDot('todo')}<span>Assumption</span></span>`,
            named && `<span class="rp-ev__source">${inline(named)}</span>`,
            sure && `<span class="rp-ev__sure">${sure.html}${sure.rest ? ` ${inline(sure.rest)}` : ''}</span>`,
        ].filter(Boolean);
        return `<li class="rp-ev__finding"><div>${inline(text)}</div>${meta.length ? `<div class="rp-ev__meta">${meta.join('')}</div>` : ''}</li>`;
    });
    return `<div><ul class="rp-ev">${rows.join('')}</ul></div>`;
}
