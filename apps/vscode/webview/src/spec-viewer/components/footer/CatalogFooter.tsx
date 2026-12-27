import { useState } from 'preact/hooks';
import { Button, type ButtonVariant } from '../../../shared/components/Button';
import { RefineButton } from './RefineButton';
import { SayMore } from './SayMore';
import { Toast } from '../../../shared/components/Toast';
import { CHECKS_RUNNING } from 'speckit-viewer/core/statuses';
import type {
    EnhancementButton,
    SerializedFooterAction,
    ViewerState,
    VSCodeApi,
    ViewerToExtensionMessage,
} from '../../types';

declare const vscode: VSCodeApi;

const SCOPE_SUFFIX: Record<'spec' | 'step', string> = {
    spec: 'Affects whole spec',
    step: 'Affects this step',
};

function withScopeSuffix(a: SerializedFooterAction): string {
    return `${a.tooltip} (${SCOPE_SUFFIX[a.scope]})`;
}

function actionVariant(id: string): ButtonVariant {
    // `start` is forward motion like `approve` (FORWARD_MOTION_IDS, the context
    // line) — it must carry the same emphasis, not read as a secondary action.
    if (id === 'approve' || id === 'start' || id === 'complete' || id === 'reactivate' || id === 'implement-gaps' || id === 'open-slice') return 'primary';
    return 'secondary';
}

export interface CatalogFooterProps {
    /** Canonical viewerState carrying the footer-action catalogue. */
    vs: ViewerState;
    /** Whether the spec is in a still-active phase (drives enhancement-button visibility). */
    isActive: boolean;
    /**
     * The current step is in flight (specifying / planning / tasking /
     * implementing). While true, the forward-motion lifecycle button (Approve /
     * the next step's `start`) is suppressed — the step hasn't settled, so
     * advancing it makes no sense. The spinning step tab carries the in-flight
     * signal instead (#277 Child 4).
     */
    stepInFlight?: boolean;
    /** Why Regenerate can't be pressed now. */
    regenerateWaits?: string;
    /** Enhancement buttons resolved from custom commands + workflow config. */
    enhancementButtons: EnhancementButton[];
}

/**
 * Catalog-driven footer state.
 *
 * Rendered when `viewerState.footer` is populated (the canonical
 * spec-driven shape, post-Phase-3). Splits actions into a left region
 * (Regenerate + enhancement commands) and a right region (lifecycle +
 * forward motion: Approve / Reactivate / Archive / Mark complete).
 */
export function CatalogFooter({ vs, isActive, stepInFlight = false, regenerateWaits, enhancementButtons }: CatalogFooterProps) {
    const send = (msg: ViewerToExtensionMessage) => () => vscode.postMessage(msg);
    const sendFooter = (id: string) => () => vscode.postMessage({ type: 'footerAction', id });
    const [menuOpen, setMenuOpen] = useState(false);
    const [sayingId, setSayingId] = useState<string | null>(null);

    const visible = vs.footer;
    const LEFT_IDS = new Set(['regenerate', 'converge', 'open-tasks']);
    const RIGHT_IDS = new Set(['approve', 'reactivate', 'archive', 'complete', 'start', 'implement-gaps', 'open-slice']);
    // While the current step is in flight, drop the forward-motion buttons
    // (Approve / next-step `start`) — the step hasn't settled. Closure
    // actions (archive / complete / reactivate) are unaffected.
    const FORWARD_MOTION_IDS = new Set(['approve', 'start', 'implement-gaps']);
    const leftActions = visible.filter((a) => LEFT_IDS.has(a.id));
    const rightActions = visible.filter(
        (a) => RIGHT_IDS.has(a.id) && !((stepInFlight || vs.planQuestion) && FORWARD_MOTION_IDS.has(a.id)),
    );

    // Once the spec is at the closure gate (Mark complete / Reactivate are
    // offered), the optional refinement commands no longer make sense — gate
    // on the footer's actual closure actions rather than the status string.
    const split = visible.some((a) => a.id === 'open-slice');
    const specClosureReady = split || visible.some((a) => a.id === 'complete' || a.id === 'reactivate');

    // Changing the spec needs words first, so it lives in the menu and opens the form.
    const amend = stepInFlight || vs.planQuestion ? undefined : visible.find((a) => a.id === 'amend');
    const waits = (id: string) => id === 'regenerate' && regenerateWaits !== undefined;
    const titleOf = (a: SerializedFooterAction) => (waits(a.id) ? regenerateWaits! : withScopeSuffix(a));
    const saying = [...leftActions, ...rightActions, ...(amend ? [amend] : [])].find((a) => a.id === sayingId && !waits(a.id));
    const openForm = (id: string) => {
        setMenuOpen(false);
        setSayingId(id);
    };

    // The build is not over while its checks run, so closing the spec is possible but not the main button.
    const variantOf = (id: string) => (vs.checksRunning && id === 'complete' ? 'secondary' : actionVariant(id));
    const renderAction = (a: SerializedFooterAction) => {
        const button = (
            <Button
                key={a.id}
                label={a.label}
                variant={variantOf(a.id)}
                title={titleOf(a)}
                disabled={waits(a.id)}
                onClick={sendFooter(a.id)}
            />
        );
        if (a.words !== 'optional') return button;
        return (
            <span key={a.id} class="action-split">
                {button}
                <button
                    type="button"
                    class={`${actionVariant(a.id)} action-split__more`}
                    aria-label={`Say more to ${a.label}`}
                    title={a.parts ? 'Add guidance, or build one part' : 'Add guidance'}
                    disabled={waits(a.id)}
                    aria-haspopup="dialog"
                    aria-expanded={sayingId === a.id}
                    onClick={() => (sayingId === a.id ? setSayingId(null) : openForm(a.id))}
                >
                    <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
                        <path d="M1 1l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.4" />
                    </svg>
                </button>
            </span>
        );
    };

    // Why something is missing or done; the main button already names the next step.
    const settled = vs.status === 'completed' || vs.status === 'archived';
    const openAdded = vs.converge?.openAdded ?? 0;
    let context = '';
    if (vs.planQuestion) context = 'The plan waits for your answer';
    else if (vs.checksRunning) context = CHECKS_RUNNING.line;
    else if (regenerateWaits) context = 'Step running, actions unlock when it settles';
    else if (split) context = 'Split into slices';
    else if (openAdded > 0) context = `Converge added ${openAdded} task${openAdded === 1 ? '' : 's'}`;
    else if (settled) context = vs.status === 'archived' ? 'Archived, read-only' : 'Run complete';

    // Workflow-provided commands collapse into an "Other actions" menu.
    const enhancements = isActive && !specClosureReady ? enhancementButtons : [];
    // Below 500px the footer has no room for these, so the menu carries them too; CSS shows one place at a time.
    const narrowActions = [...leftActions, ...rightActions].filter((a) => variantOf(a.id) === 'secondary');

    return (
        <footer class="actions">
            <Toast id="action-toast" />
            {saying && <SayMore key={saying.id} action={saying} onClose={() => setSayingId(null)} />}
            {context && <span class="footer-context"><span>{context}</span></span>}
            <div class="actions-left">
                {leftActions.map(renderAction)}
                {(enhancements.length > 0 || amend || narrowActions.length > 0) && (
                    <div class={`action-wrap${enhancements.length > 0 || amend ? '' : ' action-wrap--narrow'}`}>
                        <button
                            type="button"
                            class="secondary"
                            aria-expanded={menuOpen}
                            aria-haspopup="menu"
                            onClick={() => { setSayingId(null); setMenuOpen(!menuOpen); }}
                        >
                            Other actions
                        </button>
                        {menuOpen && (
                            <div class="action-menu" role="menu">
                                {narrowActions.map((a) => (
                                    <button
                                        key={a.id}
                                        class="action-menu__narrow"
                                        role="menuitem"
                                        title={titleOf(a)}
                                        disabled={waits(a.id)}
                                        onClick={() => {
                                            if (a.words) return openForm(a.id);
                                            sendFooter(a.id)();
                                            setMenuOpen(false);
                                        }}
                                    >
                                        {a.label}
                                        <small>{waits(a.id) ? titleOf(a) : a.tooltip}</small>
                                    </button>
                                ))}
                                {amend && (
                                    <button role="menuitem" title={withScopeSuffix(amend)} onClick={() => openForm(amend.id)}>
                                        {amend.label}
                                        <small>{amend.tooltip}</small>
                                    </button>
                                )}
                                {enhancements.map((btn) => (
                                    <button
                                        key={btn.command}
                                        role="menuitem"
                                        title={btn.tooltip || btn.label}
                                        onClick={() => {
                                            send({ type: 'clarify', command: btn.command })();
                                            setMenuOpen(false);
                                        }}
                                    >
                                        {btn.label}
                                        {btn.tooltip && <small>{btn.tooltip}</small>}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
            <div class="actions-right">
                <RefineButton />
                {rightActions.map(renderAction)}
            </div>
        </footer>
    );
}
