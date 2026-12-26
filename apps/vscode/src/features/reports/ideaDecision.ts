import { IDEA_RATINGS, IDEA_STAGES, IDEA_VERDICTS } from '../ideas/ideaValues';
import type { IdeaStage, IdeaVerdict } from '../ideas/ideaValues';
import { boldOpening, splitCall } from './closingCall';
import { findSection, parseFields, parseItems, parseReportDoc, parseTable, sectionProse } from './reportDoc';
import type { ReportDoc, ReportField } from './reportDoc';
import { headerStrip } from './reportMeta';
import type { HandoffField, IdeaClosing, IdeaDecision, ScoreRow } from './reportPageModel';
import { knownValue, parseReportHeader } from './reportValues';

const MARKER = /\[NEEDS CLARIFICATION:\s*([^\]]*)\]/gi;
const PLACEHOLDER = /^\[[^\]]*\]$/;
const STAGE_NAMES = [...IDEA_STAGES, 'define', 'shape'] as const;
const STAGE_ALIASES: Record<string, IdeaStage> = { define: 'problem', shape: 'concept' };

/** The verdict's own opening and the first sentence after it, then the rest. */
function splitRationale(prose: string): { opening?: string; lead?: string; rationale?: string } {
    const text = prose.trim();
    const opening = boldOpening(text);
    const { call, reason } = splitCall(text.slice(opening.length));
    return { opening: opening || undefined, lead: call, rationale: reason };
}

function scoreRows(doc: ReportDoc): ScoreRow[] {
    const section = findSection(doc, 'Scorecard');
    if (!section) {
        return [];
    }
    const rows: ScoreRow[] = [];
    for (const cells of parseTable(section.body)) {
        const criterion = (cells['criterion'] ?? '').trim();
        if (!criterion) {
            continue;
        }
        const row: ScoreRow = { criterion };
        const rating = knownValue(IDEA_RATINGS, cells['rating']);
        if (rating) {
            row.rating = rating;
        }
        const reason = (cells['justification'] ?? '').trim();
        if (reason) {
            row.reason = reason;
        }
        rows.push(row);
    }
    return rows;
}

function filled(text: string): string {
    const trimmed = text.trim();
    return PLACEHOLDER.test(trimmed) && !/^\[NEEDS CLARIFICATION:/i.test(trimmed) ? '' : trimmed;
}

function field(fields: ReportField[], term: string): string {
    return fields.find((entry) => entry.term.toLowerCase().startsWith(term))?.text ?? '';
}

function blockingQuestions(text: string): string[] {
    const marked = [...text.matchAll(MARKER)].map((match) => match[1]);
    const listed = marked.length ? marked : parseItems(text);
    const questions = (listed.length ? listed : [filled(text)]).map((question) => question.trim()).filter(Boolean);
    return [...new Set(questions)];
}

function revisitStage(text: string): IdeaStage | undefined {
    const stage = knownValue(STAGE_NAMES, text);
    return stage ? STAGE_ALIASES[stage] ?? (stage as IdeaStage) : undefined;
}

function closingFor(doc: ReportDoc, verdict: IdeaVerdict, rationale?: string): IdeaClosing | undefined {
    if (verdict === 'go') {
        const section = findSection(doc, 'If go');
        const fields: HandoffField[] = (section ? parseFields(section.body) : [])
            .map((entry) => ({ term: entry.term, text: filled(entry.text) }))
            .filter((entry) => entry.term && entry.text);
        return fields.length ? { verdict, fields } : undefined;
    }
    if (verdict === 'needs-clarification') {
        const section = findSection(doc, 'If needs-clarification') ?? findSection(doc, 'If needs clarification');
        const fields = section ? parseFields(section.body) : [];
        const questions = blockingQuestions(field(fields, 'blocking question'));
        const revisit = revisitStage(field(fields, 'revisit stage'));
        if (!questions.length && !revisit) {
            return undefined;
        }
        return revisit ? { verdict, questions, revisit } : { verdict, questions };
    }
    const section = findSection(doc, 'Revisit trigger');
    const trigger = section ? filled(sectionProse(section.body)) : '';
    if (trigger) return { verdict: 'kill', trigger };
    return rationale ? { verdict: 'kill', trigger: rationale, fromRationale: true } : undefined;
}

export function buildIdeaDecision(text: string): IdeaDecision | undefined {
    try {
        const source = String(text ?? '');
        const verdict = knownValue(IDEA_VERDICTS, parseReportHeader(source).fields.get('verdict'));
        if (!verdict) {
            return undefined;
        }
        const doc = parseReportDoc(source);
        const rationaleSection = findSection(doc, 'Verdict & Rationale');
        if (!rationaleSection && !findSection(doc, 'Scorecard')) {
            return undefined;
        }
        const decision: IdeaDecision = { strip: headerStrip('decision', source), verdict, scorecard: scoreRows(doc) };
        const { opening, lead, rationale } = splitRationale(rationaleSection ? sectionProse(rationaleSection.body) : '');
        if (opening) decision.opening = opening;
        if (lead) {
            decision.lead = lead;
        }
        if (rationale) {
            decision.rationale = rationale;
        }
        const closing = closingFor(doc, verdict, rationale);
        if (closing) {
            decision.closing = closing;
            if (closing.verdict === 'kill' && closing.fromRationale) {
                delete decision.rationale;
            }
        }
        return decision;
    } catch {
        return undefined;
    }
}
