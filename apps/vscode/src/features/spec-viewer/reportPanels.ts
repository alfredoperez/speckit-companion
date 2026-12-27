import * as path from 'path';
import { BUG_SET } from 'speckit-viewer/node/bugs/bugReports';
import { IDEA_SET, ideasDir } from '../ideas/ideaReports';
import type { ReportSet } from 'speckit-viewer/node/reports/reportSet';
import { readReportPanel as readPanel, type ReportPanelItem, type ReportSetId } from 'speckit-viewer/node/reports/reportPanel';
import type { LinkedSpec } from 'speckit-viewer/core/reports/reportPageModel';
import { resolveSpecDirectories } from '../../core/specDirectoryResolver';
import { readSpecContextSyncSafe } from '../specs/specContextReader';
import { featureSpecPath } from '../specs/featureSpecPath';
import { getProjectRootForPath } from '../../core/projectRoot';
import { processExtensionInfo, type ProcessExtensionId } from '../../speckit/processExtensions';

export type { ReportPanelItem, ReportSetId } from 'speckit-viewer/node/reports/reportPanel';

export const REPORT_SETS: Record<ReportSetId, ReportSet<string>> = { bugs: BUG_SET, ideas: IDEA_SET };

/** A turned-off extension's commands don't run, so its pages offer none. */
function extensionOff(id: ProcessExtensionId, directory: string): boolean {
    const root = getProjectRootForPath(directory);
    return !!root && processExtensionInfo(root, id).disabled;
}

export function readReportPanel(set: ReportSetId, directory: string): ReportPanelItem | undefined {
    return readPanel(set, directory, {
        off: extensionOff(set === 'bugs' ? 'bug' : 'assess', directory),
        ideasDir: ideasDir(getProjectRootForPath(directory)),
    });
}

const normFolder = (p: string): string => p.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');

/** Specs whose run record names `folder` (workspace-relative) as their source. */
export async function specsFromIdea(folder: string, root: string): Promise<LinkedSpec[]> {
    const want = normFolder(folder);
    const found: LinkedSpec[] = [];
    let specs: Awaited<ReturnType<typeof resolveSpecDirectories>>;
    try {
        specs = await resolveSpecDirectories(root);
    } catch {
        return found;
    }
    for (const spec of specs) {
        try {
            const dir = path.join(root, spec.path);
            const context = readSpecContextSyncSafe(dir);
            if (typeof context?.source !== 'string' || normFolder(context.source) !== want) continue;
            found.push({ name: context.specName || spec.name, path: featureSpecPath(dir) });
        } catch {
            continue;
        }
    }
    return found;
}
