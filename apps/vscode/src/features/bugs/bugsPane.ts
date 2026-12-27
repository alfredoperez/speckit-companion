import * as vscode from 'vscode';
import { dispatchRoot, formatCommandForProvider } from '../../ai-providers/aiProvider';
import type { ProcessPaneConfig } from '../processes/processPaneProvider';
import { BUG_SET, BugReport, BugReportKind, BugState, readBugReports, staleReports } from 'speckit-viewer/node/bugs/bugReports';
import { formatSeconds, gateLabel } from 'speckit-viewer/node/bugs/engineRuns';

const STATE_COLOURS: Record<BugState, string | undefined> = {
    'in-review': 'charts.purple',
    'to-fix': 'charts.yellow',
    'to-test': 'charts.blue',
    verified: 'testing.iconPassed',
    closed: undefined,
};

function stepTimes(bug: BugReport): string[] {
    return (bug.engine?.steps ?? [])
        .filter(step => !step.gate && step.state === 'done' && step.seconds !== undefined)
        .map(step => `${step.id} ${formatSeconds(step.seconds ?? 0)}`);
}

function latestOutcome(bug: BugReport): string | undefined {
    if (bug.engine?.pausedAt) return `paused at ${gateLabel(bug.engine.pausedAt)}`;
    const old = staleReports(bug);
    if (old.length > 0) return `old ${old.join(' and ')}`;
    if (bug.testResult) return bug.testResult === 'verified' ? 'verified' : `test ${bug.testResult}`;
    if (bug.stages.includes('test')) return 'test result unclear';
    if (bug.fixStatus) return `fix ${bug.fixStatus === 'not-applied' ? 'not applied' : bug.fixStatus}`;
    return bug.verdict;
}

export const bugsPaneConfig: ProcessPaneConfig<BugReportKind, BugReport> = {
    name: 'Bugs',
    set: BUG_SET,
    read: readBugReports,
    groups: [
        { id: 'in-review', label: 'Waiting for your review', icon: 'eye' },
        { id: 'to-fix', label: 'To fix', icon: 'wrench' },
        { id: 'to-test', label: 'To test', icon: 'beaker' },
        { id: 'verified', label: 'Verified', icon: 'pass' },
        { id: 'closed', label: 'Closed', icon: 'circle-slash' },
    ],
    groupOf: bug => bug.state,
    describe: bug => [bug.severity, ...stepTimes(bug), latestOutcome(bug)].filter(Boolean).join(' · ') || undefined,
    icon: bug => {
        const colour = STATE_COLOURS[bug.state];
        return new vscode.ThemeIcon('bug', colour ? new vscode.ThemeColor(colour) : undefined);
    },
    extensionId: 'bug',
    installLabel: "Install Spec Kit's bug extension",
    bundleLabel: 'Or add the bug fix bundle',
    emptyLabel: root => `No bugs yet. Start one with /${formatCommandForProvider('speckit.bug.assess', undefined, dispatchRoot(root))}.`,
};
