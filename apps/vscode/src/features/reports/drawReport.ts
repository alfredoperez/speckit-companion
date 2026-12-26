import { escapeHtml } from 'speckit-viewer/core/markdown/inline';
import { partOf, sectionHeading } from 'speckit-viewer/core/markdown/ledger/primitives';
import { BUG_CHECK_RESULTS } from '../bugs/bugValues';
import type { AskedElsewhere } from './asking';
import { closingCallHtml } from './closingCall';
import { checkRowsHtml, checksOf, findingRowsHtml, verificationRowsHtml } from './evidenceRows';
import { conceptOptionsHtml, remediationHtml } from './optionCards';
import { drawQuestions } from './questionRows';
import { ranRowsHtml } from './ranRows';
import { mapSections, replaceLists, replaceTable } from './reportDoc';
import { withHeaderLine } from './reportMeta';
import { knownValue } from './reportValues';

/** A section's body drawn, with how many things it lists when the heading says so. */
interface Drawn {
    body: string | undefined;
    count?: number;
    /** What the count hides, such as "1 not run". */
    news?: string;
}

type DrawSection = (heading: string, body: string, markdown: string) => Drawn | undefined;

function drawChecks(body: string): Drawn {
    let count: number | undefined;
    let news = '';
    const drawn = replaceTable(body, rows => {
        const checks = checksOf(rows);
        if (!checks) return undefined;
        count = checks.length;
        const idle = checks.filter(check => knownValue(BUG_CHECK_RESULTS, check.result) === 'not-run').length;
        news = partOf(idle, count, `${idle} not run`);
        return checkRowsHtml(checks);
    });
    return { body: drawn, count, news };
}

/** How each kind of report draws the sections that have a part of their own. Anything it cannot read stays as written. */
const SECTIONS: Record<string, DrawSection | undefined> = {
    assessment: (heading, body) => {
        if (/^reproduction\b/i.test(heading)) return { body: replaceLists(body, ranRowsHtml) };
        return /^proposed (?:remediation|fix)\b/i.test(heading) ? { body: remediationHtml(body) } : undefined;
    },
    concept: (heading, body, markdown) => (/^options\b/i.test(heading) ? conceptOptionsHtml(body, markdown) : undefined),
    fix: (heading, body) => /^local verification\b/i.test(heading)
        ? { body: replaceLists(body, (items, first) => ranRowsHtml(items, first) ?? verificationRowsHtml(items)) }
        : undefined,
    test: (heading, body) => (/^checks\b/i.test(heading) ? drawChecks(body) : undefined),
    research: (_heading, body) => {
        let count = 0;
        const drawn = replaceLists(body, (items, first) => {
            const rows = findingRowsHtml(items, first);
            if (rows) count += items.length;
            return rows;
        });
        return { body: drawn, count };
    },
};

/** The section a report ends its case on, in any kind of report. */
const CLOSING = /^(?:recommendation|recommended option|verdict & rationale)\b/i;

/** The shared section heading with its count. A heading with markup of its own stays as written. */
const countedHeading = (heading: string, count: number, news?: string): string | undefined =>
    /[`*_[\]<]/.test(heading) ? undefined : `<div class="lg-sp lg-sp-head" data-toc="${escapeHtml(heading)}">${sectionHeading(heading, count, news)}</div>`;

/** A bug or idea report ready for the viewer: its facts as a strip, its sections as the parts made for them. */
export function drawReport(kind: string, markdown: string, elsewhere: AskedElsewhere = []): string {
    const section = Object.prototype.hasOwnProperty.call(SECTIONS, kind) ? SECTIONS[kind] : undefined;
    return mapSections(withHeaderLine(kind, markdown), (heading, body) => {
        const drawn: Drawn | undefined = heading === undefined ? undefined
            : CLOSING.test(heading) ? { body: closingCallHtml(body) } : section?.(heading, body, markdown);
        const questions = drawQuestions(drawn?.body ?? body, elsewhere);
        if (drawn?.body === undefined && questions.body === body) return undefined;
        const listed = drawn?.body === undefined ? undefined : drawn.count;
        const count = listed || questions.rows;
        return { body: questions.body, heading: heading && count ? countedHeading(heading, count, listed ? drawn?.news : '') : undefined };
    });
}
