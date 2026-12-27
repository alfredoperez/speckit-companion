import type { ViewerState } from './types';
import { checkCounts } from './checkResults';
import { coverageState, isTraced } from './coverageState';

/**
 * Hero-strip stats derived from ViewerState. Pure functions; every count is
 * absent (undefined) rather than zeroed when its source data doesn't exist,
 * so the hero never fabricates a "0/0".
 */

export interface HeroStats {
    covered?: number;
    /** Traced only by an assumption, so no test protects them. */
    assumed?: number;
    coverageTotal?: number;
    /** The checks by outcome, in the header's words. */
    checks?: { value: string; warning: boolean };
    /** Concerns nobody has solved yet. */
    concerns?: number;
    /** Milliseconds of extension-stamped (trusted) step time; undefined when none. */
    trustedActiveMs?: number;
}

/** One outcome for the header, the worst first: a claim never adds to the checks that were run. */
function checksFact(checks: NonNullable<ViewerState['verified']>): NonNullable<HeroStats['checks']> {
    const { failed, passed, ran, reported } = checkCounts(checks);
    const run = failed + passed + ran;
    const noun = (n: number) => `${n} check${n === 1 ? '' : 's'}`;
    if (failed > 0) return { value: run === failed ? `${noun(failed)} failed` : `${failed} of ${noun(run)} failed`, warning: true };
    const stale = checks.filter(v => (v.changedSince ?? 0) > 0).length;
    if (passed > 0) return { value: `${noun(passed)} passed${stale > 0 ? `, ${stale} out of date` : ''}`, warning: stale > 0 };
    if (ran > 0) return { value: `${noun(ran)} ran`, warning: false };
    return { value: `${noun(reported)} reported`, warning: false };
}

export function heroStats(state: ViewerState): HeroStats {
    const stats: HeroStats = {};

    if (state.coverage && state.coverage.length > 0) {
        stats.coverageTotal = state.coverage.length;
        stats.covered = state.coverage.filter(isTraced).length;
        stats.assumed = state.coverage.filter(row => coverageState(row) === 'assumed').length;
    }

    if (state.verified && state.verified.length > 0) {
        stats.checks = checksFact(state.verified);
    }

    const open = (state.concerns ?? []).filter(c => !c.resolved).length;
    if (open > 0) stats.concerns = open;

    let trusted = 0;
    for (const entry of Object.values(state.stepHistory ?? {})) {
        if (!entry.durationTrusted || !entry.completedAt) continue;
        const span = new Date(entry.completedAt).getTime() - new Date(entry.startedAt).getTime();
        if (Number.isFinite(span) && span > 0) trusted += span;
    }
    if (trusted > 0) stats.trustedActiveMs = trusted;

    return stats;
}

/** Compact human duration: 42m, 1h 12m, 38s. */
export function formatActiveTime(ms: number): string {
    if (ms < 60000) return `${Math.round(ms / 1000)}s`;
    const minutes = Math.round(ms / 60000);
    if (minutes < 60) return `${minutes}m`;
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
