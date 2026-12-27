import { effect } from '@preact/signals';
import { markdownHtml, navState, runIsLive, viewerMode, viewerState } from '../signals';
import { onAction } from '../host';
import { isInFlightStatus } from '../../contract/specContext';
import { TITLE_PREFIX } from '../../core/specTitle';
import { CHECKS_RUNNING, formatStatusLabel } from '../../core/statuses';

/** The document's own H1 as a plain title ("Feature Specification: X" becomes "X"), or null. */
export function documentTitle(html: string): string | null {
    const match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (!match) return null;
    const probe = document.createElement('div');
    probe.innerHTML = match[1]!.replace(/<(?:script|style)\b[\s\S]*?<\/(?:script|style)>/gi, '');
    const text = (probe.textContent ?? '').replace(/\s+/g, ' ').trim().replace(TITLE_PREFIX, '').trim();
    return text || null;
}

let stopWaiting: (() => void) | undefined;

/** Opens the plan at the row that takes the answer; from another document the page has to load first. */
function goToPlanQuestion(): void {
    const show = () => document.querySelector('#markdown-content [data-waiting]')?.scrollIntoView({ block: 'center' });
    stopWaiting?.();
    viewerMode.value = 'document';
    if (navState.value?.currentDoc === 'plan') {
        requestAnimationFrame(show);
        return;
    }
    stopWaiting = effect(() => {
        if (navState.value?.currentDoc !== 'plan' || !markdownHtml.value.includes('data-waiting')) return;
        requestAnimationFrame(show);
        queueMicrotask(() => stopWaiting?.());
    });
    onAction({ type: 'stepperClick', phase: 'plan' });
}

export function SpecHeader() {
    const ns = navState.value;
    const vs = viewerState.value;
    if (!ns) return null;

    const planWaits = !!vs?.planQuestion;
    const badgeText = planWaits ? 'Waiting for you' : vs?.checksRunning ? CHECKS_RUNNING.label : vs ? formatStatusLabel(vs.status) : ns.badgeText;
    const statusClass = ns.report?.badgeTone ? `report-${ns.report.badgeTone}` : planWaits ? 'waiting' : vs?.checksRunning ? 'implementing' : vs?.status ?? ns.specStatus ?? null;

    const working = runIsLive.value && isInFlightStatus(vs?.status) && Object.values(vs?.stepHistory ?? {}).some(entry => entry.completedAt === null);

    const assistantName = ns.assistantName;
    const hasTerminal = !!ns.hasTerminal;
    const openQuestions = vs?.openQuestions ?? 0;

    // The folder slug is an id, not a title. The spec's own title leads on every tab, so the
    // header does not change with the open document; a spec without one names itself by the document.
    const heading = !ns.titleFromHeading ? ns.specTitle ?? documentTitle(markdownHtml.value) : null;
    const title = heading ?? ns.specContextName;
    const idChip = heading && ns.specContextName && heading.toLowerCase() !== ns.specContextName.toLowerCase() ? ns.specContextName : null;

    const hasContext = !!(badgeText || ns.specContextName);
    if (!badgeText && !ns.createdDate && !ns.specContextName) return null;
    const showBadges = !!(badgeText || ns.branch || ns.createdDate || assistantName || hasTerminal || openQuestions > 0);

    return (
        <div class="spec-header" data-has-context={String(hasContext)}>
            <div class="spec-header-row">
                <div class="spec-header-main">
                    {title && (
                        <h1 class="spec-header-title">
                            {title}
                        </h1>
                    )}
                    {showBadges && (
                        <div class="spec-header-badges">
                            {badgeText && (
                                <span
                                    class={`spec-badge${statusClass ? ` spec-badge--${statusClass}` : ''}${working ? ' is-working' : ''}`}
                                    title={ns.createdDate ? `${badgeText} · ${ns.createdDate}` : undefined}
                                >
                                    {badgeText}
                                </span>
                            )}
                            {idChip && idChip !== ns.branch && (
                                <span class="spec-header-id" title="Spec folder">{idChip}</span>
                            )}
                            {ns.branch && (
                                <span class="spec-header-branch" title={`Branch: ${ns.branch}`}>
                                    <span class="codicon codicon-git-branch" aria-hidden="true"></span>
                                    <span class="spec-header-branch__name">{ns.branch}</span>
                                </span>
                            )}
                            {ns.createdDate && (
                                <span class="spec-header-date" aria-label={`Created ${ns.createdDate}`}>
                                    {ns.createdDate}
                                </span>
                            )}
                            {assistantName && (
                                <span
                                    class="spec-header-branch spec-header-assistant"
                                    title={`Last sent to ${assistantName}`}
                                >
                                    <span class="codicon codicon-hubot" aria-hidden="true"></span>
                                    <span class="spec-header-branch__name">{assistantName}</span>
                                </span>
                            )}
                            {planWaits && (
                                <button
                                    type="button"
                                    class="spec-header-update-btn spec-header-questions-btn"
                                    title={vs?.planQuestion?.question}
                                    onClick={goToPlanQuestion}
                                >
                                    <span class="codicon codicon-question" aria-hidden="true"></span>
                                    Answer the plan's question
                                </button>
                            )}
                            {openQuestions > 0 && (
                                <button
                                    type="button"
                                    class="spec-header-update-btn spec-header-questions-btn"
                                    title="Resolve the open questions with Clarify"
                                    onClick={() => onAction({ type: 'clarify', command: 'speckit.clarify' })}
                                >
                                    <span class="codicon codicon-comment-discussion" aria-hidden="true"></span>
                                    {openQuestions === 1 ? '1 open question' : `${openQuestions} open questions`}
                                </button>
                            )}
                            {hasTerminal && (
                                <button
                                    type="button"
                                    class="spec-header-update-btn spec-header-update-btn--quiet spec-header-terminal-btn"
                                    title="Show the terminal this spec is running in"
                                    onClick={() => onAction({ type: 'showTerminal' })}
                                >
                                    <span class="codicon codicon-terminal" aria-hidden="true"></span>
                                    Show terminal
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
