import * as vscode from 'vscode';
import { dispatchRoot, formatCommandForProvider } from '../../ai-providers/aiProvider';
import type { ProcessPaneConfig } from '../processes/processPaneProvider';
import { BUG_SET, BUG_STATE_LABELS, bugOutcome, BugReport, BugReportKind, BugState, readBugReports } from 'speckit-viewer/node/bugs/bugReports';
import { formatSeconds } from 'speckit-viewer/node/bugs/engineRuns';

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

export const bugsPaneConfig: ProcessPaneConfig<BugReportKind, BugReport> = {
    name: 'Bugs',
    set: BUG_SET,
    read: readBugReports,
    groups: [
        { id: 'in-review', label: BUG_STATE_LABELS['in-review'], icon: 'eye' },
        { id: 'to-fix', label: BUG_STATE_LABELS['to-fix'], icon: 'wrench' },
        { id: 'to-test', label: BUG_STATE_LABELS['to-test'], icon: 'beaker' },
        { id: 'verified', label: BUG_STATE_LABELS['verified'], icon: 'pass' },
        { id: 'closed', label: BUG_STATE_LABELS['closed'], icon: 'circle-slash' },
    ],
    groupOf: bug => bug.state,
    describe: bug => [bug.severity, ...stepTimes(bug), bugOutcome(bug)].filter(Boolean).join(' · ') || undefined,
    icon: bug => {
        const colour = STATE_COLOURS[bug.state];
        return new vscode.ThemeIcon('bug', colour ? new vscode.ThemeColor(colour) : undefined);
    },
    extensionId: 'bug',
    installLabel: "Install Spec Kit's bug extension",
    bundleLabel: 'Or add the bug fix bundle',
    emptyLabel: root => `No bugs yet. Start one with /${formatCommandForProvider('speckit.bug.assess', undefined, dispatchRoot(root))}.`,
};
