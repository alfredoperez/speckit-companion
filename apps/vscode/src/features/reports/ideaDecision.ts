import { IDEA_RATINGS, IDEA_STAGES, IDEA_VERDICTS } from '../ideas/ideaValues';
import type { IdeaStage, IdeaVerdict } from '../ideas/ideaValues';
import type { AskedElsewhere } from './asking';
import { boldOpening, splitCall } from './closingCall';
import { questionListHtml } from './questionRows';
import { findSection, parseFields, parseItems, parseReportDoc, parseTable, sectionProse } from './reportDoc';
import type { ReportDoc, ReportField } from './reportDoc';
import { headerStrip } from './reportMeta';
import type { HandoffField, IdeaClosing, IdeaDecision, ScoreRow } from './reportPageModel';
import { knownValue, parseReportHeader } from './reportValues';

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

/** The questions that block a decision as rows. One the file marks as open can be answered. */
function blockingQuestions(text: string, elsewhere: AskedElsewhere): { questionsHtml?: string; questionCount: number } {
    const lines = text.split('\n');
    const list = lines.findIndex(line => /^\s*(?:[-*+]|\d+[.)])\s/.test(line));
    const before = filled((list < 0 ? lines : lines.slice(0, list)).join('\n'));
    const items = [...new Set([before, ...parseItems(text)].map(item => item.replace(/\s+/g, ' ').trim()).filter(item => item && !/^\[NEEDS CLARIFICATION:?\s*\]$/i.test(item)))];
    if (!items.length) return { questionCount: 0 };
    const { html, rows, asked } = questionListHtml(items, elsewhere);
    return { questionsHtml: html, questionCount: asked || rows };
}

function revisitStage(text: string): IdeaStage | undefined {
    const stage = knownValue(STAGE_NAMES, text);
    return stage ? STAGE_ALIASES[stage] ?? (stage as IdeaStage) : undefined;
}

function closingFor(doc: ReportDoc, verdict: IdeaVerdict, elsewhere: AskedElsewhere, rationale?: string): IdeaClosing | undefined {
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
        const questions = blockingQuestions(field(fields, 'blocking question'), elsewhere);
        const revisit = revisitStage(field(fields, 'revisit stage'));
        if (!questions.questionCount && !revisit) {
            return undefined;
        }
        return { verdict, ...questions, ...(revisit && { revisit }) };
    }
    const section = findSection(doc, 'Revisit trigger');
    const trigger = section ? filled(sectionProse(section.body)) : '';
    if (trigger) return { verdict: 'kill', trigger };
    return rationale ? { verdict: 'kill', trigger: rationale, fromRationale: true } : undefined;
}

export function buildIdeaDecision(text: string, elsewhere: AskedElsewhere = []): IdeaDecision | undefined {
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
        const closing = closingFor(doc, verdict, elsewhere, rationale);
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
