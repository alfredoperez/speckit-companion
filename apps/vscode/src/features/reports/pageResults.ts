import type { ReportBadgeTone, ReportPageResult } from 'speckit-viewer/contract/viewer';
import type { BugFixStatus, BugTestResult, BugVerdict } from '../bugs/bugValues';
import type { IdeaVerdict } from '../ideas/ideaValues';

export type PageResults = Partial<Record<string, ReportPageResult>>;

/** How a bug's pages came out. A page that came out well, or has no result of its own, is absent. */
export function bugPageResults(bug: { fixStatus?: BugFixStatus; testResult?: BugTestResult }): PageResults {
    const results: PageResults = {};
    if (bug.fixStatus === 'partial' || bug.fixStatus === 'not-applied') results.fix = 'partial';
    if (bug.testResult === 'partial' || bug.testResult === 'failed') results.test = bug.testResult;
    return results;
}

export function ideaPageResults(verdict: IdeaVerdict | undefined): PageResults {
    return verdict === 'needs-clarification' ? { decision: 'partial' } : {};
}

/** The chip's colour: that of the word it shows, which is the latest result. */
export function bugTone(bug: { verdict?: BugVerdict; fixStatus?: BugFixStatus; testResult?: BugTestResult }): ReportBadgeTone | undefined {
    const results = bugPageResults(bug);
    if (bug.testResult) return results.test;
    if (bug.fixStatus) return results.fix;
    return bug.verdict === 'invalid' ? 'closed' : undefined;
}

export function ideaTone(verdict: IdeaVerdict | undefined): ReportBadgeTone | undefined {
    return verdict === 'kill' ? 'closed' : ideaPageResults(verdict).decision;
}
