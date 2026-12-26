import { statusDot } from 'speckit-viewer/core/markdown/ledger/primitives';
import { commandText, inline } from './reportInline';

interface Ran {
    ran: string;
    returned: string;
    expected: string;
}

/** The patterns below read a sentence. Anything longer is left as the document wrote it. */
const MAX_STEP = 2000;
const COMMAND_ONLY = /^`[^`]+`[.:]?$/;
const VALUE = '`[^`]+`|"[^"]+"|-?\\d[\\d.,]*\\d|\\d';
const RETURNS = new RegExp(`^(.*?\\S),?\\s+(?:returns|returned|prints|printed|gives|gave)\\s+(${VALUE})(?:,|,? but)?\\s+(?:instead of|rather than|expected)\\s+(${VALUE})\\.?$`, 'i');

const OBSERVED = /\**\b(?:observed|actual)(?: result)?(?::\**|\**\s?:)/i;
const EXPECTED = /\**\bexpected(?: result)?(?::\**|\**\s?:)/i;

const bare = (value: string): string => value.replace(/[`"]/g, '').trim();
const trimmed = (text: string): string => text.trim().replace(/[.,;:]$/, '').trim();

/** What a step says ran, came back and was expected, or nothing unless it states both values. */
function ranOf(step: string): Ran | undefined {
    if (step.length > MAX_STEP) return undefined;
    // A label inside code belongs to the code.
    const prose = step.replace(/`[^`]*`/g, code => '`'.repeat(code.length));
    const observed = OBSERVED.exec(prose);
    const expected = EXPECTED.exec(prose);
    if (observed && expected && observed.index < expected.index) {
        const ran: Ran = {
            ran: trimmed(step.slice(0, observed.index)),
            returned: trimmed(step.slice(observed.index + observed[0].length, expected.index)),
            expected: trimmed(step.slice(expected.index + expected[0].length)),
        };
        return ran.returned && ran.expected ? ran : undefined;
    }
    const said = RETURNS.exec(step);
    return said ? { ran: said[1], returned: said[2], expected: said[3] } : undefined;
}

function tableHtml(rows: Ran[]): string {
    const cell = (label: string, html: string) => `<div role="cell"><span class="rp-ran__label" aria-hidden="true">${label}</span><span>${html}</span></div>`;
    const body = rows.map(({ ran, returned, expected }) =>
        `<div role="row">${cell('Ran', commandText(ran))}${cell('Returned', `${bare(returned) === bare(expected) ? '' : statusDot('warn')}${inline(returned)}`)}${cell('Expected', inline(expected))}</div>`);
    const head = ['Ran', 'Returned', 'Expected'].map(label => `<div role="columnheader">${label}</div>`).join('');
    return `<div class="rp-ran" role="table"><div role="row">${head}</div>${body.join('')}</div>`;
}

/**
 * Steps that state what came back and what was expected as three columns, the rest as the list they were, with their own numbers.
 * A step that is only a command belongs to the values stated right after it.
 */
export function ranRowsHtml(steps: string[], first?: number): string | undefined {
    const entries: Array<{ row: Ran } | { step: string; at: string }> = [];
    steps.forEach((step, index) => {
        const row = ranOf(step);
        const last = entries[entries.length - 1];
        if (row && !row.ran && last && 'step' in last && COMMAND_ONLY.test(last.step)) {
            entries.pop();
            row.ran = last.step;
        }
        entries.push(row ? { row } : { step, at: first === undefined ? '' : ` value="${first + index}"` });
    });
    if (!entries.some(entry => 'row' in entry)) return undefined;

    const parts: string[] = [];
    for (let i = 0; i < entries.length;) {
        const rows: Ran[] = [];
        for (let entry = entries[i]; entry && 'row' in entry; entry = entries[++i]) rows.push(entry.row);
        if (rows.length) parts.push(tableHtml(rows));
        const items: string[] = [];
        const from = i;
        for (let entry = entries[i]; entry && 'step' in entry; entry = entries[++i]) items.push(`<li${entry.at}>${inline(entry.step)}</li>`);
        if (i > from) parts.push(first === undefined ? `<ul>${items.join('')}</ul>` : `<ol>${items.join('')}</ol>`);
    }
    return `<div>${parts.join('')}</div>`;
}
