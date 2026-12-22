import * as fs from 'fs';
import * as path from 'path';
import { planAsks } from '../../ai-providers/promptPreamble';

/** Tasks and implement wait while the plan's `Decide:` line still asks something. */
export function waitsOnPlan(specDir: string, step: string): boolean {
    if (step !== 'tasks' && step !== 'implement') return false;
    try {
        return planAsks(fs.readFileSync(path.join(specDir, 'plan.md'), 'utf8'));
    } catch {
        return false;
    }
}
