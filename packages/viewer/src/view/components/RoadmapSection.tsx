import type { SpecChainNode, ViewerState } from '../../contract';
import { nextSlice, slicesDone, specNumber } from '../../core/specChain';
import { formatStatusLabel } from '../../core/statuses';
import { onAction } from '../host';
import { Badge } from './Badge';
import { SectionHead } from './OverviewDossier';

function SpecLink({ spec }: { spec: SpecChainNode }) {
    return (
        <button type="button" class="dossier-intent__source-link" data-folder={spec.folder}
            onClick={() => onAction({ type: 'openSpecFolder', folder: spec.folder })}>{spec.name}</button>
    );
}

/** The slices a big change was split into, in the order they are built, on the parent and on each slice. */
export function RoadmapSection({ state }: { state: ViewerState }) {
    const roadmap = state.roadmap;
    if (!roadmap) return null;
    const { open, parent, slices } = roadmap;
    const onParent = open === parent.folder;
    const next = onParent ? nextSlice(slices) : undefined;

    return (
        <section class="dossier-section" aria-label="Roadmap">
            <SectionHead title="Roadmap"
                count={`${slicesDone(slices.map(s => (s.folder === open ? state.status : s.status)))} of ${slices.length} done`} />
            {!onParent && <p class="spec-chain__part-of">Part of <SpecLink spec={parent} /></p>}
            {next && <p class="spec-chain__part-of">Each slice runs its own steps. Open <SpecLink spec={next} /></p>}
            <ol class="spec-chain">
                {slices.map(slice => {
                    const isOpen = slice.folder === open;
                    const number = specNumber(slice);
                    const status = isOpen ? state.status : slice.status;
                    return (
                        <li key={slice.folder} class={`spec-chain__row${isOpen ? ' is-open' : ''}${number ? '' : ' is-unnumbered'}`} aria-current={isOpen ? 'true' : undefined}>
                            <span class="spec-chain__dot" aria-hidden="true" />
                            {number && <span class="spec-chain__number">{number}</span>}
                            <span class="spec-chain__name">{isOpen ? slice.name : <SpecLink spec={slice} />}</span>
                            <span class="spec-chain__meta">
                                {status && <span class="spec-chain__status"><Badge text={formatStatusLabel(status)} status={status} /></span>}
                            </span>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
