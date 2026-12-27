import * as fs from 'fs';
import * as path from 'path';
import type { ReportBadgeTone } from '../../contract/viewer';
import { askedElsewhere } from '../../core/reports/asking';
import { buildBugStory } from '../../core/reports/bugStory';
import { buildIdeaDecision } from '../../core/reports/ideaDecision';
import { bugPageResults, bugTone, ideaPageResults, ideaTone, type PageResults } from '../../core/reports/pageResults';
import type { BugStory, IdeaDecision } from '../../core/reports/reportPageModel';
import { BUG_SET, readBugReport, staleReports, type BugReport } from '../bugs/bugReports';
import { IDEAS_DIR, readIdeaReport } from '../ideas/ideaReports';
import { bugActions, ideaActions, ideaSpecDescription, type ReportAction } from './reportActions';
import type { ReportFile, ReportSet } from './reportSet';

export type ReportSetId = ReportSet<string>['id'];

export interface ReportPanelItem {
    slug: string;
    title: string;
    badge?: string;
    badgeTone?: ReportBadgeTone;
    results?: PageResults;
    /** Workspace-relative folder, always with forward slashes. */
    folder: string;
    actions: ReportAction[];
    decisionPath?: string;
    kind: 'bug' | 'idea';
    /** The document an item row opens. */
    defaultDocument: string;
    /** The document `page` stands for, and the page itself when it could be built. */
    pageDocument: string;
    page?: BugStory | IdeaDecision;
    /** Report documents written for an assessment that has since changed. */
    staleDocuments?: string[];
}

const folderOf = (setDir: string, slug: string): string => [...setDir.split(path.sep), slug, ''].join('/');

/** A report larger than this is still shown as written; it is just not read into a page. */
const MAX_PAGE_SOURCE_BYTES = 512 * 1024;

function textOf(report: ReportFile<string>): string | undefined {
    if (!report.exists) return undefined;
    try {
        if (fs.statSync(report.path).size > MAX_PAGE_SOURCE_BYTES) return undefined;
        return fs.readFileSync(report.path, 'utf-8');
    } catch {
        return undefined;
    }
}

function writtenAt(reports: Partial<Record<string, ReportFile<string>>>): Partial<Record<'assessment' | 'fix' | 'test', number>> {
    const times: Partial<Record<'assessment' | 'fix' | 'test', number>> = {};
    for (const kind of ['assessment', 'fix', 'test'] as const) {
        const report = reports[kind];
        if (!report?.exists) continue;
        try {
            times[kind] = fs.statSync(report.path).mtimeMs;
        } catch {
            continue;
        }
    }
    return times;
}

/** The header badge follows the bug's state, not its latest report. */
export function bugBadge(bug: Pick<BugReport, 'state' | 'outcome' | 'freshness' | 'verdict' | 'fixStatus' | 'testResult'>): Pick<ReportPanelItem, 'badge' | 'badgeTone'> {
    if (bug.state === 'in-review') return { badge: 'waiting for your review', badgeTone: 'review' };
    if (bug.state === 'to-fix' && staleReports(bug).length > 0) return { badge: 'to fix', badgeTone: 'to-fix' };
    const badgeTone = bugTone(bug);
    return { badge: bug.outcome, ...(badgeTone && { badgeTone }) };
}

/** What only the host knows: whether the kind's extension is turned off, and where the project keeps its ideas. */
export interface ReportPanelOptions {
    off?: boolean;
    ideasDir?: string;
}

const READERS: Record<ReportSetId, (directory: string, options: ReportPanelOptions) => ReportPanelItem | undefined> = {
    bugs: (directory, { off }) => {
        const bug = readBugReport(directory);
        if (!bug) return undefined;
        const actions = off ? [] : bugActions(bug);
        const page = buildBugStory(
            { assessment: textOf(bug.reports.assessment), fix: textOf(bug.reports.fix), test: textOf(bug.reports.test) },
            actions.find(action => action.primary)?.label,
            { engine: bug.engine, record: bug.record, freshness: bug.freshness, writtenAt: writtenAt(bug.reports) },
        );
        if (off && page?.engine?.paused) delete page.engine.paused.answerable;
        return {
            slug: bug.slug,
            title: bug.title,
            ...bugBadge(bug),
            results: bugPageResults(bug),
            folder: folderOf(BUG_SET.dir, bug.slug),
            actions,
            kind: 'bug',
            defaultDocument: page ? 'story' : bug.stages[0] ?? 'assessment',
            pageDocument: 'story',
            page,
            staleDocuments: staleReports(bug),
        };
    },
    ideas: (directory, { off, ideasDir = IDEAS_DIR }) => {
        const idea = readIdeaReport(directory);
        const decision = idea && textOf(idea.reports.decision);
        return idea && {
            kind: 'idea',
            defaultDocument: idea.latestStage,
            pageDocument: 'decision',
            page: decision ? buildIdeaDecision(decision, askedElsewhere('decision', idea.stages.map(kind => ({ kind, label: idea.reports[kind].label, text: textOf(idea.reports[kind]) ?? '' })))) : undefined,
            slug: idea.slug,
            title: idea.title,
            badge: idea.verdict,
            badgeTone: ideaTone(idea.verdict),
            results: ideaPageResults(idea.verdict),
            folder: folderOf(ideasDir, idea.slug),
            actions: off ? [] : ideaActions(idea),
            decisionPath: idea.reports.decision.exists ? idea.reports.decision.path : undefined,
        };
    },
};

export function readReportPanel(set: ReportSetId, directory: string, options: ReportPanelOptions = {}): ReportPanelItem | undefined {
    return READERS[set](directory, options);
}

/** The first paragraph under a decision's rationale, for a decision its page could not be built from. */
function firstRationaleParagraph(decisionPath: string | undefined): string {
    if (!decisionPath) return '';
    let lines: string[];
    try {
        lines = fs.readFileSync(decisionPath, 'utf-8').split(/\r?\n/);
    } catch {
        return '';
    }
    const heading = lines.findIndex(line => /^##\s+Verdict & Rationale\s*$/.test(line));
    if (heading === -1) return '';
    const rest = lines.slice(heading + 1);
    const start = rest.findIndex(line => line.trim() !== '');
    if (start === -1 || rest[start]!.startsWith('#')) return '';
    const end = rest.findIndex((line, i) => i > start && (line.trim() === '' || line.startsWith('#')));
    return rest.slice(start, end === -1 ? undefined : end).join(' ').trim();
}

/** What Create spec starts from for a decided idea. */
export function specDescriptionOf(item: ReportPanelItem): string {
    const decision = item.kind === 'idea' ? (item.page as IdeaDecision | undefined) : undefined;
    return ideaSpecDescription({
        title: item.title,
        folder: item.folder,
        rationale: [decision?.lead, decision?.rationale].filter(Boolean).join(' ') || firstRationaleParagraph(item.decisionPath),
        decision,
    });
}
