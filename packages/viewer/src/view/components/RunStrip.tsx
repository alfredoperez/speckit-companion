import { onAction } from '../host';
import { landOn } from '../land';
import { navState, overviewAvailable, showingOverview, viewerMode, viewerState } from '../signals';
import { heroStats, formatActiveTime } from '../../core/activityHeroModel';

/**
 * Run facts for the header band. Deliberately says nothing the badge or the rail
 * already says (no status, no phase, no link to the Overview).
 */

/** Least → most important; the CSS hides by this key as width runs out. */
type FactKey = 'timing' | 'checks' | 'traced' | 'concerns' | 'converge' | 'tasks';

function goToConcerns(): void {
    viewerMode.value = 'overview';
    onAction({ type: 'overviewChosen' });
    requestAnimationFrame(() => {
        const section = document.querySelector<HTMLElement>('.dossier-section[aria-label="Concerns"]');
        if (section) landOn(section, 'start');
    });
}

export function RunStrip() {
    const vs = viewerState.value;
    const ns = navState.value;
    if (!vs) return null;

    const stats = heroStats(vs);
    const facts: Array<{ key: FactKey; value: string; warning?: boolean }> = [];
    // One format, always a percentage: counts are not sent on every path.
    const counts = ns?.taskCounts;
    const taskPercent = counts && counts.total > 0
        ? Math.floor((counts.checked / counts.total) * 100)
        : ns?.taskCompletionPercent;
    if (typeof taskPercent === 'number' && taskPercent > 0) {
        facts.push({ key: 'tasks', value: `${taskPercent}% tasks` });
    }
    const converge = vs.converge;
    if (converge && converge.openAdded > 0) {
        facts.push({ key: 'converge', value: `${converge.openAdded} added by converge`, warning: true });
    } else if (converge?.outcome === 'clean') {
        facts.push({ key: 'converge', value: 'converge found nothing missing' });
    }
    if (stats.coverageTotal !== undefined) {
        facts.push({
            key: 'traced',
            value: `${stats.covered}/${stats.coverageTotal} requirements covered`,
            warning: stats.covered !== stats.coverageTotal || (stats.assumed ?? 0) > 0,
        });
    }
    if (stats.concerns !== undefined) {
        facts.push({
            key: 'concerns',
            value: `${stats.concerns} concern${stats.concerns === 1 ? '' : 's'}`,
            warning: true,
        });
    }
    if (stats.checks !== undefined) facts.push({ key: 'checks', ...stats.checks });
    // The Overview says the time itself, beside the steps it adds up.
    if (vs.timing?.complete && vs.timing.elapsedMs !== undefined && !showingOverview.value) {
        facts.push({ key: 'timing', value: `${formatActiveTime(vs.timing.elapsedMs)} active` });
    }

    if (facts.length === 0 && !vs.prUrl) return null;

    return (
        <div class="run-strip" aria-label="Run context">
            {facts.map(f => (
                <span
                    key={f.key}
                    data-fact={f.key}
                    class={f.warning ? 'run-strip__fact run-strip__fact--warning' : 'run-strip__fact'}
                >
                    {f.key === 'concerns' && overviewAvailable.value
                        ? <button type="button" class="run-strip__link" onClick={goToConcerns}>{f.value}</button>
                        : f.value}
                </span>
            ))}
            {vs.prUrl && (
                <a class="run-strip__pr" href={vs.prUrl} title={vs.prUrl}>
                    PR{vs.prNumber ? ` #${vs.prNumber}` : ''}
                </a>
            )}
        </div>
    );
}
