import { splitCall } from './closingCall';
import { COMMAND, checkRowsHtml, checksOf } from './evidenceRows';
import { formatReportDate } from './reportMeta';
import {
    BUG_FIX_STATUSES,
    BUG_SEVERITIES,
    BUG_TEST_RESULTS,
    BUG_VERDICTS,
    BugFixStatus,
    BugTestResult,
    BugVerdict,
} from '../bugs/bugValues';
import { ReportDoc, fencedBlocks, findSection, parseItems, parseReportDoc, parseTable, sectionProse } from './reportDoc';
import { EngineRun, formatSeconds, gateChoice, gateLabel, resumeCommand } from '../bugs/engineFormat';
import type { RecordStage } from '../bugs/bugRecord';
import type { Freshness } from '../bugs/bugFreshness';
import type { BugEngineView, BugLead, BugMeta, BugReportName, BugStep, BugStory, ChangedFile, DiffBlock, EngineStepView } from './reportPageModel';
import { bugPageResults } from './pageResults';
import { knownValue, parseReportHeader } from './reportValues';

export interface BugReportTexts {
    assessment?: string;
    fix?: string;
    test?: string;
}

export interface BugStoryExtras {
    engine?: EngineRun;
    /** Used only when there is no engine run, so a stage is never shown twice. */
    record?: RecordStage[];
    /** When each report file was last written on this machine, in ms. Used only when its header has a day and no time. */
    writtenAt?: Partial<Record<'assessment' | BugReportName, number>>;
    freshness?: Partial<Record<BugReportName, Freshness>>;
}

interface Report {
    fields: Map<string, string>;
    doc: ReportDoc;
}

const PLACEHOLDER = '[NEEDS CLARIFICATION';
const CLARIFICATION = /^\[NEEDS CLARIFICATION:?\s*([\s\S]*?)\]\s*$/i;
const NOTHING = /^[*_\s]*(?:none|n\/a)(?![\w-])(?!\s+of\b)/i;

function read(text: string | undefined): Report | undefined {
    return typeof text === 'string' ? { fields: parseReportHeader(text).fields, doc: parseReportDoc(text) } : undefined;
}

function prose(report: Report | undefined, heading: string): string | undefined {
    const section = report && findSection(report.doc, heading);
    return (section && sectionProse(section.body)) || undefined;
}

function sectionBody(report: Report | undefined, heading: string): string {
    return (report && findSection(report.doc, heading)?.body) || '';
}

function text(value: string | undefined): string | undefined {
    return value?.trim() || undefined;
}

function changedFiles(fix: Report | undefined): ChangedFile[] {
    const files: ChangedFile[] = [];
    for (const row of parseTable(sectionBody(fix, 'Changes'))) {
        const path = text(row.file);
        if (!path) continue;
        const file: ChangedFile = { path };
        const change = text(row.change);
        const note = text(row.notes);
        if (change) file.change = change;
        if (note) file.note = note;
        files.push(file);
    }
    return files;
}

function diffBlocks(fix: Report | undefined): DiffBlock[] {
    const diffs: DiffBlock[] = [];
    for (const block of fencedBlocks(sectionBody(fix, 'Diff Highlights'))) {
        if (!block.code.trim()) continue;
        diffs.push(block.language ? { language: block.language, code: block.code } : { code: block.code });
    }
    return diffs;
}

/** The test's checks drawn as in the test itself, without their commands: the Test tab holds those. */
function checksHtml(test: Report | undefined): string | undefined {
    const rows = parseTable(sectionBody(test, 'Checks Performed')).filter(row => Object.values(row).some(text));
    if (!rows.length) return undefined;
    const checks = checksOf(rows) ?? rows.map(({ check = '', ...cells }) => ({ name: check, notes: Object.entries(cells).filter(([header, cell]) => cell && !COMMAND.test(header)).map(([, cell]) => cell) }));
    return checkRowsHtml(checks.map(check => ({ ...check, command: undefined })));
}

function riskItems(sources: [Report | undefined, string][]): string[] {
    const seen = new Set<string>();
    const risks: string[] = [];
    for (const [report, heading] of sources) {
        for (const raw of parseItems(sectionBody(report, heading))) {
            const wrapped = CLARIFICATION.exec(raw.trim());
            const item = (wrapped ? wrapped[1] : raw).trim();
            const key = item.toLowerCase();
            if (!item || NOTHING.test(item) || seen.has(key)) continue;
            seen.add(key);
            risks.push(item);
        }
    }
    return risks;
}

function capitalised(word: string): string {
    return word.charAt(0).toUpperCase() + word.slice(1);
}

function engineView(run: EngineRun): BugEngineView {
    const steps: EngineStepView[] = run.steps.map(step => {
        if (step.state === 'paused') return { label: capitalised(gateLabel(step.id)), detail: 'Waiting for you', state: 'waiting' };
        const took = step.seconds === undefined ? '' : formatSeconds(step.seconds);
        const label = capitalised(step.gate ? gateLabel(step.id) : step.id);
        if (step.state === 'failed') return { label, detail: took ? `Failed after ${took}` : 'Failed', state: 'failed' };
        if (step.state === 'running') return { label, detail: 'Running', state: 'running' };
        return { label, detail: step.gate ? 'Approved' : took, state: 'done' };
    });
    const view: BugEngineView = { source: 'engine', runId: run.runId, workflow: run.workflowId, steps };
    if (run.pausedAt) {
        view.paused = { gate: gateLabel(run.pausedAt) };
        const resume = resumeCommand(run.runId);
        if (resume) view.paused.resume = resume;
        if (gateChoice(run, 'approve')) view.paused.answerable = true;
    }
    return view;
}

function recordView(stages: RecordStage[]): BugEngineView {
    const steps: EngineStepView[] = stages.map(stage => {
        const label = capitalised(stage.id);
        if (stage.state === 'stopped') return { label, detail: 'Stopped before its report', state: 'failed' };
        if (stage.state === 'running') return { label, detail: 'Running', state: 'running' };
        const took = stage.seconds === undefined ? '' : formatSeconds(stage.seconds);
        return { label, detail: [took, stage.outcome].filter(Boolean).join(' · '), state: 'done' };
    });
    return { source: 'record', steps };
}

function leadOf(
    verdict: BugVerdict | undefined,
    fixStatus: BugFixStatus | undefined,
    testResult: BugTestResult | undefined,
    hasFix: boolean,
    hasTest: boolean,
    paused: boolean,
    stale: boolean
): BugLead {
    if (verdict === 'invalid') return 'closed';
    if (paused) return 'in-review';
    if (stale) return 'stale';
    if (hasTest) {
        if (testResult === 'verified') return 'verified';
        if (testResult === 'partial') return 'test-partial';
        return testResult ? 'test-failed' : 'test-unclear';
    }
    if (hasFix) return fixStatus === 'not-applied' ? 'assessed' : 'fixed-untested';
    return 'assessed';
}

function build(texts: BugReportTexts, nextAction?: string, extras?: BugStoryExtras): BugStory | undefined {
    const assessment = read(texts?.assessment);
    if (!assessment) return undefined;
    const fix = read(texts.fix);
    const test = read(texts.test);

    const wrongBody = [prose(assessment, 'Symptom'), prose(assessment, 'Root Cause Hypothesis')].filter(Boolean).join('\n\n');
    if (!wrongBody) return undefined;

    const verdict = knownValue(BUG_VERDICTS, assessment.fields.get('verdict'));
    const severity = knownValue(BUG_SEVERITIES, assessment.fields.get('severity'));
    const fixStatus = knownValue(BUG_FIX_STATUSES, fix?.fields.get('status'));
    const testResult = knownValue(BUG_TEST_RESULTS, test?.fields.get('result'));

    const meta: BugMeta = {};
    const reported = formatReportDate(assessment.fields.get('created'));
    const source = text(assessment.fields.get('source'));
    if (reported) meta.reported = reported;
    if (source && !source.includes(PLACEHOLDER)) meta.source = source;
    if (verdict && (testResult || fixStatus)) meta.verdict = verdict;
    if (severity) meta.severity = severity;
    if (fixStatus && testResult) meta.fixStatus = fixStatus;

    const results = bugPageResults({ fixStatus, testResult });
    const wrong: BugStep = { id: 'wrong', state: 'done', body: wrongBody };
    const changed: BugStep = { id: 'changed', state: fix && fixStatus !== 'not-applied' ? 'done' : 'next' };
    const verified: BugStep = { id: 'verified', state: test && !results.test ? 'done' : 'next' };
    if (results.fix) changed.result = results.fix;
    if (results.test) verified.result = results.test;

    const whens: [BugStep, string | undefined][] = [
        [wrong, assessment.fields.get('created')],
        [changed, fix?.fields.get('fixed')],
        [verified, test?.fields.get('tested')],
    ];
    const kinds = ['assessment', 'fix', 'test'] as const;
    let previous: number | undefined;
    whens.forEach(([step, raw], index) => {
        const when = formatReportDate(raw);
        if (!when) {
            previous = undefined;
            return;
        }
        const timed = raw && /\d{1,2}:\d{2}/.test(raw) ? Date.parse(raw) : NaN;
        const written = extras?.writtenAt?.[kinds[index]];
        // A file time counts only on the day the header names: a checkout or a later edit moves it.
        const fileTime = written !== undefined && Number.isFinite(written) && localDay(written) === when ? written : undefined;
        const at = Number.isFinite(timed) ? timed : fileTime;
        if (at === undefined) {
            step.when = when;
            previous = undefined;
            return;
        }
        const clock = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        const parts = [`${Number.isFinite(timed) ? localDay(at) : when}, ${clock}`];
        if (previous !== undefined && at >= previous) parts.push(`${formatSeconds((at - previous) / 1000)} later`);
        if (!Number.isFinite(timed)) parts.push('time from this machine');
        step.when = parts.join(' · ');
        if (previous === undefined || at >= previous) previous = at;
    });

    const changedBody = prose(fix, 'Summary');
    const files = changedFiles(fix);
    const diffs = diffBlocks(fix);
    if (changedBody) changed.body = changedBody;
    if (files.length) changed.files = files;
    if (diffs.length) changed.diffs = diffs;

    const verifiedBody = prose(test, 'Summary');
    const checks = checksHtml(test);
    const { call, reason } = splitCall(sectionBody(test, 'Recommendation'));
    if (verifiedBody) verified.body = verifiedBody;
    if (checks) verified.checksHtml = checks;
    if (call) verified.call = call;
    if (reason) verified.reason = reason;

    // What is left after testing replaces what was feared before it, which the test report restates.
    const residual = riskItems([[test, 'Residual Risks']]);
    const named = (value: Freshness) => (['fix', 'test'] as const).filter(kind => extras?.freshness?.[kind] === value);
    const stale = named('stale');
    for (const kind of stale) {
        const step = kind === 'fix' ? changed : verified;
        step.state = 'next';
        delete step.result;
        step.old = true;
    }
    const story: BugStory = {
        lead: leadOf(verdict, fixStatus, testResult, !!fix, !!test, !!extras?.engine?.pausedAt, stale.length > 0),
        meta,
        steps: [wrong, changed, verified],
        risks: residual.length > 0 ? residual : riskItems([
            [assessment, 'Risks & Considerations'],
            [assessment, 'Open Questions'],
        ]),
    };
    const action = typeof nextAction === 'string' ? nextAction.trim() : '';
    if (action) story.nextAction = action;
    if (extras?.engine && (extras.engine.steps.length > 0 || extras.engine.pausedAt)) story.engine = engineView(extras.engine);
    else if (!extras?.engine && extras?.record?.length) story.engine = recordView(extras.record);
    if (stale.length > 0) story.stale = stale;
    return story;
}

/** "Oct 1, 2026" for an instant, on this machine's calendar. */
function localDay(at: number): string {
    return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function buildBugStory(texts: BugReportTexts, nextAction?: string, extras?: BugStoryExtras): BugStory | undefined {
    try {
        return build(texts, nextAction, extras);
    } catch {
        return undefined;
    }
}
