/**
 * Where a feature's spec lives. New specs are `spec.md`, as stock spec-kit writes them;
 * older Companion projects wrote `<short-name>.spec.md`
 * (`specs/001-offline-queue/offline-queue.spec.md`). Every reader resolves through here so both names work.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { WorkflowStepConfig } from '../workflows/types';

export const STOCK_SPEC_FILE = 'spec.md';
const NAMED_SPEC_SUFFIX = '.spec.md';

/** True for either spelling of the feature spec's file name. */
export function isFeatureSpecFile(fileName: string): boolean {
    return fileName === STOCK_SPEC_FILE || fileName.endsWith(NAMED_SPEC_SUFFIX);
}

/** The feature spec's file name in `specDir`: the first `*.spec.md`, else `spec.md` (present or not). */
export function featureSpecName(specDir: string): string {
    try {
        const named = fs.readdirSync(specDir).filter(n => n.endsWith(NAMED_SPEC_SUFFIX)).sort();
        if (named.length > 0) {
            // The folder's own name wins over whatever sorts first, so a second
            // spec file beside it cannot become the feature's spec.
            const own = path.basename(specDir).replace(/^\d+-/, '') + NAMED_SPEC_SUFFIX;
            return named.includes(own) ? own : named[0];
        }
    } catch { /* unreadable dir reads as stock */ }
    return STOCK_SPEC_FILE;
}

export function featureSpecPath(specDir: string): string {
    return path.join(specDir, featureSpecName(specDir));
}

/** The file a step writes when it declares none: `spec.md` for the stock `specify` step, else `<name>.md`. */
export function declaredStepFile(step: WorkflowStepConfig): string {
    return step.file ?? (step.name === 'specify' ? STOCK_SPEC_FILE : `${step.name}.md`);
}

/** The tab a step's document opens under. The feature spec is `spec` whatever its step is called; any other document takes its step's name. */
export function stepDocType(step: WorkflowStepConfig): string {
    return step.name === 'specify' && isFeatureSpecFile(declaredStepFile(step)) ? 'spec' : step.name;
}

/** A step's output file, with the stock `spec.md` slot resolved to whichever spec name is on disk. */
export function resolveStepFile(specDir: string, step: WorkflowStepConfig): string {
    const file = declaredStepFile(step);
    return file === STOCK_SPEC_FILE ? featureSpecName(specDir) : file;
}
