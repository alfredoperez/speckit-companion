import * as fs from 'fs';
import * as path from 'path';
import { BUG_SET, readBugReport, staleReports, type BugReport } from 'speckit-viewer/node/bugs/bugReports';
import { IDEA_SET, ideasDir, readIdeaReport } from '../ideas/ideaReports';
import type { ReportFile, ReportSet } from 'speckit-viewer/node/reports/reportSet';
import { buildBugStory } from 'speckit-viewer/core/reports/bugStory';
import { askedElsewhere } from 'speckit-viewer/core/reports/asking';
import { buildIdeaDecision } from 'speckit-viewer/core/reports/ideaDecision';
import type { BugStory, IdeaDecision, LinkedSpec } from 'speckit-viewer/core/reports/reportPageModel';
import { resolveSpecDirectories } from '../../core/specDirectoryResolver';
import { readSpecContextSyncSafe } from '../specs/specContextReader';
import { featureSpecPath } from '../specs/featureSpecPath';
import { bugActions, ideaActions, type ReportAction } from '../processes/processActions';
import { getProjectRootForPath } from '../../core/projectRoot';
import type { ReportBadgeTone } from 'speckit-viewer/contract/viewer';
import { bugPageResults, bugTone, ideaPageResults, ideaTone, type PageResults } from 'speckit-viewer/core/reports/pageResults';
import { processExtensionInfo, type ProcessExtensionId } from '../../speckit/processExtensions';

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

export const REPORT_SETS: Record<ReportSetId, ReportSet<string>> = { bugs: BUG_SET, ideas: IDEA_SET };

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

/** A turned-off extension's commands don't run, so its pages offer none. */
function extensionOff(id: ProcessExtensionId, directory: string): boolean {
    const root = getProjectRootForPath(directory);
    return !!root && processExtensionInfo(root, id).disabled;
}

const READERS: Record<ReportSetId, (directory: string) => ReportPanelItem | undefined> = {
    bugs: directory => {
        const bug = readBugReport(directory);
        if (!bug) return undefined;
        const off = extensionOff('bug', directory);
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
    ideas: directory => {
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
            folder: folderOf(ideasDir(getProjectRootForPath(directory)), idea.slug),
            actions: extensionOff('assess', directory) ? [] : ideaActions(idea),
            decisionPath: idea.reports.decision.exists ? idea.reports.decision.path : undefined,
        };
    },
};

export function readReportPanel(set: ReportSetId, directory: string): ReportPanelItem | undefined {
    return READERS[set](directory);
}

const normFolder = (p: string): string => p.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');

/** Specs whose run record names `folder` (workspace-relative) as their source. */
export async function specsFromIdea(folder: string, root: string): Promise<LinkedSpec[]> {
    const want = normFolder(folder);
    const found: LinkedSpec[] = [];
    let specs: Awaited<ReturnType<typeof resolveSpecDirectories>>;
    try {
        specs = await resolveSpecDirectories(root);
    } catch {
        return found;
    }
    for (const spec of specs) {
        try {
            const dir = path.join(root, spec.path);
            const context = readSpecContextSyncSafe(dir);
            if (typeof context?.source !== 'string' || normFolder(context.source) !== want) continue;
            found.push({ name: context.specName || spec.name, path: featureSpecPath(dir) });
        } catch {
            continue;
        }
    }
    return found;
}
