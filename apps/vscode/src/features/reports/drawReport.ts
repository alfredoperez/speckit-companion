import { closingCallHtml } from './closingCall';
import { checkRowsHtml, checksOf, findingRowsHtml, verificationRowsHtml } from './evidenceRows';
import { conceptOptionsHtml, remediationHtml } from './optionCards';
import { ranRowsHtml } from './ranRows';
import { mapSections, replaceLists, replaceTable } from './reportDoc';
import { withHeaderLine } from './reportMeta';

type DrawSection = (heading: string, body: string, markdown: string) => string | undefined;

/** How each kind of report draws the sections that have a part of their own. Anything it cannot read stays as written. */
const SECTIONS: Record<string, DrawSection | undefined> = {
    assessment: (heading, body) => {
        if (/^reproduction\b/i.test(heading)) return replaceLists(body, ranRowsHtml);
        return /^proposed (?:remediation|fix)\b/i.test(heading) ? remediationHtml(body) : undefined;
    },
    concept: (heading, body, markdown) => /^options\b/i.test(heading) ? conceptOptionsHtml(body, markdown) : undefined,
    fix: (heading, body) => /^local verification\b/i.test(heading)
        ? replaceLists(body, (items, first) => ranRowsHtml(items, first) ?? verificationRowsHtml(items))
        : undefined,
    test: (heading, body) => /^checks\b/i.test(heading) ? replaceTable(body, rows => {
        const checks = checksOf(rows);
        return checks && checkRowsHtml(checks);
    }) : undefined,
    research: (_heading, body) => replaceLists(body, findingRowsHtml),
};

/** The section a report ends its case on, in any kind of report. */
const CLOSING = /^(?:recommendation|recommended option|verdict & rationale)\b/i;

/** A bug or idea report ready for the viewer: its facts as a strip, its sections as the parts made for them. */
export function drawReport(kind: string, markdown: string): string {
    const drawn = withHeaderLine(kind, markdown);
    const section = Object.prototype.hasOwnProperty.call(SECTIONS, kind) ? SECTIONS[kind] : undefined;
    return mapSections(drawn, (heading, body) => (CLOSING.test(heading) ? closingCallHtml(body) : section?.(heading, body, markdown)));
}
