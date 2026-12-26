import type { ReportBadgeTone, ReportPageResult } from 'speckit-viewer/contract/viewer';
import type { BugFixStatus, BugSeverity, BugVerdict } from '../bugs/bugValues';
import type { IdeaRating, IdeaStage, IdeaVerdict } from '../ideas/ideaValues';

export type BugLead =
    | 'closed'
    | 'in-review'
    | 'stale'
    | 'verified'
    | 'fixed-untested'
    | 'test-failed'
    | 'test-partial'
    | 'test-unclear'
    | 'assessed';

export interface BugMeta {
    reported?: string;
    source?: string;
    verdict?: BugVerdict;
    severity?: BugSeverity;
    fixStatus?: BugFixStatus;
}

export interface ChangedFile {
    path: string;
    change?: string;
    note?: string;
}

export interface DiffBlock {
    language?: string;
    code: string;
}

export type BugStepId = 'wrong' | 'changed' | 'verified';

export interface BugStep {
    id: BugStepId;
    state: 'done' | 'next';
    /** How its report came out, when not simply well. The same mark as in the rail. */
    result?: ReportPageResult;
    /** Written for an assessment that has since changed. */
    old?: boolean;
    when?: string;
    body?: string;
    files?: ChangedFile[];
    diffs?: DiffBlock[];
    /** The test's checks, already drawn as evidence rows. */
    checksHtml?: string;
    /** What the test says to do, and why. */
    call?: string;
    reason?: string;
}

export interface EngineStepView {
    label: string;
    detail: string;
    state: 'done' | 'waiting' | 'failed' | 'running';
}

/** What spec-kit's run log says about the bug, already worded for the page. */
export interface BugEngineView {
    /** `record`: the times come from Companion's bug hooks, not from a spec-kit workflow run. */
    source: 'engine' | 'record';
    runId?: string;
    workflow?: string;
    steps: EngineStepView[];
    /** `answerable`: the gate is spec-kit's own review gate, so the page can offer Approve and Reject. */
    paused?: { gate: string; resume?: string; answerable?: boolean };
}

export type BugReportName = 'fix' | 'test';

export interface BugStory {
    lead: BugLead;
    meta: BugMeta;
    steps: [BugStep, BugStep, BugStep];
    risks: string[];
    nextAction?: string;
    engine?: BugEngineView;
    /** Reports written for an earlier assessment. */
    stale?: BugReportName[];
}

export interface ScoreRow {
    criterion: string;
    rating?: IdeaRating;
    reason?: string;
}

export interface HandoffField {
    term: string;
    text: string;
}

export type IdeaClosing =
    | { verdict: 'go'; fields: HandoffField[] }
    | {
          verdict: 'needs-clarification';
          /** The blocking questions, already drawn as question rows. */
          questionsHtml?: string;
          questionCount: number;
          revisit?: IdeaStage;
      }
    | { verdict: 'kill'; trigger: string; fromRationale?: boolean };

export interface IdeaDecision {
    /** The document's own facts, already drawn as the strip that opens every report. */
    strip?: string;
    verdict: IdeaVerdict;
    /** The bold verdict the rationale opens with, as written. */
    opening?: string;
    lead?: string;
    rationale?: string;
    scorecard: ScoreRow[];
    closing?: IdeaClosing;
}

/** A spec made from an idea: its name and the absolute path of its spec document. */
export interface LinkedSpec {
    name: string;
    path: string;
}

export interface ReportNav {
    kind: 'bug' | 'idea';
    /** Specs whose record names this idea's folder as their source. */
    specs?: LinkedSpec[];
    /** Colours the header badge. */
    badgeTone?: ReportBadgeTone;
    /** How each page came out, by document. A written page with no entry simply came out well. */
    results?: Partial<Record<string, ReportPageResult>>;
    /** Answers sent from this page and not yet written into its reports, by question. */
    sent?: Record<string, string>;
    page?: BugStory | IdeaDecision;
}
