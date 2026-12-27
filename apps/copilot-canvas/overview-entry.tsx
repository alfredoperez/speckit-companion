import { render } from 'preact-render-to-string';
import type { ViewerState } from '../../packages/viewer/src/contract';
import {
    IntentSection,
    ExpectationsSection,
    VerifiedSection,
    ConcernsSection,
    DecisionsSection,
    EarlierDecisionsSection,
    CoverageSection,
} from '../../packages/viewer/src/view/components/OverviewDossier';
import { RoadmapSection } from '../../packages/viewer/src/view/components/RoadmapSection';
import { SpecChainSection } from '../../packages/viewer/src/view/components/SpecChainSection';

/** The Overview's sections as HTML, in the order and classes the viewer's ActivityPanel uses. */
export function renderDossier(state: ViewerState): string {
    return render(
        <>
            <IntentSection state={state} />
            <RoadmapSection state={state} />
            <SpecChainSection state={state} />
            <ExpectationsSection state={state} />
            <VerifiedSection state={state} />
            <ConcernsSection state={state} />
            <DecisionsSection state={state} />
            <EarlierDecisionsSection state={state} />
            <CoverageSection state={state} />
        </>,
    );
}
