import * as fs from 'fs';
import * as path from 'path';

// The same rule as `open_plan_question` in the spec-kit extension's write-context.py.
const OPEN_DECIDE = /\bDecide\W.*?\[NEEDS CLARIFICATION/i;

/** Tasks and implement wait while the plan's `Decide:` line still asks something. */
export function waitsOnPlan(specDir: string, step: string): boolean {
    if (step !== 'tasks' && step !== 'implement') return false;
    try {
        return OPEN_DECIDE.test(fs.readFileSync(path.join(specDir, 'plan.md'), 'utf8'));
    } catch {
        return false;
    }
}
