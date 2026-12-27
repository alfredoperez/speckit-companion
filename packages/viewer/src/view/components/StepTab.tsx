import type { SpecDocument, StalenessMap } from '../../contract';
import { navState, runIsLive, viewerState } from '../signals';
import { CONVERGE_STEP, IMPLEMENT_STEP, isConvergeInFlight, isStepInFlight } from '../../core/stepInFlight';
import { ElapsedTimer } from './ElapsedTimer';

const DOC_TO_STEP: Record<string, string> = {
    spec: 'specify',
    plan: 'plan',
    tasks: 'tasks',
};

const STEP_TOOLTIPS: Record<string, string> = {
    spec: 'Specify — define requirements and scenarios',
    plan: 'Plan — design the implementation approach',
    tasks: 'Tasks — break the plan into work items',
    done: 'Implement — execute and ship',
};

const RESULT_ICON = { failed: 'close', partial: 'remove' } as const;
const RESULT_WORD = { failed: 'failed', partial: 'not complete' } as const;

export interface StepTabProps {
    doc: SpecDocument;
    index: number;
    currentDoc: string;
    taskCompletionPercent: number;
    isViewingRelatedDoc: boolean;
    parentPhaseForRelated: string;
    activeStep?: string | null;
    currentStep?: string | null;
    stepHistory?: Record<string, { startedAt?: string; completedAt?: string | null }>;
    stalenessMap?: StalenessMap;
    hasRelatedChildren?: boolean;
    runningStepIndex?: number | null;
    /** This tab renders the live implement percent (the implement entry, or the last tab). */
    isPercentHost?: boolean;
    /** Tasks converge added that are still unchecked; shown as a +N badge on the tasks item. */
    convergeAdded?: number;
    onClick: (phase: string) => void;
}

export function StepTab(props: StepTabProps) {
    const { doc, index, currentDoc,
        taskCompletionPercent, isViewingRelatedDoc, parentPhaseForRelated,
        activeStep, currentStep, stepHistory, stalenessMap, hasRelatedChildren,
        runningStepIndex, isPercentHost, convergeAdded, onClick } = props;

    const phase = doc.type;
    const stepDocExists = doc.exists;
    const exists = stepDocExists || !!hasRelatedChildren;
    const isViewing = phase === currentDoc || (isViewingRelatedDoc && phase === parentPhaseForRelated);
    // Its open file is the one marked when a reader is on a file of this step.
    const isSelected = phase === currentDoc;
    const isStale = stalenessMap?.[phase]?.isStale ?? false;
    const staleReason = stalenessMap?.[phase]?.staleReason;
    const changedSinceReview = !!navState.value?.reviewChanges?.[phase];

    // A spec's steps are named by step ('specify'), its tabs by document ('spec').
    const stepName = DOC_TO_STEP[phase] ?? phase;

    const vs = viewerState.value;

    const run = {
        status: vs?.status,
        activeStep: activeStep === phase ? stepName : activeStep,
        currentStep,
        stepBadges: vs?.steps,
        stepHistory,
        taskCompletionPercent,
        planWaits: !!vs?.planQuestion,
        checksRunning: vs?.checksRunning,
    };
    const isWaiting = stepName === 'plan' && !!vs?.planQuestion;
    // The percent host stands in for implement when the rail has no implement entry.
    const hostsRunningImplement = !!isPercentHost && isStepInFlight(IMPLEMENT_STEP, run);
    const hostsRunningConverge = !!isPercentHost && !hostsRunningImplement && isConvergeInFlight(run);
    // With no run going, an open step shows as left open, not working.
    const isWorking = runIsLive.value && (isStepInFlight(stepName, run) || hostsRunningImplement || hostsRunningConverge);
    const isLocked = runningStepIndex != null
        && index > runningStepIndex
        && !isViewing
        && !stepDocExists;
    // A spec's first step opens before its file exists; a report that was never written has nothing to open.
    const isClickable = (exists || (index === 0 && !navState.value?.report)) && !isLocked;
    // R003: checkmark only when completed AND the step's document exists.
    const vsCompleted = (vs?.highlights?.includes(stepName) ?? false) && stepDocExists;
    const vsSubstep = vs?.activeSubstep?.step === stepName ? vs.activeSubstep.name : null;

    // Precedence: locked > in-flight > waiting > done > current; default = untouched.
    let canonicalState: 'current' | 'done' | 'in-flight' | 'locked' | 'waiting' | null = null;
    if (isLocked) {
        canonicalState = 'locked';
    } else if (isWorking) {
        canonicalState = 'in-flight';
    } else if (isWaiting) {
        canonicalState = 'waiting';
    } else if (stepDocExists || vsCompleted) {
        canonicalState = 'done';
    } else if (isSelected) {
        canonicalState = 'current';
    }

    const result = canonicalState === 'done' ? navState.value?.report?.results?.[phase] : undefined;
    const classes = [
        'step-tab',
        canonicalState,
        canonicalState !== 'current' && isSelected && 'current',
        isStale && 'stale',
        result && `result-${result}`,
    ].filter(Boolean).join(' ');

    // The implement-step percentage is a live label (right-aligned, color-ramping)
    // rendered AFTER the step label — not stuffed into the round `.step-status`
    // badge. It advances as `tasks.md` boxes are checked (taskCompletionPercent is
    // file-watched and capture-independent). When it's showing, the badge itself is
    // empty so we don't double-render the number.
    const showPercentLabel = canonicalState === 'in-flight' && hostsRunningImplement;

    // Status content: ✓ done, empty otherwise. The percentage is its own label.
    const statusIcon = canonicalState === 'waiting' ? '?' : canonicalState === 'done' && !showPercentLabel ? '✓' : '';

    // The in-flight indicator renders a spinning `sync` codicon: looping arrows
    // that read as "actively working" at a glance. It now fires for EVERY
    // in-flight step including implement — during implement it sits next to the
    // percent label so the tab has motion instead of a static "Tasks 0%"
    // (#277 Child 4). It vanishes the instant `canonicalState` is no longer
    // `in-flight` (completion recorded or status settled), so a done step never
    // keeps the glyph.
    const showSyncGlyph = canonicalState === 'in-flight';

    const baseTooltip = STEP_TOOLTIPS[phase] ?? doc.label;
    const tooltip = isLocked
        ? `${baseTooltip} (disabled while ${activeStep} is running)`
        : isWaiting ? `${baseTooltip} (waiting for your answer)` : baseTooltip;

    // A hosted implement run already carries its progress in the percent label; a hosted converge times itself.
    const runEntry = hostsRunningConverge ? stepHistory?.[CONVERGE_STEP] : stepHistory?.[phase] ?? stepHistory?.[stepName];
    const runningStartedAt = canonicalState === 'in-flight'
        && runEntry?.startedAt
        && !runEntry.completedAt
        && !hostsRunningImplement
        ? runEntry.startedAt
        : null;
    const substep = hostsRunningConverge ? CONVERGE_STEP : vsSubstep;

    return (
        <button
            class={classes}
            data-phase={phase}
            title={tooltip}
            aria-current={isSelected ? 'page' : undefined}
            aria-disabled={!isClickable}
            disabled={!isClickable}
            onClick={() => isClickable && phase !== 'done' && onClick(phase)}
        >
            {!showPercentLabel && (
                <span class="step-status">
                    {showSyncGlyph
                        ? <span class="codicon codicon-sync step-status__sync" aria-hidden="true" />
                        : result
                            ? <span class={`codicon codicon-${RESULT_ICON[result]}`} aria-hidden="true" />
                            : statusIcon}
                </span>
            )}
            <span class="step-label">{doc.label}</span>
            {result && <span class="sr-only">{RESULT_WORD[result]}</span>}
            {showPercentLabel && (
                <span
                    class="step-tab__percent"
                    style={{ '--impl-progress': taskCompletionPercent / 100 } as Record<string, string | number>}
                    aria-label={`${taskCompletionPercent}% of tasks complete`}
                >
                    {showSyncGlyph && (
                        <span class="codicon codicon-sync step-status__sync" aria-hidden="true" />
                    )}
                    {taskCompletionPercent}%
                </span>
            )}
            {substep && <span class="step-tab__substep">{substep}</span>}
            {runningStartedAt && <ElapsedTimer startedAt={runningStartedAt} />}
            {phase === 'tasks' && !!convergeAdded && convergeAdded > 0 && (
                <span
                    class="step-tab__converge"
                    aria-label={`${convergeAdded} tasks added by converge`}
                >
                    +{convergeAdded}
                </span>
            )}
            {isStale && navState.value?.report
                ? <span class="stale-badge stale-badge--old" title={staleReason}>old</span>
                : (isStale || changedSinceReview) && (
                    <span class="stale-badge" title={[isStale && staleReason, changedSinceReview && 'Changed since review'].filter(Boolean).join(' ')}>!</span>
                )}
        </button>
    );
}
