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
import type { PlanQuestion } from '../core/planQuestion';

/** A footer action as it crosses to the viewer: the host's visibility predicate is stripped. */
export interface SerializedFooterAction {
    id: string;
    label: string;
    scope: FooterScope;
    tooltip: string;
    /** The button takes a line of the person's own words: optional beside a press, or required to run at all. */
    words?: 'optional' | 'required';
    /** What the button can build one of, instead of everything. */
    parts?: Array<{ id: string; label: string }>;
}

/** One spec in a chain. `extends` and `supersedes` name other entries by folder. */
export interface SpecChainNode {
    /** The path from the project root, or the recorded text when it is not a spec here. */
    folder: string;
    name: string;
    /** True when the host found it in the project, so the Overview can open it. */
    isSpec?: boolean;
    status?: string;
    extends?: string;
    supersedes?: string;
    /** The spec whose roadmap this one is a slice of. */
    parent?: string;
}

/** The specs joined to the open one by extends and replaces links. */
export interface SpecChain {
    /** The open spec's folder. */
    open: string;
    specs: SpecChainNode[];
}

/** A change split into slices, as the parent and each slice show it. */
export interface Roadmap {
    /** The open spec's folder: the parent's, or one slice's. */
    open: string;
    parent: SpecChainNode;
    /** In the order they are built. */
    slices: SpecChainNode[];
}

export interface EarlierDecisions {
    folder: string;
    name: string;
    relation: 'extends' | 'supersedes';
    decisions: ViewerDecision[];
}

/** What only the host can know, because it takes the project's other specs to tell. `linksOf` in the core builds it. */
export interface SpecLinks {
    /** Every spec linked to this one by extends or replaces, itself included. Absent when it has no links. */
    specChain?: SpecChain;
    /** The slices this spec was split into, or the ones it sits among. Absent for a spec with neither. */
    roadmap?: Roadmap;
    /** Decisions recorded by the specs this one extends or replaces, read from their own records. */
    earlierDecisions?: EarlierDecisions[];
}

/** What the record alone cannot say, because it takes the spec's files or git to tell. `factsOf` in `/node` builds it. */
export interface SpecFacts {
    /** What converge found; absent when it never ran. */
    converge?: ConvergeResult;
    /** Files changed since each check ran, by the snapshot (`tree`) the check names. */
    changedSinceCheck?: Record<string, number>;
    /** Documents whose text is not the one last reviewed. */
    reviewChanges?: Record<string, { reviewedAt: string }>;
    /** The question the plan stopped at. */
    planQuestion?: PlanQuestion;
}

/** What the viewer draws for a spec, derived by the host from `.spec-context.json`. */
export interface ViewerState extends SpecLinks {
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
    /** The question the plan stopped at and the answers it offers. Absent when the plan waits for nobody. */
    planQuestion?: PlanQuestion;
    /** Every task is done and the build's checks and review still run. */
    checksRunning?: boolean;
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
    amendments?: AmendmentEntry[];
    expectations?: string[];
    context?: string[];
    verified?: ViewerVerification[];
    coverage?: ViewerCoverageRow[];
    classification?: ClassificationEntry;
    risk?: RiskEntry;
    requirementsCheck?: RequirementsCheckEntry;
    leastSure?: string;
    /** The Companion workflow that ran. Absent on a stock or older record. */
    workflowName?: string;
    /** The run looked for an earlier spec and found none. */
    noEarlierSpec?: boolean;
    /** Converge result; absent when converge never ran. */
    converge?: ConvergeResult;
}
