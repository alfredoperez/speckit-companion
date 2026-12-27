import * as path from 'path';
import * as vscode from 'vscode';
import {
    ideaPageFile as pageFileIn,
    ideaSet,
    readIdeaReports as readIdeasIn,
    resolveIdeasDir,
    type IdeaReport,
} from 'speckit-viewer/node/ideas/ideaReports';
import { reportDirectoryOf, type ReportSet } from 'speckit-viewer/node/reports/reportSet';
import type { IdeaStage } from 'speckit-viewer/core/ideas/ideaValues';
import { ConfigKeys } from '../../core/constants';
import { getProjectRoot, getProjectRootForPath } from '../../core/projectRoot';

export { IDEAS_DIR, readIdeaReport, resolveIdeasDir } from 'speckit-viewer/node/ideas/ideaReports';
export type { IdeaReport, IdeaReportFile, IdeaState } from 'speckit-viewer/node/ideas/ideaReports';
export type { IdeaStage, IdeaVerdict } from 'speckit-viewer/core/ideas/ideaValues';

/** The folder the Ideas pane reads, relative to the project root. */
export function ideasDir(root: string | undefined = getProjectRoot()): string {
    return resolveIdeasDir(root, vscode.workspace.getConfiguration().get<unknown>(ConfigKeys.assessmentsDirectory));
}

export const IDEA_SET: ReportSet<IdeaStage> = {
    ...ideaSet(),
    get dir() {
        return ideasDir();
    },
};

/** The idea reports of one project, whose folder can differ when the setting holds a full path. */
export const ideaSetOf = (root: string | undefined): ReportSet<IdeaStage> => ({
    ...IDEA_SET,
    get dir() {
        return ideasDir(root);
    },
});

/** Every idea under the configured assessments folder of `workspaceRoot`, ordered by slug. Empty when the folder is absent. */
export function readIdeaReports(workspaceRoot: string): IdeaReport[] {
    return readIdeasIn(workspaceRoot, ideasDir(workspaceRoot));
}

export function ideaDirectoryOf(filePath: string): string | undefined {
    return reportDirectoryOf(ideaSetOf(getProjectRootForPath(filePath)), filePath);
}

/** The report file that opens an idea's page, when `folder` is an idea folder of this project. */
export function ideaPageFile(root: string, folder: string): string | undefined {
    return pageFileIn(root, folder, ideasDir(getProjectRootForPath(path.resolve(root, folder))));
}
