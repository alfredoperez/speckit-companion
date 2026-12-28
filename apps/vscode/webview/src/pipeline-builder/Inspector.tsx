/**
 * One node, read here rather than in the editor.
 *
 * Clicking a node used to open its `.md`, which starts with frontmatter and a
 * stack of empty comment fences — the authoring format, not the answer to "what
 * does this tell the assistant". The extension strips both and sends what is
 * left; this renders it, and keeps "Open the file" for when the editor is what
 * you actually wanted.
 */

import { Menu, MenuOption } from './Menu';
import { SidePanel } from './SidePanel';
import { MovePlaces, MoveTarget } from './moves';
import { useState } from 'preact/hooks';
import { PipelineNode } from '../../../src/protocol/pipeline';
import { useDraft } from './useDraft';
import { LeaveBar } from './Leave';
import { Leaving } from './DecisionForm';

interface Props {
    node: PipelineNode;
    step: string;
    /** The instruction text, or null while it is still being read. */
    body: string | null;
    /** The same text as stored, fences intact — what an edit starts from. */
    editable: string;
    /** Shared blocks the build stitches in here. */
    parts: string[];
    onClose: () => void;
    /** An unsaved edit is open, or no longer is. */
    onDraft?: (open: boolean) => void;
    /** Someone is leaving over an unsaved edit: keep it, or let it go. */
    leaving?: Leaving | null;
    onOpenFile: () => void;
    onSave: (body: string) => void;
    onRestore: () => void;
    onAttach: () => void;
    /** Swap this node for one of its alternatives. */
    onUseVariant: (variantId: string) => void;
    /** Stop running this node, keeping the file. */
    onRemove: () => void;
    /** Move it a place earlier or later in the step. */
    onMove: (direction: 'up' | 'down') => void;
    /** Where it can go, and why not where it cannot. */
    moves?: MovePlaces;
    /** The phases this node is not in, each with the edge it would land on. */
    moveTargets?: MoveTarget[];
    /** Put it in another phase. */
    onMoveToPhase?: (phase: string) => void;
    /** What the last move's write said, success or refusal, for a screen reader. */
    announce?: string;
    /** Render with Move to phase… already open, for a story or a capture. */
    moveMenuOpen?: boolean;
    /** Hand the whole step to one document. Offered on a step's frame only. */
    onReplaceStep?: () => void;
}

/** What each kind of node does, in words a reader has. */
const KIND_MEANS: Record<string, string> = {
    investigate: 'Reads context, writes no file',
    author: 'Writes a document',
    gate: 'A check: it can stop the run or skip ahead',
    control: 'Sets up, chooses what runs next, or finishes',
};

/** Up or down, still there at an end so the reason can be read. */
function MoveButton({ direction, moves, onMove }: {
    direction: 'up' | 'down'; moves?: MovePlaces; onMove: (direction: 'up' | 'down') => void;
}) {
    const place = moves?.places.find(p => p.id === direction);
    const blocked = !moves ? '' : place ? place.refused
        : `Already ${direction === 'up' ? 'first' : 'last'} in its phase`;
    return (
        <button type="button" class="pb-order-move" title={blocked || undefined}
            aria-disabled={blocked ? 'true' : undefined}
            onClick={() => { if (!blocked) { onMove(direction); } }}>
            {direction === 'up' ? 'Move up' : 'Move down'}
            {blocked && <span class="sr-only">{`, ${blocked}`}</span>}
        </button>
    );
}

/** The step's own preamble reads in this panel, but it is not a node in a phase. */
const FRAME = '_frame';

/**
 * Enough markdown for an instruction block.
 *
 * A node body is headings, lists, fenced code and inline code. Pulling the
 * viewer's full pipeline in for that would drag its owned palette along with it,
 * so this handles the shapes that actually appear and leaves the rest as text.
 */
function render(body: string): preact.VNode[] {
    const out: preact.VNode[] = [];
    const lines = body.split('\n');
    let list: string[] = [];
    let code: string[] | null = null;
    let language = '';

    const flushList = () => {
        if (list.length === 0) { return; }
        out.push(
            <ul class="pb-doc-list" key={`l${out.length}`}>
                {list.map((item, i) => <li key={i}>{inline(item)}</li>)}
            </ul>,
        );
        list = [];
    };

    for (const line of lines) {
        const fence = line.match(/^\s*```(\w*)/);
        if (fence) {
            if (code) {
                out.push(
                    <pre class="pb-doc-code" key={`c${out.length}`}>
                        <code>{code.join('\n')}</code>
                    </pre>,
                );
                code = null;
            } else {
                flushList();
                code = [];
                language = fence[1];
            }
            continue;
        }
        if (code) { code.push(line); continue; }

        const heading = line.match(/^(#{1,4})\s+(.*)$/);
        if (heading) {
            flushList();
            out.push(
                <h4 class="pb-doc-heading" key={`h${out.length}`}>{inline(heading[2])}</h4>,
            );
            continue;
        }

        const item = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.*)$/);
        if (item) { list.push(item[1]); continue; }

        flushList();
        if (line.trim()) {
            out.push(<p class="pb-doc-p" key={`p${out.length}`}>{inline(line)}</p>);
        }
    }
    flushList();
    if (code) {
        out.push(
            <pre class="pb-doc-code" key={`c${out.length}`}>
                <code>{code.join('\n')}</code>
            </pre>,
        );
    }
    void language;
    return out;
}

/** Inline code and bold, which is all the node bodies use. */
function inline(text: string): (string | preact.VNode)[] {
    const parts: (string | preact.VNode)[] = [];
    const pattern = /`([^`]+)`|\*\*([^*]+)\*\*/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
        if (match.index > last) { parts.push(text.slice(last, match.index)); }
        parts.push(match[1]
            ? <code class="pb-doc-inline" key={match.index}>{match[1]}</code>
            : <strong key={match.index}>{match[2]}</strong>);
        last = match.index + match[0].length;
    }
    if (last < text.length) { parts.push(text.slice(last)); }
    return parts;
}

export function Inspector(props: Props) {
    const { node, step, body, parts, editable } = props;
    // Editing is how a node becomes yours. There is no separate "make it mine":
    // the copy is written when you save, so the thing you wanted to do and the
    // thing you had to do first are the same action.
    const [draft, setDraft] = useState<string | null>(null);
    const editing = draft !== null;
    useDraft(editing && draft !== editable, props.onDraft);

    const frame = node.id === FRAME;
    const canRestore = Boolean(node.replaced && node.shipped);

    // Moving is what the Order row says, so it is where the two buttons are.
    const more: MenuOption[] = [];
    if (!frame) {
        more.push({
            id: 'remove',
            label: 'Remove from the run',
            note: `Keeps the file. You can add it again with Add to ${step}.`,
        });
    }
    if (frame && props.onReplaceStep) {
        more.push({
            id: 'replace-step',
            label: 'Replace the whole step',
            note: `Hands ${step} to one document of yours. Every node, phase and hook `
                + 'in it stops running.',
        });
    }
    if (canRestore) {
        more.push({
            id: 'shipped',
            label: 'Use the default node',
            note: 'Sends your copy to the trash. Undo in the status line puts it back.',
        });
    }

    const targets = props.moveTargets ?? [];

    const pick = (id: string) => {
        if (id === 'remove') {
            props.onRemove();
        } else if (id === 'replace-step') {
            props.onReplaceStep?.();
        } else if (id === 'shipped') {
            props.onRestore();
        }
    };

    return (
        <SidePanel
            class="pb-inspector"
            label={`${node.name} instructions`}
            title={node.name}
            onClose={props.onClose}
            where={<>
                <span class="pb-inspector-id">{node.id}</span>
                {' · '}{step}{' · '}
                <button class="pb-inspector-open" onClick={props.onOpenFile}>
                    Open the file
                </button>
            </>}
        >
            <dl class="pb-facts">
                <dt>Does</dt>
                <dd>{frame ? 'Opens the step: every node runs under it' : KIND_MEANS[node.kind] ?? 'Part of the step'}</dd>

                {node.writes.length > 0 && (
                    <>
                        <dt>Writes</dt>
                        <dd class="pb-facts-mono">{node.writes.join(', ')}</dd>
                    </>
                )}
                {/* Files the size budget can fold away. The board draws them and
                    this pane did not, so a node read as writing less here than
                    it does on the card beside it. */}
                {node.mayWrite.length > 0 && (
                    <>
                        <dt>Writes sometimes</dt>
                        <dd class="pb-facts-mono">{node.mayWrite.join(', ')}</dd>
                    </>
                )}
                {node.reads.length > 0 && (
                    <>
                        <dt>Needs</dt>
                        <dd class="pb-facts-mono">{node.reads.join(', ')}</dd>
                    </>
                )}
                <dt>Order</dt>
                {/* Dragging is pointer-only, so this row is the keyboard's. */}
                <dd>{node.pinned ? `Can't move: ${node.pinned}` : (
                    <>
                        <MoveButton direction="up" moves={props.moves} onMove={props.onMove} />
                        <MoveButton direction="down" moves={props.moves} onMove={props.onMove} />
                        {props.onMoveToPhase && targets.length > 0 && (
                            <Menu
                                class="pb-order-move"
                                trigger="Move to phase…"
                                caret={false}
                                align="right"
                                floating
                                title="Put this node in another phase of the step"
                                options={targets.map(target => ({
                                    id: target.phase,
                                    label: target.phase,
                                    note: target.joins === 'end'
                                        ? 'Joins the end of it' : 'Joins the start of it',
                                }))}
                                onPick={phase => props.onMoveToPhase?.(phase)}
                                defaultOpen={props.moveMenuOpen}
                            />
                        )}
                    </>
                )}</dd>

                <dt>Source</dt>
                <dd>
                    {/* The path used to sit here in full and wrap over four
                        lines — an absolute path nobody reads, taking more room
                        than every other fact combined. "Open the file" is what
                        it was for, and that is a button. */}
                    <span title={node.source}>
                        {node.replaced
                            ? <><span class="pb-yours">yours</span>{' '}this project replaced it</>
                            : 'Default'}
                    </span>
                </dd>
            </dl>

            <div class="pb-doc">
                <h3 class="pb-doc-label">
                    {editing ? 'Edit what it tells the assistant' : 'What it tells the assistant'}
                </h3>
                {editing ? (
                    <>
                        <textarea class="pb-doc-edit" spellcheck={false} value={draft}
                            aria-label={`${node.name} instructions`}
                            onInput={event =>
                                setDraft((event.currentTarget as HTMLTextAreaElement).value)} />
                        <p class="pb-doc-parts">
                            {node.replaced
                                ? 'Saving overwrites your copy of this node.'
                                : 'Saving writes your own copy of this node. '
                                  + 'The default one is left alone, and you can go back to it.'}
                            {parts.length > 0 && (
                                <>
                                    {' '}Leave the <span class="pb-facts-mono">
                                        speckit-companion:part
                                    </span> lines where you want the shared blocks
                                    ({parts.join(', ')}) stitched in.
                                </>
                            )}
                        </p>
                    </>
                ) : (
                    <>
                        {body === null
                            ? <p class="pb-doc-p pb-doc-waiting">Reading…</p>
                            : body
                                ? render(body)
                                : (
                                    <p class="pb-doc-p pb-doc-waiting">
                                        This node has no instructions of its own — it exists to
                                        carry the shared blocks below.
                                    </p>
                                )}
                        {parts.length > 0 && (
                            <p class="pb-doc-parts">
                                Stitched in here at build time:{' '}
                                <span class="pb-facts-mono">{parts.join(', ')}</span>
                            </p>
                        )}
                    </>
                )}
            </div>

            <footer class="pb-inspector-actions">
                {props.leaving && editing && <LeaveBar {...props.leaving} />}
                {/* A move rearranges a board the screen reader is not on, so its outcome is said here. */}
                <p class="pb-live" role="status" aria-live="polite">{props.announce ?? ''}</p>
                {editing ? (
                    <>
                        <button class="pb-inspector-action pb-inspector-action--primary"
                            onClick={() => { props.onSave(draft!); setDraft(null); }}>
                            Save
                        </button>
                        <button class="pb-inspector-action pb-inspector-action--quiet"
                            onClick={() => setDraft(null)}>Cancel</button>
                    </>
                ) : (
                    <>
                        {/* Plain: purple marks a node that already changed. */}
                        <button class="pb-inspector-action"
                            disabled={body === null}
                            onClick={() => setDraft(editable)}>
                            {frame ? 'Edit' : 'Edit node'}
                        </button>
                        <button class="pb-inspector-action"
                            onClick={props.onAttach}>Add hook</button>
                        {node.variants.length > 0 && (
                            /* A pick, not a rewrite. What each alternative does
                               is the whole basis for choosing, so it gets a line
                               rather than a tooltip a `<select>` had nowhere to
                               put. */
                            <Menu
                                class="pb-inspector-action"
                                trigger="Replace"
                                title="Run a different node in this one's place"
                                options={node.variants.map(variant => ({
                                    id: variant.id,
                                    label: variant.name,
                                    note: variant.summary,
                                }))}
                                onPick={props.onUseVariant}
                            />
                        )}
                        <span class={`pb-more${canRestore ? ' pb-more--restore' : ''}`}>
                            <Menu
                                class="pb-inspector-action"
                                trigger="More"
                                align="right"
                                title="Everything else this node can do"
                                disabledTitle="Nothing else this node can do"
                                options={more}
                                onPick={pick}
                            />
                        </span>
                    </>
                )}
            </footer>
        </SidePanel>
    );
}
