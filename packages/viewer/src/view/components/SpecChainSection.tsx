import type { ViewerState } from '../../contract';
import { layoutSpecChain, type ChainFold, type ChainRow } from '../../core/specChain';
import { formatStatusLabel } from '../../core/statuses';
import { onAction } from '../host';
import { Badge } from './Badge';
import { SectionHead } from './OverviewDossier';

function Row({ row, open, status }: { row: ChainRow; open: boolean; status: unknown }) {
    const { folder, name, isSpec } = row.spec;
    const marks = [
        row.above && `is-above-${row.above}`,
        row.below && `is-below-${row.below}`,
        row.replaced && 'is-replaced',
        open && 'is-open',
        !row.number && 'is-unnumbered',
    ].filter(Boolean).join(' ');
    return (
        <li class={`spec-chain__row ${marks}`} aria-current={open ? 'true' : undefined}>
            <span class="spec-chain__dot" aria-hidden="true" />
            {row.number && <span class="spec-chain__number">{row.number}</span>}
            <span class="spec-chain__name">
                {isSpec && !open
                    ? <button type="button" class="dossier-intent__source-link" data-folder={folder} onClick={() => onAction({ type: 'openSpecFolder', folder })}>{name}</button>
                    : name}
            </span>
            <span class="spec-chain__meta">
                {row.links && <span class="spec-chain__links">{row.links}</span>}
                {typeof status === 'string' && status && <span class="spec-chain__status"><Badge text={formatStatusLabel(status)} status={status} /></span>}
                {row.replaced && <span class="sr-only">Replaced by a later spec</span>}
            </span>
        </li>
    );
}

function Fold({ fold }: { fold: ChainFold }) {
    return (
        <li class={`spec-chain__fold is-${fold.line}`}>
            <details>
                <summary>{fold.text}</summary>
                <ol class="spec-chain">
                    {fold.rows.map(row => <Row key={row.spec.folder} row={row} open={false} status={row.spec.status} />)}
                </ol>
            </details>
        </li>
    );
}

/** The specs that led to the open one and the specs that came after it, oldest first. */
export function SpecChainSection({ state }: { state: ViewerState }) {
    const chain = state.specChain;
    if (!chain) return null;

    return (
        <section class="dossier-section" aria-label="Spec chain">
            <SectionHead title="Spec chain" count={`${chain.specs.length} specs`} />
            <ol class="spec-chain" key={chain.open}>
                {layoutSpecChain(chain).map(item => item.kind === 'fold'
                    ? <Fold key={`fold ${item.rows[0]?.spec.folder}`} fold={item} />
                    : <Row key={item.spec.folder} row={item} open={item.spec.folder === chain.open} status={item.spec.folder === chain.open ? state.status : item.spec.status} />)}
            </ol>
        </section>
    );
}
