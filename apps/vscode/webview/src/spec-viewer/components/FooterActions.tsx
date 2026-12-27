import { navState, viewerState } from '../signals';
import { regenerateWaits, stepRuns } from '../runningStep';
import { CatalogFooter } from './footer/CatalogFooter';
import { RunFooter } from './footer/RunFooter';
import { ReportFooter } from './footer/ReportFooter';

export interface FooterActionsProps {
    initialSpecStatus: string;
}

/**
 * The footer is a pure function of one `viewerState` snapshot (INV-1). The
 * in-flight ("Generating…") footer pill was removed (#277 Child 4): the single
 * source of in-flight motion is the spinning step tab. The only render shape is
 * `CatalogFooter`; while the current step is in flight, its forward-motion
 * button is suppressed so the user can't advance a step that hasn't settled.
 */
export function FooterActions(_props: FooterActionsProps) {
    const vs = viewerState.value;
    const ns = navState.value;

    if (ns?.reportActions?.length) return <ReportFooter />;
    if (!vs) return null;

    if (ns?.workflowRun) return <RunFooter run={ns.workflowRun} />;
    // Refine is added into the footer, so a spec from another worktree gets neither.
    if (ns?.otherWorktree) return null;

    const status = vs.status;
    // The spec is still active (so refinement/enhancement buttons may show) until
    // it reaches the closure gate. CatalogFooter additionally suppresses them once
    // the footer offers a closure action.
    const isActive = status !== 'implemented' && status !== 'completed' && status !== 'archived';
    const enhancementButtons = ns?.enhancementButtons ?? [];

    return (
        <CatalogFooter
            vs={vs}
            isActive={isActive}
            stepInFlight={stepRuns()}
            regenerateWaits={regenerateWaits()}
            enhancementButtons={enhancementButtons}
        />
    );
}
