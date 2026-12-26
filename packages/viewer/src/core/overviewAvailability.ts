/** The recorded activity the Overview is drawn from; a structural slice of the viewer state. */
export interface RecordedActivity {
    approach?: string;
    lastAction?: string;
    prUrl?: string;
    taskSummaries?: object;
    decisions?: readonly unknown[];
    intent?: string;
    expectations?: readonly unknown[];
    verified?: readonly unknown[];
    coverage?: readonly unknown[];
    concerns?: readonly unknown[];
    amendments?: readonly unknown[];
    requirementsCheck?: unknown;
    leastSure?: string;
    earlierDecisions?: readonly unknown[];
    filesModified?: readonly unknown[];
    livingSpecs?: unknown;
    specChain?: unknown;
    roadmap?: unknown;
    history?: readonly unknown[];
    stepHistory?: object;
}

/** Whether the run recorded anything; a status, a step and the reader's review comments are not a run. */
export function hasAnyData(state: RecordedActivity): boolean {
    if (state.approach || state.lastAction || state.prUrl) return true;
    if (state.taskSummaries && Object.keys(state.taskSummaries).length > 0) return true;
    if (state.decisions && state.decisions.length > 0) return true;
    if (state.intent || (state.expectations && state.expectations.length > 0)) return true;
    if (state.verified && state.verified.length > 0) return true;
    if (state.coverage && state.coverage.length > 0) return true;
    if (state.concerns && state.concerns.length > 0) return true;
    if (state.amendments && state.amendments.length > 0) return true;
    if (state.filesModified && state.filesModified.length > 0) return true;
    if (state.requirementsCheck || state.leastSure) return true;
    if (state.earlierDecisions && state.earlierDecisions.length > 0) return true;
    if (state.livingSpecs || state.specChain || state.roadmap) return true;
    if (state.history && state.history.length > 0) return true;
    if (state.stepHistory && Object.keys(state.stepHistory).length > 0) return true;
    return false;
}

/** Whether a spec has an Overview to show; the viewer pane and the editor tab title both read this. */
export function hasOverview(
    viewerState: RecordedActivity | null | undefined,
    activityPanelEnabled: boolean,
): boolean {
    return activityPanelEnabled && !!viewerState && hasAnyData(viewerState);
}
