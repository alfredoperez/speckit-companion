import * as fs from 'fs';
import * as path from 'path';
import type { SpecContext } from '../../core/types/specContext';
import { planQuestionOf, waitsAtPlan, type PlanQuestion } from 'speckit-viewer/core/planQuestion';

/** The question a spec's plan still asks, or undefined; a missing plan asks nothing. */
export function readPlanQuestion(specDir: string): PlanQuestion | undefined {
    try {
        return planQuestionOf(fs.readFileSync(path.join(specDir, 'plan.md'), 'utf8'));
    } catch {
        return undefined;
    }
}

/** Tasks and implement wait while the plan's `Decide:` line still asks something. */
export function waitsOnPlan(specDir: string, step: string): boolean {
    return (step === 'tasks' || step === 'implement') && readPlanQuestion(specDir) !== undefined;
}

/** The open question of a spec that stands at its plan. */
export function openPlanQuestion(specDir: string, ctx: Pick<SpecContext, 'currentStep' | 'status'> | undefined): PlanQuestion | undefined {
    return waitsAtPlan(ctx) ? readPlanQuestion(specDir) : undefined;
}
