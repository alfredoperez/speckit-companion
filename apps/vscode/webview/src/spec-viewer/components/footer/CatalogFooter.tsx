import { useState } from 'preact/hooks';
import { Button, type ButtonVariant } from '../../../shared/components/Button';
import { Toast } from '../../../shared/components/Toast';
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
    if (id === 'refine') return 'enhancement';
    // `start` is forward motion like `approve` (FORWARD_MOTION_IDS, the context
    // line) — it must carry the same emphasis, not read as a secondary action.
    if (id === 'approve' || id === 'start' || id === 'complete' || id === 'reactivate' || id === 'implement-gaps') return 'primary';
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
    /** Enhancement buttons resolved from custom commands + workflow config. */
    enhancementButtons: EnhancementButton[];
}

/**
 * Catalog-driven footer state.
 *
 * Rendered when `viewerState.footer` is populated (the canonical
 * spec-driven shape, post-Phase-3). Splits actions into a left region
 * (Regenerate + enhancement commands) and a right region (lifecycle +
 * forward motion: Refine / Approve / Reactivate / Archive / Mark complete).
 */
export function CatalogFooter({ vs, isActive, stepInFlight = false, enhancementButtons }: CatalogFooterProps) {
    const send = (msg: ViewerToExtensionMessage) => () => vscode.postMessage(msg);
    const sendFooter = (id: string) => () => vscode.postMessage({ type: 'footerAction', id });
    const [menuOpen, setMenuOpen] = useState(false);

    const visible = vs.footer;
    const LEFT_IDS = new Set(['regenerate', 'converge', 'open-tasks']);
    const RIGHT_IDS = new Set(['refine', 'approve', 'reactivate', 'archive', 'complete', 'start', 'implement-gaps']);
    // While the current step is in flight, drop the forward-motion buttons
    // (Approve / next-step `start`) — the step hasn't settled. Closure/refine
    // actions (archive / complete / reactivate / refine) are unaffected.
    const FORWARD_MOTION_IDS = new Set(['approve', 'start', 'implement-gaps']);
    const leftActions = visible.filter((a) => LEFT_IDS.has(a.id));
    const rightActions = visible.filter(
        (a) => RIGHT_IDS.has(a.id) && !((stepInFlight || vs.planQuestion) && FORWARD_MOTION_IDS.has(a.id)),
    );

    // Once the spec is at the closure gate (Mark complete / Reactivate are
    // offered), the optional refinement commands no longer make sense — gate
    // on the footer's actual closure actions rather than the status string.
    const specClosureReady = visible.some((a) => a.id === 'complete' || a.id === 'reactivate');

    const renderAction = (a: SerializedFooterAction) => (
        <Button
            key={a.id}
            label={a.label}
            variant={actionVariant(a.id)}
            title={withScopeSuffix(a)}
            onClick={sendFooter(a.id)}
        />
    );

    // Context line: one sentence naming the forward motion, derived from the
    // same catalog the buttons render from. Reactivate is NOT forward motion —
    // a completed run is done, and reopening it is a deliberate reversal.
    const forward = rightActions.find(
        (a) => a.id === 'approve' || a.id === 'start' || a.id === 'complete',
    );
    const settled = vs.status === 'completed' || vs.status === 'archived';
    const openAdded = vs.converge?.openAdded ?? 0;
    let context = '';
    if (vs.planQuestion) context = 'The plan waits for your answer';
    else if (stepInFlight) context = 'Step running, actions unlock when it settles';
    else if (openAdded > 0) context = `Converge added ${openAdded} task${openAdded === 1 ? '' : 's'}`;
    else if (settled) context = vs.status === 'archived' ? 'Archived, read-only' : 'Run complete';
    else if (forward) context = `Next: ${forward.label}`;

    // Workflow-provided commands collapse into an "Other actions" menu.
    const enhancements = isActive && !specClosureReady ? enhancementButtons : [];
    // Below 500px the footer has no room for these, so the menu carries them too; CSS shows one place at a time.
    const narrowActions = [...leftActions, ...rightActions].filter((a) => actionVariant(a.id) === 'secondary');

    return (
        <footer class="actions">
            <Toast id="action-toast" />
            {context && <span class="footer-context">{context}</span>}
            <div class="actions-left">
                {leftActions.map(renderAction)}
                {(enhancements.length > 0 || narrowActions.length > 0) && (
                    <div class={`action-wrap${enhancements.length > 0 ? '' : ' action-wrap--narrow'}`}>
                        <button
                            type="button"
                            class="secondary"
                            aria-expanded={menuOpen}
                            aria-haspopup="menu"
                            onClick={() => setMenuOpen(!menuOpen)}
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
                                        title={withScopeSuffix(a)}
                                        onClick={() => {
                                            sendFooter(a.id)();
                                            setMenuOpen(false);
                                        }}
                                    >
                                        {a.label}
                                        <small>{a.tooltip}</small>
                                    </button>
                                ))}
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
                {rightActions.map(renderAction)}
            </div>
        </footer>
    );
}
