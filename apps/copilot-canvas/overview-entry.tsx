import { render } from 'preact-render-to-string';
import type { ViewerState } from '../../packages/viewer/src/contract';
import type { BugStory, IdeaDecision, LinkedSpec } from '../../packages/viewer/src/core/reports/reportPageModel';
import { BugStoryPage } from '../../packages/viewer/src/view/reports/BugStoryPage';
import { IdeaDecisionPage } from '../../packages/viewer/src/view/reports/IdeaDecisionPage';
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

export { convergePill, waitingRound } from '../../packages/viewer/src/view/components/OverviewDossier';

/** The story of a bug or the decision of an idea as HTML, by the viewer's own page. */
export function renderReportPage(kind: 'bug' | 'idea', page: BugStory | IdeaDecision, specs: LinkedSpec[]): string {
    return render(kind === 'bug' ? <BugStoryPage story={page as BugStory} /> : <IdeaDecisionPage decision={page as IdeaDecision} specs={specs} />);
}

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
