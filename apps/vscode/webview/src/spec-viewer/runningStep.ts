import { inFlightStepFor, isStepInFlight } from 'speckit-viewer/core/stepInFlight';
import { navState, viewerState } from './signals';

/** Whether the current step runs. Asks the history too, so a lagging status can't lock a button. */
export function stepRuns(): boolean {
    const vs = viewerState.value;
    if (vs?.checksRunning) return true;
    const step = inFlightStepFor(vs?.status);
    return !!vs && step !== undefined && isStepInFlight(step, {
        status: vs.status,
        activeStep: vs.activeStep,
        currentStep: vs.activeStep,
        stepHistory: vs.stepHistory,
        stepBadges: vs.steps,
        planWaits: !!vs.planQuestion,
    });
}

/** Why Regenerate waits, or undefined when it may run: two runs of one step would write the same files. A step gone quiet may run again. */
export function regenerateWaits(): string | undefined {
    if (!stepRuns() || navState.value?.runRecovery?.show) return undefined;
    return 'This step is still running. If it stopped, choose Set status on the spec in the sidebar.';
}
