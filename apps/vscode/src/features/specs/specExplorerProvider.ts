import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { resolveSpecAssistant } from './specAssistant';
import { openPlanQuestion } from './planQuestion';
import { resolveSpecBranch } from './specBranch';
import { getSpecTerminal } from './specTerminals';
import { BaseTreeDataProvider } from '../../core/providers';
import {
    resolveSpecPipeline,
    getStepFile,
    WorkflowStepConfig,
} from '../workflows';
import { resolveSpecDirectories, resolveWorktreeSpecs, hasDuplicateNames, deriveChangeRoot, type SpecDirectoryInfo } from '../../core/specDirectoryResolver';
import { listOtherWorktrees, WORKTREES_TIMEOUT_MS } from '../../core/worktrees';
import { makeDefaultGitRunner } from 'speckit-viewer/node/git';
import { SpecStatuses, WorkflowSteps, ConfigKeys } from '../../core/constants';
import { getOpenProjects, getProjectRoot } from '../../core/projectRoot';
import { readSpecContextSyncSafe } from './specContextReader';
import { invalidateLineage, lineageFor } from './specLineage';
import type { SpecContext } from '../../core/types/specContext';
import { featureSpecName, isFeatureSpecFile, resolveStepFile } from './featureSpecPath';
import { changedSinceReview } from 'speckit-viewer/node/documentReviews';
import { checksStillRunning, deriveDocumentState } from './stepHistoryDerivation';
import { deriveLastTransition } from './lastTransition';
import { documentStateLabel, DocumentStatus } from './specStatusLabel';
import { SpecsFilterState } from './specsFilterState';
import { fuzzyMatch, normalize } from './fuzzyMatch';
import { SpecsSortState } from './specsSortState';
import { comparators, DEFAULT_SORT_MODE } from './specsSortMode';
import { fileNameToDisplayName } from '../../core/utils/fileNaming';
import { slicesDone } from 'speckit-viewer/core/specChain';
import { CHECKS_RUNNING, formatStatusLabel } from 'speckit-viewer/core/statuses';
import { resolveSpecDisplayName } from 'speckit-viewer/core/specDisplayName';
import { CONTEXT_KEYS, setContextKey } from '../../core/utils/contextKeys';
import { isCompanionInstalled } from '../settings/companionPresetReconciler';
import { reportInstallPromptShown } from '../../core/telemetry';

export interface SpecInfo {
    name: string;
    path: string;
    worktree?: string;
}

export type SpecLifecycleContextValue =
    | 'spec-active'
    | 'spec-tasks-done'
    | 'spec-implemented'
    | 'spec-completed'
    | 'spec-archived';

const SPEC_LIFECYCLE_CONTEXT_VALUES: ReadonlySet<string> = new Set<SpecLifecycleContextValue>([
    'spec-active',
    'spec-tasks-done',
    'spec-implemented',
    'spec-completed',
    'spec-archived',
]);

export type SpecGroupContextValue =
    | 'spec-group-active'
    | 'spec-group-completed'
    | 'spec-group-archived';

const SPEC_GROUP_CONTEXT_VALUES: ReadonlySet<string> = new Set<SpecGroupContextValue>([
    'spec-group-active',
    'spec-group-completed',
    'spec-group-archived',
]);

export function isSpecGroupItem(contextValue: string | undefined): boolean {
    return contextValue !== undefined && SPEC_GROUP_CONTEXT_VALUES.has(contextValue);
}

export function lifecycleContextValue(
    specContext: SpecContext | null | undefined
): SpecLifecycleContextValue {
    const status = specContext?.status;
    switch (status) {
        // The canonical status; the reader maps legacy `tasks-done` here.
        case 'ready-to-implement':
            return 'spec-tasks-done';
        case SpecStatuses.IMPLEMENTED:
            // Terminal: pipeline finished implement. Must NOT match the Resume
            // menu `when` (active/tasks-done only) and must group out of Active.
            return 'spec-implemented';
        case SpecStatuses.COMPLETED:
            return 'spec-completed';
        case SpecStatuses.ARCHIVED:
            return 'spec-archived';
        default:
            return 'spec-active';
    }
}

export const SPEC_TERMINAL_SUFFIX = '+terminal';
/** Marks a spec from another worktree; no row menu matches it, so its run actions hide. */
export const SPEC_WORKTREE_SUFFIX = '+worktree';

/** The lifecycle value of a spec row, without its terminal or worktree suffix. */
function specLifecycleOf(contextValue: string | undefined): string | undefined {
    return contextValue?.replace(SPEC_WORKTREE_SUFFIX, '').replace(SPEC_TERMINAL_SUFFIX, '');
}

export function isSpecLifecycleItem(contextValue: string | undefined): boolean {
    const lifecycle = specLifecycleOf(contextValue);
    return lifecycle !== undefined && SPEC_LIFECYCLE_CONTEXT_VALUES.has(lifecycle);
}

/** A project's specs as the list shows them: filtered, sorted and split by status. */
interface SpecGroups {
    active: SpecInfo[];
    completed: SpecInfo[];
    archived: SpecInfo[];
    /** The slices each parent was split into, by the parent's path. They show under it and not in a group. */
    slices: Map<string, SpecInfo[]>;
}

function countSpecs(groups: SpecGroups): number {
    const nested = [...groups.slices.values()].reduce((sum, slices) => sum + slices.length, 0);
    return groups.active.length + groups.completed.length + groups.archived.length + nested;
}

export class SpecExplorerProvider extends BaseTreeDataProvider<SpecItem> {
    public activeSpecName: string | null = null;
    private activeSpecRoot?: string;
    /** The list each project last built, so expanding a group does not ask git again. */
    private readonly lastSpecs = new Map<string, SpecInfo[]>();
    public expandAllSpecs: boolean = false;

    constructor(
        context: vscode.ExtensionContext,
        outputChannel: vscode.OutputChannel,
        private readonly filterState?: SpecsFilterState,
        private readonly sortState?: SpecsSortState
    ) {
        super(context, { name: 'SpecExplorerProvider', outputChannel });
    }

    setActiveSpec(specName: string, projectRoot = getProjectRoot()): void {
        this.activeSpecName = specName;
        this.activeSpecRoot = projectRoot;
        this._onDidChangeTreeData.fire();
    }

    refresh(): void {
        invalidateLineage();
        this._onDidChangeTreeData.fire();
    }

    /**
     * Get list of specs from a project's configured spec directories
     */
    private async getSpecs(projectRoot: string): Promise<SpecInfo[]> {
        try {
            const [own, others] = await Promise.all([
                resolveSpecDirectories(projectRoot),
                listOtherWorktrees(projectRoot, makeDefaultGitRunner(WORKTREES_TIMEOUT_MS))
                    .then(worktrees => resolveWorktreeSpecs(projectRoot, worktrees))
                    .catch(() => []),
            ]);
            const specs = [...own, ...others];
            this.lastSpecs.set(projectRoot, specs);
            return specs;
        } catch {
            this.log('Error resolving spec directories');
            return [];
        }
    }

    /** Keeps a row's id apart from another project's; empty with one project, so its ids stay as they were. */
    private idPrefix(projectRoot: string): string {
        return getOpenProjects().length > 1 ? `${projectRoot}:` : '';
    }

    /**
     * Build the pinned "Get Companion" CTA row, or undefined when installed.
     */
    private buildInstallCtaItem(basePath: string): SpecItem | undefined {
        if (isCompanionInstalled(basePath)) {
            return undefined;
        }
        reportInstallPromptShown('pinnedRow');
        const prefix = this.idPrefix(basePath);
        const item = new SpecItem(
            'Get Companion — lifecycle capture, fast-path',
            vscode.TreeItemCollapsibleState.None,
            'companion-install-cta',
            this.context,
            undefined,
            undefined,
            {
                command: 'speckit.companion.installNudge',
                title: 'Install SpecKit Companion',
                arguments: prefix ? ['pinnedRow', basePath] : ['pinnedRow'],
            }
        );
        item.id = `spec:${prefix}companion-install-cta`;
        return item;
    }

    private groupSpecs(basePath: string, specs: SpecInfo[], query: string): SpecGroups {
        const groups: SpecGroups = { active: [], completed: [], archived: [], slices: new Map() };
        const rows: Array<{ spec: SpecInfo; status?: string; matches: boolean }> = [];
        const parents = new Map<string, string>();
        const specNameByPath = new Map<string, string | undefined>();
        const statusByPath = new Map<string, string | undefined>();

        for (const spec of specs) {
            const context = readSpecContextSyncSafe(path.join(basePath, spec.path)) ?? undefined;
            const source = typeof context?.source === 'string' ? context.source : undefined;
            specNameByPath.set(spec.path, context?.specName);
            statusByPath.set(spec.path, context?.currentStep);
            // A slice's folder sits beside its parent's, also in another worktree.
            if (typeof context?.parent === 'string' && context.parent.trim()) {
                parents.set(spec.path, path.posix.join(path.posix.dirname(spec.path), context.parent.trim()));
            }
            const matches = query.length === 0 || fuzzyMatch(query, spec.name, context?.specName) || fuzzyMatch(query, source);
            rows.push({ spec, status: context?.status, matches });
        }

        const families = new Map(rows.map(row => [row, [row]]));
        for (const row of rows) {
            // A slice is never split again, so two specs that name each other both stay in the list.
            const parent = rows.find(other => other.spec.path === parents.get(row.spec.path) && !parents.has(other.spec.path));
            if (!parent) continue;
            families.delete(row);
            families.get(parent)!.push(row);
        }
        const ended = (status?: string) => status === SpecStatuses.COMPLETED || status === SpecStatuses.ARCHIVED;
        for (const [{ spec, status }, family] of families) {
            // A filter that finds one of them keeps the whole family.
            if (!family.some(row => row.matches)) continue;
            const slices = family.slice(1);
            // Slices read in the order they are built, whatever the list is sorted by.
            if (slices.length > 0) {
                groups.slices.set(spec.path, slices.map(slice => slice.spec)
                    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));
            }
            // Work in progress is never folded away. A parent is never built, so its own status counts only once it ends.
            const shownAs = slices.length === 0 || ended(status) ? status : SpecStatuses.COMPLETED;
            if (!slices.every(slice => ended(slice.status)) || !ended(shownAs)) groups.active.push(spec);
            else if (shownAs === SpecStatuses.ARCHIVED) groups.archived.push(spec);
            else groups.completed.push(spec);
        }

        // Dispatch on the active sort mode. Default ('number') preserves
        // the historical numeric-prefix-desc ordering so nothing changes
        // for users who never open the picker. Every comparator falls
        // back to numeric-prefix then name on ties so output is
        // deterministic across reloads.
        const mode = this.sortState?.getMode() ?? DEFAULT_SORT_MODE;
        const cmp = comparators[mode]({ basePath, specNameByPath, statusByPath });
        groups.active.sort(cmp);
        groups.completed.sort(cmp);
        groups.archived.sort(cmp);
        return groups;
    }

    /** What a project shows: Get Companion while the extension is missing, then its non-empty groups. */
    private groupRows(basePath: string, groups: SpecGroups): SpecItem[] {
        const cta = this.buildInstallCtaItem(basePath);
        const rows: SpecItem[] = cta ? [cta] : [];
        const add = (name: 'Active' | 'Completed' | 'Archived', specs: SpecInfo[], state: vscode.TreeItemCollapsibleState) => {
            if (specs.length === 0) return;
            const key = name.toLowerCase();
            const count = specs.reduce((sum, spec) => sum + 1 + (groups.slices.get(spec.path)?.length ?? 0), 0);
            const row = new SpecItem(`${name} (${count})`, state, `spec-group-${key}`, this.context);
            // Group items get stable ids so VS Code preserves the user's
            // manual expand/collapse state across refreshes — the toggle
            // button only affects spec items, never groups.
            row.id = `spec-group:${this.idPrefix(basePath)}${key}`;
            row.projectRoot = basePath;
            row.groupSpecs = specs;
            row.projectSlices = groups.slices;
            rows.push(row);
        };
        add('Active', groups.active, vscode.TreeItemCollapsibleState.Expanded);
        add('Completed', groups.completed, vscode.TreeItemCollapsibleState.Collapsed);
        add('Archived', groups.archived, vscode.TreeItemCollapsibleState.Collapsed);
        return rows;
    }

    /** One row per open project. A filter that fits a project's name keeps all of its specs. */
    private async projectRows(projects: string[], query: string): Promise<SpecItem[]> {
        const lists = await Promise.all(projects.map(root => this.getSpecs(root)));
        const names = projects.map(root => path.basename(root));
        const worktreeSpecs = new Set<string>();
        const rows: SpecItem[] = [];

        projects.forEach((root, i) => {
            // Not the fuzzy match of the specs: a short query's letters are spread through many folder names.
            const nameMatches = normalize(names[i]).includes(normalize(query));
            // Two open checkouts of one repository both list its closed worktrees; the first one keeps them.
            const specs = lists[i].filter(spec => {
                const dir = path.join(root, spec.path);
                if (!spec.worktree) return true;
                if (worktreeSpecs.has(dir)) return false;
                worktreeSpecs.add(dir);
                return true;
            });
            const groups = this.groupSpecs(root, specs, nameMatches ? '' : query);
            const count = countSpecs(groups);
            if (count === 0 && !nameMatches) return;

            const open = query.length > 0 || root === getProjectRoot();
            const hasChildren = count > 0 || !isCompanionInstalled(root);
            const row = new SpecItem(
                count > 0 ? `${names[i]} (${count})` : names[i],
                !hasChildren
                    ? vscode.TreeItemCollapsibleState.None
                    : open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed,
                'spec-project',
                this.context
            );
            // A filtered row is a different item to VS Code, so it opens even when the person had closed the project.
            row.id = `spec-project:${root}${query.length > 0 ? `:${query}` : ''}`;
            row.projectRoot = root;
            row.projectGroups = groups;
            row.tooltip = root;
            const sameName = names.filter(name => name === names[i]).length > 1;
            row.description = [sameName ? path.basename(path.dirname(root)) : '', count > 0 ? '' : 'no specs yet']
                .filter(Boolean)
                .join(' · ') || undefined;
            rows.push(row);
        });

        void setContextKey(CONTEXT_KEYS.specsNoFilterMatch, rows.length === 0);
        return rows;
    }

    async getChildren(element?: SpecItem): Promise<SpecItem[]> {
        const basePath = element?.projectRoot ?? getProjectRoot();
        if (!basePath) {
            return [];
        }

        if (!element) {
            // Root level - show loading state or group nodes
            if (this.isLoading) {
                return [new SpecItem(
                    'Loading specs...',
                    vscode.TreeItemCollapsibleState.None,
                    'spec-loading',
                    this.context
                )];
            }

            const query = this.filterState?.getQuery() ?? '';
            const projects = getOpenProjects();
            if (projects.length > 1) {
                return this.projectRows(projects, query);
            }

            const specs = await this.getSpecs(basePath);
            if (specs.length === 0) {
                // No `welcome` prompt is reported here any more: the viewsWelcome
                // install block this counted was removed, so reporting it would
                // record a prompt shown on every empty-Specs refresh that nothing
                // renders and that no click can ever follow — a surface that is
                // permanently 100% drop-off in the funnel.
                return [];
            }

            const groups = this.groupSpecs(basePath, specs, query);
            const noFilterMatch = countSpecs(groups) === 0;
            void setContextKey(CONTEXT_KEYS.specsNoFilterMatch, noFilterMatch);
            // The install row stays out of a no-match filter so the clear-filter welcome shows.
            return noFilterMatch ? [] : this.groupRows(basePath, groups);
        } else if (element.projectGroups) {
            return this.groupRows(basePath, element.projectGroups);
        } else if (isSpecGroupItem(element.contextValue)) {
            return this.specRows(basePath, element.groupSpecs ?? [], element.projectSlices);
        } else if (isSpecLifecycleItem(element.contextValue)) {
            // Show spec documents based on active workflow steps
            const specPath = element.specPath || `specs/${element.specName}`;
            const documents = await this.getSpecDocuments(basePath, element.specName!, specPath);
            return element.slices ? [...await this.specRows(basePath, element.slices), ...documents] : documents;
        } else if (element.contextValue?.startsWith('spec-document-') && element.relatedDocs && element.relatedDocs.length > 0) {
            // Show related documents as children
            return this.getRelatedDocItems(basePath, element);
        }

        return [];
    }

    /** A row per spec; a parent's row holds its slices above its documents. */
    private async specRows(basePath: string, specs: SpecInfo[], slicesOf?: Map<string, SpecInfo[]>): Promise<SpecItem[]> {
        const allSpecs = this.lastSpecs.get(basePath) ?? await this.getSpecs(basePath);
        const duplicateNames = hasDuplicateNames(allSpecs.filter(s => !s.worktree));
        const replacedBy = new Map<string, string[]>();
        try {
            for (const { supersedes, name } of (await lineageFor(basePath)).nodes.values()) {
                if (supersedes) replacedBy.set(supersedes, [...(replacedBy.get(supersedes) ?? []), name]);
            }
        } catch { /* rows show without replaced-by */ }

        return specs.map(spec => {
            const isActive = !spec.worktree && this.activeSpecName === spec.name && this.activeSpecRoot === basePath;
            const specFullPath = path.join(basePath, spec.path);
            const specContext = readSpecContextSyncSafe(specFullPath) ?? undefined;
            const displayName = resolveSpecDisplayName(specContext?.specName, spec.name);
            const slices = slicesOf?.get(spec.path);
            const item = new SpecItem(
                displayName,
                this.expandAllSpecs || slices
                    ? vscode.TreeItemCollapsibleState.Expanded
                    : vscode.TreeItemCollapsibleState.Collapsed,
                lifecycleContextValue(specContext)
                    + (getSpecTerminal(specFullPath) ? SPEC_TERMINAL_SUFFIX : '')
                    + (spec.worktree ? SPEC_WORKTREE_SUFFIX : ''),
                this.context,
                spec.name,
                undefined,
                {
                    command: 'speckit.openSpec',
                    title: `Open ${spec.name}`,
                    arguments: [specFullPath]
                },
                undefined,
                spec.path,
                undefined,
                undefined,
                undefined,
                isActive,
                specContext,
                !spec.worktree && openPlanQuestion(specFullPath, specContext) !== undefined
            );
            if (spec.worktree) {
                item.description = [spec.worktree, item.description].filter(Boolean).join(' · ');
            } else if (duplicateNames.has(spec.name)) {
                const parentDir = spec.path.substring(0, spec.path.lastIndexOf('/'));
                const assistant = resolveSpecAssistant(specContext);
                item.description = assistant ? `${parentDir} · ${assistant}` : parentDir;
            }
            if (slices) {
                item.slices = slices;
                const done = slicesDone(slices.map(slice => readSpecContextSyncSafe(path.join(basePath, slice.path))?.status));
                item.description = [`${done} of ${slices.length} slices done`, item.description].filter(Boolean).join(' · ');
            }
            const newer = spec.worktree ? undefined : replacedBy.get(spec.path);
            if (newer?.length) {
                item.description = [item.description, `replaced by ${newer.join(', ')}`].filter(Boolean).join(' · ');
            }
            // Encode the toggle flag into the item id so VS Code treats
            // the item as fresh on each toggle and honors the emitted
            // collapsibleState (otherwise VS Code preserves the user's
            // last-known expansion state and ignores re-emits).
            item.projectRoot = basePath;
            item.id = `spec:${this.idPrefix(basePath)}${spec.path}:${this.expandAllSpecs ? 'e' : 'c'}`;
            return item;
        });
    }

    /**
     * Check document status based on file existence and content
     */
    private getDocumentStatus(fullPath: string): DocumentStatus {
        try {
            if (!fs.existsSync(fullPath)) {
                return 'empty';
            }
            const content = fs.readFileSync(fullPath, 'utf-8').trim();
            if (content.length === 0) {
                return 'empty';
            }
            // Consider it complete if it has substantial content (more than just a title)
            const lines = content.split('\n').filter(l => l.trim().length > 0);
            if (lines.length > 3) {
                return 'complete';
            }
            return 'partial';
        } catch {
            return 'empty';
        }
    }

    /**
     * Scan for related documents in a spec folder (including subdirectories)
     * Returns files that are not spec.md, plan.md, or tasks.md
     */
    private getRelatedDocs(specFullPath: string): string[] {
        const mainDocs = ['plan.md', 'tasks.md'];
        const results: string[] = [];

        const scanDir = (dirPath: string, relativePath: string = '') => {
            try {
                const entries = fs.readdirSync(dirPath, { withFileTypes: true });
                for (const entry of entries) {
                    // Skip hidden directories
                    if (entry.name.startsWith('.')) {
                        continue;
                    }

                    const entryRelativePath = relativePath ? `${relativePath}/${entry.name}` : entry.name;

                    if (entry.isDirectory()) {
                        scanDir(path.join(dirPath, entry.name), entryRelativePath);
                    } else if (entry.isFile() && entry.name.endsWith('.md')) {
                        // Skip core docs at root level
                        if (!relativePath && (mainDocs.includes(entry.name) || entry.name === featureSpecName(specFullPath))) {
                            continue;
                        }
                        results.push(entryRelativePath);
                    }
                }
            } catch {
                // Directory read error
            }
        };

        scanDir(specFullPath);
        return results.sort();
    }

    /**
     * Convert nested file path to display name
     * e.g., "contracts/webview-messages.md" -> "Contracts: Webview Messages"
     */
    private nestedFileToDisplayName(relativePath: string): string {
        const parts = relativePath.replace(/\.md$/i, '').split('/');
        // For subDir patterns like "specs/home/spec" → just show "Home"
        // Extract the meaningful middle part (folder name) when 3+ segments
        if (parts.length >= 3) {
            const folderName = parts[parts.length - 2];
            return folderName.replace(/[-_]/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
        }
        // For 2 segments like "specs/navigation" → show "Navigation"
        if (parts.length === 2) {
            const name = parts[parts.length - 1];
            return name.replace(/[-_]/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
        }
        return parts
            .map(part => part.replace(/[-_]/g, ' ').replace(/\b\w/g, char => char.toUpperCase()))
            .join(': ');
    }

    /**
     * Create tree items for related documents.
     * Returned from getChildren(stepItem) so VS Code renders them as tree
     * children of the step — indentation is handled natively by the tree view.
     */
    private getRelatedDocItems(basePath: string, parentElement: SpecItem): SpecItem[] {
        if (!parentElement.relatedDocs) {
            return [];
        }

        const specPath = parentElement.specPath || `specs/${parentElement.specName}`;

        return parentElement.relatedDocs.map(relativePath => {
            const fullPath = path.join(basePath, specPath, relativePath);
            const status = this.getDocumentStatus(fullPath);
            const isNested = relativePath.includes('/');
            const displayName = isNested
                ? this.nestedFileToDisplayName(relativePath)
                : fileNameToDisplayName(relativePath);

            const item = new SpecItem(
                displayName,
                vscode.TreeItemCollapsibleState.None,
                'spec-related-doc',
                this.context,
                parentElement.specName,
                'related',
                {
                    command: 'speckit.viewSpecDocument',
                    title: `Open ${relativePath}`,
                    arguments: [fullPath]
                },
                `${specPath}/${relativePath}`,
                specPath,
                status
            );
            item.projectRoot = basePath;
            item.fileUri = vscode.Uri.file(fullPath);
            return item;
        });
    }

    /**
     * The spec's pipeline, from the one shared resolution the viewer also uses,
     * so the tree and the rail can never disagree about which steps exist.
     */
    private async resolveWorkflowSteps(featureDir: string): Promise<WorkflowStepConfig[]> {
        return resolveSpecPipeline(featureDir);
    }

    /**
     * Get display label for a step, with overrides for readability
     */
    private getStepLabel(step: WorkflowStepConfig): string {
        if (step.label) return step.label;
        const labelMap: Record<string, string> = {
            [WorkflowSteps.SPECIFY]: 'Specification',
        };
        return labelMap[step.name] || step.name.charAt(0).toUpperCase() + step.name.slice(1);
    }

    /**
     * Get sub-files for a step: explicit subFiles list, or scan subDir
     */
    private getStepSubFiles(specFullPath: string, step: WorkflowStepConfig): string[] {
        const results: string[] = [];

        // Collect explicit subFiles that exist
        if (step.subFiles && step.subFiles.length > 0) {
            for (const f of step.subFiles) {
                try {
                    if (fs.existsSync(path.join(specFullPath, f))) {
                        results.push(f);
                    }
                } catch { /* skip */ }
            }
        }

        // Collect subDir contents
        if (step.subDir) {
            const dirPath = path.join(specFullPath, step.subDir);
            const stepFile = getStepFile(step);
            try {
                const entries = fs.readdirSync(dirPath, { withFileTypes: true });
                for (const e of entries) {
                    if (e.isFile() && e.name.endsWith('.md')) {
                        results.push(`${step.subDir}/${e.name}`);
                    } else if (e.isDirectory()) {
                        const subFilePath = path.join(dirPath, e.name, stepFile);
                        if (fs.existsSync(subFilePath)) {
                            results.push(`${step.subDir}/${e.name}/${stepFile}`);
                        }
                    }
                }
            } catch { /* skip */ }
        }

        return results.sort();
    }

    /**
     * Get SpecKit documents based on the active workflow's steps, with related docs
     */
    private async getSpecDocuments(basePath: string, specName: string, specPath: string): Promise<SpecItem[]> {
        const specFullPath = path.join(basePath, specPath);
        const specContext = readSpecContextSyncSafe(specFullPath) ?? undefined;

        // Compute change root for two-level layouts
        const changeRoot = deriveChangeRoot(specFullPath, basePath);
        const changeRootRelative = changeRoot ? path.relative(basePath, changeRoot).replace(/\\/g, '/') : null;

        const allSteps = await this.resolveWorkflowSteps(specFullPath);
        const steps = allSteps.filter(s => !s.actionOnly);

        // Scan for related documents not covered by any step
        const allRelatedDocs = this.getRelatedDocs(specFullPath);
        // Also scan changeRoot for related docs
        if (changeRoot && changeRoot !== specFullPath) {
            const changeRootRelated = this.getRelatedDocs(changeRoot);
            for (const doc of changeRootRelated) {
                if (!allRelatedDocs.includes(doc)) {
                    allRelatedDocs.push(doc);
                }
            }
        }
        const stepFiles = new Set(steps.map(s => resolveStepFile(specFullPath, s)));

        // Collect all sub-file paths across all steps so they can be excluded from related docs
        const allSubFiles = new Set<string>();
        for (const step of steps) {
            for (const sf of this.getStepSubFiles(specFullPath, step)) {
                allSubFiles.add(sf);
            }
        }

        const createOpenCommand = (filePath: string, title: string) => ({
            command: 'speckit.viewSpecDocument',
            title,
            arguments: [filePath]
        });

        const items: SpecItem[] = [];

        for (const step of steps) {
            const file = resolveStepFile(specFullPath, step);
            const label = this.getStepLabel(step);

            // Try specFullPath first, then changeRoot for the file
            let resolvedFilePath = path.join(specFullPath, file);
            let status = this.getDocumentStatus(resolvedFilePath);

            if (status === 'empty' && changeRoot && changeRoot !== specFullPath) {
                const changeRootFilePath = path.join(changeRoot, file);
                const changeRootStatus = this.getDocumentStatus(changeRootFilePath);
                if (changeRootStatus !== 'empty') {
                    resolvedFilePath = changeRootFilePath;
                    status = changeRootStatus;
                }
            }

            // Whether the step's own file is on disk — decides if the row itself
            // is clickable (a related-docs-only step has no main file to open).
            const hasMainFile = status !== 'empty';

            // Determine sub-files for this step
            const subFiles = this.getStepSubFiles(specFullPath, step);

            // If core file doesn't exist but sub-files do, treat step as complete
            if (status === 'empty' && subFiles.length > 0) {
                status = 'complete';
            }

            // Also include related docs that aren't step files (attach to plan-like step)
            let relatedForStep: string[] = [];
            if (step.includeRelatedDocs) {
                // Attach non-step related docs to this step per workflow config
                relatedForStep = allRelatedDocs.filter(d => !stepFiles.has(d) && !allSubFiles.has(d));
            }

            // A related-docs step whose output isn't a fixed filename (GSD's plan
            // phase writes `01-01-PLAN.md`, not `plan.md`) is still created once
            // those docs exist — otherwise the row reads "not created" while its
            // own output hangs beneath it.
            if (status === 'empty' && relatedForStep.length > 0) {
                status = 'complete';
            }

            const childDocs = [...subFiles, ...relatedForStep];
            const collapsible = childDocs.length > 0
                ? vscode.TreeItemCollapsibleState.Collapsed
                : vscode.TreeItemCollapsibleState.None;

            const relativeFilePath = path.relative(basePath, resolvedFilePath).replace(/\\/g, '/');

            const item = new SpecItem(
                label,
                collapsible,
                'spec-document',
                this.context,
                specName,
                step.name,
                hasMainFile ? createOpenCommand(resolvedFilePath, `Open ${label}`) : undefined,
                relativeFilePath,
                specPath,
                status,
                childDocs.length > 0 ? childDocs : undefined,
                undefined,
                undefined,
                specContext
            );
            item.projectRoot = basePath;
            // Not resourceUri, which would dim git-ignored files in the tree.
            item.fileUri = vscode.Uri.file(resolvedFilePath);
            if (hasMainFile && changedSinceReview(specContext, step.name, resolvedFilePath)) {
                item.description = 'Changed since review';
            }
            items.push(item);
        }

        return items;
    }
}

class SpecItem extends vscode.TreeItem {
    public fileUri?: vscode.Uri;
    public groupSpecs?: SpecInfo[];
    /** The open project the row belongs to; its paths are relative to it. */
    public projectRoot?: string;
    public projectGroups?: SpecGroups;
    public projectSlices?: SpecGroups['slices'];
    /** The slices this spec was split into. */
    public slices?: SpecInfo[];

    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly contextValue: string,
        _extContext: vscode.ExtensionContext,
        public readonly specName?: string,
        public readonly documentType?: string,
        public readonly command?: vscode.Command,
        public readonly filePath?: string,
        public readonly specPath?: string,
        private readonly status?: DocumentStatus,
        public readonly relatedDocs?: string[],
        private readonly iconName?: string,
        private readonly isActive?: boolean,
        private readonly specContext?: SpecContext,
        waitsForYou = false
    ) {
        super(label, collapsibleState);

        if (contextValue === 'spec-loading') {
            this.iconPath = new vscode.ThemeIcon('sync~spin');
            this.tooltip = 'Loading specs...';
        } else if (contextValue === 'companion-install-cta') {
            this.iconPath = new vscode.ThemeIcon('rocket', new vscode.ThemeColor('charts.yellow'));
            this.tooltip = 'Install SpecKit Companion — lifecycle capture, fast-path, and Auto';
        } else if (contextValue === 'spec-project') {
            this.iconPath = new vscode.ThemeIcon('folder');
        } else if (isSpecGroupItem(contextValue)) {
            const groupIcons: Record<string, vscode.ThemeIcon> = {
                'Active': new vscode.ThemeIcon('pulse'),
                'Completed': new vscode.ThemeIcon('pass-filled', new vscode.ThemeColor('testing.iconPassed')),
                'Archived': new vscode.ThemeIcon('archive'),
            };
            const groupTooltips: Record<string, string> = {
                'Active': 'Specs in progress',
                'Completed': 'Specs you marked complete',
                'Archived': 'Archived specs',
            };
            const baseLabel = label.split(' (')[0];
            this.iconPath = groupIcons[baseLabel] ?? new vscode.ThemeIcon('pulse');
            this.tooltip = groupTooltips[baseLabel] || label;
        } else if (isSpecLifecycleItem(contextValue)) {
            if (waitsForYou) {
                this.iconPath = new vscode.ThemeIcon('question', new vscode.ThemeColor('charts.yellow'));
            } else if (isActive) {
                this.iconPath = new vscode.ThemeIcon('sync~spin');
            } else if (specContext?.status === SpecStatuses.COMPLETED) {
                this.iconPath = new vscode.ThemeIcon('beaker', new vscode.ThemeColor('testing.iconPassed'));
            } else if (specContext?.status === SpecStatuses.IMPLEMENTED) {
                this.iconPath = new vscode.ThemeIcon('beaker', new vscode.ThemeColor('charts.yellow'));
            } else if (specContext?.currentStep) {
                this.iconPath = new vscode.ThemeIcon('beaker', new vscode.ThemeColor('charts.blue'));
            } else {
                this.iconPath = new vscode.ThemeIcon('beaker');
            }
            // The per-document step icons already convey the step, so the row
            // description keeps only what they can't show — the active task, the
            // last-active relative time and the assistant it was sent to.
            const lastTransition = deriveLastTransition(specContext);
            const assistant = resolveSpecAssistant(specContext);
            const kept: string[] = waitsForYou ? ['waits for your answer'] : [];
            if (lastTransition?.task) {
                kept.push(lastTransition.task);
            }
            if (lastTransition?.relative) {
                kept.push(lastTransition.relative);
            }
            if (assistant) {
                kept.push(assistant);
            }
            if (kept.length > 0) {
                this.description = kept.join(' · ');
            }
            const tooltipLines = [label];
            const status = specContext?.status;
            const friendly = checksStillRunning(specContext) ? CHECKS_RUNNING.label : status && formatStatusLabel(status);
            if (friendly) {
                tooltipLines.push(`Status: ${friendly}`);
            }
            if (lastTransition) {
                const activity = lastTransition.relative
                    ? `${lastTransition.label} · ${lastTransition.relative}`
                    : lastTransition.label;
                tooltipLines.push(`Last activity: ${activity}`);
            }
            if (assistant) {
                tooltipLines.push(`Assistant: ${assistant}`);
            }
            const branch = resolveSpecBranch(specContext);
            if (branch) {
                tooltipLines.push(`Branch: ${branch}`);
            }
            if (waitsForYou) {
                tooltipLines.push('The plan asks a question only you can answer');
            } else if (isActive) {
                tooltipLines.push('A workflow step is running now');
            }
            this.tooltip = tooltipLines.join('\n');
        } else if (contextValue === 'spec-document') {
            const documentState = deriveDocumentState(status, documentType, specContext);

            this.tooltip = [`${label} — ${documentStateLabel(documentState)}`, filePath]
                .filter(Boolean)
                .join('\n');

            if (documentState === 'missing') {
                this.description = 'not created';
            }

            // A missing document carries its own context value so no menu offers
            // an action against a file that isn't there.
            this.contextValue = documentState === 'missing'
                ? 'spec-document-missing'
                : `spec-document-${documentType}`;

            if (specContext && documentType && documentState !== 'missing') {
                if (documentState === 'complete') {
                    this.iconPath = new vscode.ThemeIcon('pass', new vscode.ThemeColor('testing.iconPassed'));
                } else if (documentState === 'in-progress') {
                    this.iconPath = new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.blue'));
                } else {
                    this.iconPath = new vscode.ThemeIcon('circle-outline');
                }
            }
        } else if (contextValue === 'spec-related-doc') {
            // No icon — makes the tree-depth indentation visually obvious.
            // The chevron column on siblings + the missing icon here shifts
            // the label inward so sub-files clearly nest under their parent.
            this.tooltip = filePath ?? label;
        }
    }
}
