import { readFile } from 'fs/promises';
import { join } from 'path';
import type { SpecContext } from '../contract/specContext';
import type { SpecFacts } from '../contract/viewerState';
import { deriveConvergeResult } from '../core/convergeResult';
import { planQuestionOf, waitsAtPlan } from '../core/planQuestion';
import { pickVerified } from '../core/stateDerivation';
import { FRESHNESS_TIMEOUT_MS, staleCounts } from './checkFreshness';
import { changedSinceReview } from './documentReviews';
import { makeDefaultGitRunner, type GitRunner } from './git';

/** The snapshots the record's checks ran on. */
function treesOf(record: SpecContext): string[] {
    return (pickVerified(record) ?? []).flatMap(v => (v.source === 'derived' && v.tree ? [v.tree] : []));
}

/** Reads what the record alone cannot say, from the spec's files and from git. `specFile` names the spec's own document. */
export async function factsOf(
    root: string,
    specDir: string,
    record: SpecContext,
    { specFile = 'spec.md', git = makeDefaultGitRunner(FRESHNESS_TIMEOUT_MS) }: { specFile?: string; git?: GitRunner } = {}
): Promise<SpecFacts> {
    const read = (name: string) => readFile(join(specDir, name), 'utf8').catch(() => '');
    const trees = treesOf(record);
    const [tasks, plan, counts] = await Promise.all([read('tasks.md'), read('plan.md'), trees.length ? staleCounts(root, specDir, trees, git) : new Map<string, number | undefined>()]);
    const reviewed = { spec: changedSinceReview(record, 'spec', join(specDir, specFile)), plan: changedSinceReview(record, 'plan', join(specDir, 'plan.md')) };
    return {
        converge: deriveConvergeResult(record, tasks),
        changedSinceCheck: Object.fromEntries([...counts].flatMap(([tree, n]) => (n === undefined ? [] : [[tree, n]]))),
        reviewChanges: Object.fromEntries(Object.entries(reviewed).flatMap(([doc, reviewedAt]) => (reviewedAt ? [[doc, { reviewedAt }]] : []))),
        planQuestion: waitsAtPlan(record) ? planQuestionOf(plan) : undefined,
    };
}
