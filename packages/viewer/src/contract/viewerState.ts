import type {
    AmendmentEntry,
    CheckpointStatus,
    ClassificationEntry,
    ConcernEntry,
    ConvergeResult,
    FooterScope,
    HistoryEntry,
    LivingSpecsView,
    ReviewComment,
    RequirementsCheckEntry,
    RiskEntry,
    StepBadgeState,
    StepHistoryEntry,
    TaskSummary,
    TimingSummary,
    ViewerCoverageRow,
    ViewerDecision,
    ViewerVerification,
} from './specContext';

/** A footer action as it crosses to the viewer: the host's visibility predicate is stripped. */
export interface SerializedFooterAction {
    id: string;
    label: string;
    scope: FooterScope;
    tooltip: string;
}

/** Another spec in the project, by its folder and readable name. */
export interface SpecLink {
    folder: string;
    name: string;
}

export interface EarlierDecisions extends SpecLink {
    relation: 'extends' | 'supersedes';
    decisions: ViewerDecision[];
}

/** What the viewer draws for a spec, derived by the host from `.spec-context.json`. */
export interface ViewerState {
    status: string;
    activeStep: string;
    steps: Record<string, StepBadgeState>;
    pulse: string | null;
    highlights: string[];
    activeSubstep: { step: string; name: string } | null;
    footer: SerializedFooterAction[];
    history: HistoryEntry[];
    stepHistory: Record<string, StepHistoryEntry>;
    timing?: TimingSummary;
    approach?: string;
    lastAction?: string;
    taskSummaries?: Record<string, TaskSummary>;
    /** Normalized: legacy string entries arrive as `{decision}`. */
    decisions?: ViewerDecision[];
    concerns?: ConcernEntry[];
    filesModified?: string[];
    prUrl?: string;
    prNumber?: number;
    checkpointStatus?: CheckpointStatus;
    stepSummaries?: Record<string, Record<string, unknown>>;
    /** Persisted inline review comments, for restore + the Activity list. */
    reviewComments?: ReviewComment[];
    /** Open `[NEEDS CLARIFICATION]` markers in spec.md. Absent when none. */
    openQuestions?: number;
    /** Living specs this feature loaded/synced. Absent when none. */
    livingSpecs?: LivingSpecsView;
    /** Reasoning-trail capture, normalized for rendering. */
    intent?: string;
    request?: string;
    /** The ticket the spec came from, an id or a URL. */
    source?: string;
    /** True when `source` names an idea folder, so the Overview can open that idea. */
    sourceIsIdea?: boolean;
    /** An earlier spec folder this one extends. */
    extends?: string;
    /** An earlier spec folder this one replaces. */
    supersedes?: string;
    /** True when `extends` names one of the project's specs, so the Overview can open it. */
    extendsIsSpec?: boolean;
    /** True when `supersedes` names one of the project's specs, so the Overview can open it. */
    supersedesIsSpec?: boolean;
    /** Later specs that replace this one. */
    replacedBy?: SpecLink[];
    /** Later specs that extend this one. */
    extendedBy?: SpecLink[];
    /** Decisions recorded by the specs this one extends or replaces, read from their own records. */
    earlierDecisions?: EarlierDecisions[];
    amendments?: AmendmentEntry[];
    expectations?: string[];
    context?: string[];
    verified?: ViewerVerification[];
    coverage?: ViewerCoverageRow[];
    classification?: ClassificationEntry;
    risk?: RiskEntry;
    requirementsCheck?: RequirementsCheckEntry;
    leastSure?: string;
    /** Converge result; absent when converge never ran. */
    converge?: ConvergeResult;
}
