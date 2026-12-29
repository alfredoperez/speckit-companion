// What a node does, writes, needs and where it comes from: one list for the popover and the side panel.
import { ComponentChildren } from 'preact';
import { PipelineNode } from '../../../src/protocol/pipeline';

/** What each kind of node does, in words a reader has. */
const KIND_MEANS: Record<string, string> = {
    investigate: 'Reads context, writes no file',
    author: 'Writes a document',
    gate: 'A check: it can stop the run or skip ahead',
    control: 'Sets up, chooses what runs next, or finishes',
};

export function NodeFacts({ node, does, order, class: list }: {
    node: PipelineNode;
    /** Said instead of what its kind does. */
    does?: string;
    /** The ways to move it, for one that can move. */
    order?: ComponentChildren;
    class: string;
}) {
    const files = (label: string, names: string[]) => names.length > 0 && (
        <><dt>{label}</dt><dd class="pb-facts-mono">{names.join(', ')}</dd></>
    );
    return (
        <dl class={list}>
            <dt>Does</dt><dd>{does ?? KIND_MEANS[node.kind] ?? 'Part of the step'}</dd>
            {files('Writes', node.writes)}
            {files('Writes sometimes', node.mayWrite)}
            {files('Needs', node.reads)}
            {(node.pinned || order) && <><dt>Order</dt><dd>{node.pinned ? `Can't move: ${node.pinned}` : order}</dd></>}
            <dt>Source</dt>
            <dd title={node.source}>
                {node.replaced ? <span class="pb-yours">Changed by you</span> : 'Default'}
            </dd>
        </dl>
    );
}
