import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { getAIProvider } from '../../extension';
import { SpecExplorerProvider, SpecInfo, isSpecLifecycleItem } from './specExplorerProvider';
import { NotificationUtils } from '../../core/utils/notificationUtils';
import type { SpecTreeItem } from '../../core/types/config';
import { Commands, ConfigKeys, SpecStatuses, WorkflowSteps } from '../../core/constants';
import { dispatchRoot, formatCommandForProvider } from '../../ai-providers/aiProvider';
import { buildPrompt } from '../../ai-providers/promptBuilder';
import { deriveChangeRoot, isInsideSpecDirectory, getFileWatcherPatterns } from '../../core/specDirectoryResolver';
import { getOpenProjects, getProjectRoot, getProjectRootForPath, projectName } from '../../core/projectRoot';
import {
    getOrSelectWorkflow,
    resolveStepCommand,
    executeCheckpointsForTrigger,
    resolveSpecPipeline,
    shouldRecordStepStart,
    WorkflowStep,
    WorkflowConfig,
} from '../workflows';
import { updateStepProgress } from './stepProgress';
import { convergeRequest } from '../../ai-providers/promptPreamble';
import { waitsOnPlan } from './planQuestion';
import { readSpecContextSyncSafe } from './specContextReader';
import { tasksStillWritten } from '../spec-viewer/optionalCommands';
import { resolveDispatchForRoot } from './profileDispatch';
import { dispatchStep } from './dispatchStep';
import { startStep, setStatus, forceStatus, reactivate } from './stepLifecycle';
import { updateSelectionContextKeys } from './selectionContextKeys';
import { track as trackTerminal } from './terminalStepTracker';
import { isCompanionInstalled } from '../settings/companionPresetReconciler';
import { watchStepDispatch } from './dispatchFailure';
import { getSpecTerminal } from './specTerminals';
import { noteSpecDispatch } from './specAssistant';
import type { StepName, Status } from '../../core/types/specContext';
import { SpecsFilterState } from './specsFilterState';
import { SpecsSortState } from './specsSortState';
import { ALL_SORT_MODES, SortMode } from './specsSortMode';
import { loadCustomCommands, NormalizedCustomCommand } from './customCommandConfig';
import { openSampleSpec } from './sampleSpec';
import { CONTEXT_KEYS, setContextKey } from '../../core/utils/contextKeys';
import { sendTelemetryEvent, getSpecTelemetryContext, phaseTelemetryId } from '../../core/telemetry';
import { getConfiguredProviderType } from '../../ai-providers/aiProvider';

/** How a prompt names a spec: relative to the project it runs in, or the full path from outside it. */
function promptSpecPath(specDir: string): string {
    const root = dispatchRoot(specDir);
    const rel = root && getProjectRootForPath(specDir) === root ? path.relative(root, specDir) : '';
    return (rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : specDir).split(path.sep).join('/');
}

/** What a command about a spec works on: the change that holds the spec and its documents, else the spec itself. In `apps/<name>/specs` the holder is an app, which has none. */
function commandTarget(specDir: string): string {
    const root = getProjectRootForPath(specDir);
    const change = root && deriveChangeRoot(specDir, root);
    return change && ['proposal.md', 'plan.md', 'tasks.md'].some(file => fs.existsSync(path.join(change, file))) ? change : specDir;
}

export function convergeCommandLine(formattedCommand: string, targetDir: string): string {
    return `/${formattedCommand} ${convergeRequest(promptSpecPath(targetDir))}`;
}

/**
 * The prompt for a non-workflow Spec Kit command. Creating issues cannot be undone and Spec Kit picks its
 * feature from the branch, not from an argument, so that one names its tasks file and asks for a stop on a mismatch.
 */
export function optionalCommandLine(name: string, formattedCommand: string, targetDir: string): string {
    if (name !== 'taskstoissues') return `/${formattedCommand} ${targetDir}`;
    const tasksFile = `${promptSpecPath(targetDir)}/tasks.md`;
    return `/${formattedCommand} Create the issues from ${tasksFile}. If that is not the tasks file of the feature you resolve for this run, stop and say so instead of creating issues.`;
}

/** Spec Kit 1.4 moved issue creation into its `github` extension; older projects keep the core command. */
export function tasksToIssuesCommand(root: string | undefined): string {
    return root && fs.existsSync(path.join(root, '.specify', 'extensions', 'github'))
        ? 'speckit.github.taskstoissues'
        : 'speckit.taskstoissues';
}

function resolveSpecDirArg(target: SpecTreeItem | string | undefined): string | undefined {
    if (!target) return undefined;
    return typeof target === 'string' ? target : rowPath(target);
}

/** A row's place on disk: its spec's folder, or the given path in the same project. */
function rowPath(item: SpecTreeItem, relativePath = item.specPath || `specs/${item.label}`): string | undefined {
    const root = item.projectRoot ?? getProjectRoot();
    return root ? path.resolve(root, relativePath) : undefined;
}

/** ` from web`, for a question about a row while several projects are open. */
function fromProject(item: SpecTreeItem): string {
    return item.projectRoot && getOpenProjects().length > 1 ? ` from ${projectName(item.projectRoot)}` : '';
}

// Statuses the force-status picker offers; the transient `tasking` and the out-of-band `draft`/`archived` are excluded.
const FORCE_STATUS_CHOICES: Status[] = [
    'specifying',
    'specified',
    'planning',
    'planned',
    'ready-to-implement',
    'implementing',
    'implemented',
    'completed',
];

const NO_SPEC_OPEN = 'No spec is open. Open one from the Specs list, then run this again.';

/** The spec whose viewer page has the focus. A page is no text editor, so VS Code does not name it. */
let openSpecPage: () => string | undefined = () => undefined;

/**
 * Register SpecKit workflow commands (create, specify, plan, tasks, etc.)
 */
export function registerSpecKitCommands(
    context: vscode.ExtensionContext,
    specExplorer: SpecExplorerProvider,
    outputChannel: vscode.OutputChannel,
    specsTreeView?: vscode.TreeView<any>,
    filterState?: SpecsFilterState,
    sortState?: SpecsSortState,
    specOnPage: () => string | undefined = () => undefined
): void {
    openSpecPage = specOnPage;
    function resolveTargets(item: SpecTreeItem | undefined, items: SpecTreeItem[] | undefined): SpecTreeItem[] {
        if (items && items.length > 0) return items;
        if (item) return [item];
        const selection = (specsTreeView?.selection || []) as SpecTreeItem[];
        return selection.filter(s => isSpecLifecycleItem((s as any)?.contextValue));
    }

    function pluralize(count: number, singular: string, plural: string): string {
        return count === 1 ? `1 spec ${singular}` : `${count} specs ${plural}`;
    }
    // SpecKit Create - Open the spec editor webview
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.create', async (row?: SpecTreeItem) => {
            outputChannel.appendLine('\n=== COMMAND speckit.create TRIGGERED ===');

            // Open the spec editor webview
            await vscode.commands.executeCommand('speckit.openSpecEditor', undefined, row?.projectRoot);
        })
    );

    // The welcome's "Open a live sample" — seed-or-reopen the bundled sample.
    context.subscriptions.push(
        vscode.commands.registerCommand(Commands.openSampleSpec, () => openSampleSpec(context))
    );

    // Spec refresh
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.refresh', async () => {
            outputChannel.appendLine('[Manual Refresh] Refreshing spec explorer...');
            specExplorer.refresh();
        })
    );

    // Collapse/expand all specs. `collapseAll` and `expandAll` enforce their
    // named state (idempotent, whatever the current one); `toggleCollapseAll`
    // flips it. The provider encodes the flag into the spec-item id on each
    // emit, so VS Code treats the items as fresh and honors the emitted
    // collapsibleState. Group items keep stable ids so their expansion state is
    // untouched.
    const setExpandAllSpecs = async (expandAll: boolean) => {
        specExplorer.expandAllSpecs = expandAll;
        await setContextKey(CONTEXT_KEYS.specsAllCollapsed, !expandAll);
        specExplorer.refresh();
    };
    void setContextKey(CONTEXT_KEYS.specsAllCollapsed, !specExplorer.expandAllSpecs);
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.specs.toggleCollapseAll', () =>
            setExpandAllSpecs(!specExplorer.expandAllSpecs)
        ),
        vscode.commands.registerCommand('speckit.specs.collapseAll', () => setExpandAllSpecs(false)),
        vscode.commands.registerCommand('speckit.specs.expandAll', () => setExpandAllSpecs(true))
    );

    // Filter specs: prompt for a fuzzy query, prefilled with the current one so
    // edits are incremental. Submitting an empty value clears the filter, which
    // is why the title bar carries no separate clear icon; the clear command
    // stays registered for the Command Palette and the no-match welcome view.
    if (filterState) {
        context.subscriptions.push(
            vscode.commands.registerCommand(Commands.specsFilter, async () => {
                const current = filterState.getQuery();
                const input = await vscode.window.showInputBox({
                    value: current,
                    prompt: 'Filter specs by slug or name — submit an empty value to clear',
                    placeHolder: 'type to filter…',
                });
                if (input === undefined) return;
                if (input.trim().length === 0) {
                    await filterState.clear();
                    return;
                }
                await filterState.setQuery(input);
            }),
            vscode.commands.registerCommand(Commands.specsFilterClear, async () => {
                await filterState.clear();
            })
        );
    }

    // Sort specs: five compact options with a check on the current one, persisted
    // via SpecsSortState.
    if (sortState) {
        const SORT_LABELS: Record<SortMode, { label: string; description: string }> = {
            number: { label: 'Number', description: 'Default · Highest number first' },
            name: { label: 'Name', description: 'A–Z' },
            dateCreated: { label: 'Date Created', description: 'Newest first' },
            dateModified: { label: 'Date Modified', description: 'Recently edited first' },
            status: { label: 'Workflow Step', description: 'Current progress' },
        };

        context.subscriptions.push(
            vscode.commands.registerCommand(Commands.specsSort, async () => {
                const current = sortState.getMode();
                type SortPickItem = vscode.QuickPickItem & { mode: SortMode };
                const items: SortPickItem[] = ALL_SORT_MODES.map(m => ({
                    label: current === m ? `$(check) ${SORT_LABELS[m].label}` : SORT_LABELS[m].label,
                    description: SORT_LABELS[m].description,
                    mode: m,
                }));
                const picked = await vscode.window.showQuickPick(items, {
                    title: 'Sort Specs',
                    placeHolder: 'Choose sort order',
                });
                if (!picked) return;
                await sortState.setMode(picked.mode);
            })
        );
    }

    // Spec delete
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.delete', async (item: SpecTreeItem) => {
            const confirm = await vscode.window.showWarningMessage(
                `Delete spec "${item.label}"${fromProject(item)}? This cannot be undone.`,
                'Delete',
                'Cancel'
            );
            if (confirm === 'Delete') {
                const specDir = rowPath(item);
                if (specDir) {
                    await vscode.workspace.fs.delete(vscode.Uri.file(specDir), { recursive: true });
                    specExplorer.refresh();
                    NotificationUtils.showAutoDismissNotification(`Spec "${item.label}" deleted`);
                }
            }
        })
    );

    // Reveal a tree item's file/folder in VS Code's built-in Explorer view —
    // selects the entry in the workspace tree without opening it.
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.specs.revealInExplorer', async (item: SpecTreeItem) => {
            const target = rowPath(item, item.filePath);
            if (!target) return;
            const uri = vscode.Uri.file(target);
            try {
                await vscode.workspace.fs.stat(uri);
            } catch {
                vscode.window.showErrorMessage(`Cannot reveal: ${uri.fsPath} does not exist`);
                return;
            }
            try {
                await vscode.commands.executeCommand('revealInExplorer', uri);
            } catch (err: any) {
                vscode.window.showErrorMessage(err?.message ?? String(err));
            }
        })
    );

    // Reveal a spec's folder in the OS file browser (Finder / Explorer / default FM).
    // Pre-stats the path so missing folders surface a visible error instead of the
    // silent no-op `revealFileInOS` produces on some Linux desktops.
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.specs.reveal', async (item: SpecTreeItem) => {
            const target = rowPath(item, item.filePath);
            if (!target) return;
            const uri = vscode.Uri.file(target);
            try {
                await vscode.workspace.fs.stat(uri);
            } catch {
                vscode.window.showErrorMessage(`Cannot reveal: ${uri.fsPath} does not exist`);
                return;
            }
            try {
                await vscode.commands.executeCommand('revealFileInOS', uri);
            } catch (err: any) {
                vscode.window.showErrorMessage(err?.message ?? String(err));
            }
        })
    );

    // Generic reveal — works from ANY SpecKit tree (Specs, Steering).
    // Each tree stores its item's path differently, so resolve a URI from whatever
    // field is present, then hand off to VS Code's built-in reveal commands. Pre-stats
    // so a missing target surfaces an error rather than the silent no-op revealFileInOS
    // gives on some Linux desktops. (Issue #422)
    const resolveTreeItemUri = (item: any): vscode.Uri | undefined => {
        if (!item) return undefined;
        const root = item.projectRoot ?? getProjectRoot();
        if (item.resourceUri instanceof vscode.Uri) return item.resourceUri;
        if (typeof item.resourcePath === 'string' && path.isAbsolute(item.resourcePath)) {
            return vscode.Uri.file(item.resourcePath);
        }
        const rel = item.filePath || item.specPath || item.relPath;
        if (typeof rel === 'string' && root && !path.isAbsolute(rel)) {
            const within = path.relative(root, path.resolve(root, rel));
            if (within !== '' && !within.startsWith('..') && !path.isAbsolute(within)) {
                return vscode.Uri.file(path.join(root, rel));
            }
        }
        const arg = item.command?.arguments?.[0];
        if (arg instanceof vscode.Uri) return arg;
        if (typeof arg === 'string') {
            return vscode.Uri.file(path.isAbsolute(arg) ? arg : root ? path.join(root, arg) : arg);
        }
        return undefined;
    };
    const revealVia = async (item: any, builtin: 'revealInExplorer' | 'revealFileInOS'): Promise<void> => {
        const uri = resolveTreeItemUri(item);
        if (!uri) {
            vscode.window.showErrorMessage('Nothing to reveal for this item.');
            return;
        }
        try {
            await vscode.workspace.fs.stat(uri);
        } catch {
            vscode.window.showErrorMessage(`Cannot reveal: ${uri.fsPath} does not exist`);
            return;
        }
        try {
            await vscode.commands.executeCommand(builtin, uri);
        } catch (err: any) {
            vscode.window.showErrorMessage(err?.message ?? String(err));
        }
    };
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.revealItemInExplorer', item => revealVia(item, 'revealInExplorer')),
        vscode.commands.registerCommand('speckit.revealItemInOS', item => revealVia(item, 'revealFileInOS'))
    );

    // Copy the spec's workspace-relative path (e.g. "specs/089-copy-spec-path-name") to the clipboard.
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.specs.copyPath', async (item: SpecTreeItem) => {
            if (!item) return;
            const relativePath = item.specPath || `specs/${item.label}`;
            await vscode.env.clipboard.writeText(relativePath);
            NotificationUtils.showAutoDismissNotification(`Copied "${relativePath}"`);
        })
    );

    // Copy the spec's slug (the directory name, e.g. "089-copy-spec-path-name") to the clipboard.
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.specs.copyName', async (item: SpecTreeItem) => {
            if (!item) return;
            const slug = item.specPath ? item.specPath.replace(/^specs\//, '') : String(item.label);
            await vscode.env.clipboard.writeText(slug);
            NotificationUtils.showAutoDismissNotification(`Copied "${slug}"`);
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(Commands.specsShowTerminal, (target?: SpecTreeItem | string) => {
            const specDir = resolveSpecDirArg(target);
            return specDir ? getSpecTerminal(specDir)?.show() : undefined;
        })
    );

    // Resume the pipeline from the sidebar — dispatch /speckit.companion.resume
    // for the spec, which resolves the next step and continues with recorded
    // decisions in scope. Provider-agnostic via executeSlashCommand.
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.specs.resume', async (item: SpecTreeItem) => {
            if (!item) return;
            const relativePath = item.specPath || `specs/${item.label}`;
            // Resume has no stock twin — without the extension, suppress rather than dispatch unresolvably.
            const ownDir = rowPath(item);
            const specDir = ownDir ?? relativePath;
            const resolution = resolveDispatchForRoot('speckit.companion.resume', dispatchRoot(specDir));
            if (resolution.fellBack) {
                outputChannel.appendLine(
                    '[SpecKit] Resume unavailable — spec-kit extension not installed; no stock equivalent, skipping.'
                );
                void vscode.window.showWarningMessage(
                    'Resume needs the companion spec-kit extension, which is not installed — install it, then resume the spec from where it left off.',
                    'Install spec-kit Extension'
                ).then(choice => {
                    if (choice === 'Install spec-kit Extension') {
                        void vscode.commands.executeCommand('speckit.companion.installSpecKitExtension', dispatchRoot(specDir));
                    }
                });
                return;
            }
            outputChannel.appendLine(`[SpecKit] Resume triggered for: ${relativePath}`);
            const assistant = getConfiguredProviderType();
            const terminal = await getAIProvider().executeSlashCommand(
                `/speckit.companion.resume ${promptSpecPath(specDir)}`,
                'SpecKit - Resume',
                true,
                { specDir },
            );
            if (ownDir) {
                noteSpecDispatch(specDir, terminal, assistant);
            }
        })
    );

    // Open source file from sidebar inline action
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.openSpecSource', async (item: vscode.TreeItem & { fileUri?: vscode.Uri }) => {
            const uri = item?.fileUri ?? item?.resourceUri;
            if (uri) {
                const doc = await vscode.workspace.openTextDocument(uri);
                await vscode.window.showTextDocument(doc);
            }
        })
    );

    // Register phase commands
    registerPhaseCommands(context, specExplorer, outputChannel);
    registerCustomCommand(context, outputChannel);

    function telemetryIdProps(specDir: string): Record<string, string> {
        const id = getSpecTelemetryContext(specDir).specInstanceId;
        return id ? { specInstanceId: id } : {};
    }

    // No direct spec.completed emit here: the context-file watcher's
    // status-transition seam is the event's single owner, and this setStatus
    // write flows through it like every other completion path.
    async function completeApply(specDir: string): Promise<void> {
        await setStatus(specDir, 'completed');
    }

    async function archiveApply(specDir: string): Promise<void> {
        await setStatus(specDir, 'archived');
        sendTelemetryEvent('spec.archived', telemetryIdProps(specDir));
    }

    async function runBulkStatusChange(
        item: SpecTreeItem | undefined,
        items: SpecTreeItem[] | undefined,
        apply: (specDir: string) => Promise<void>,
        singular: string,
        plural: string,
        skipIf?: (status: string | undefined) => boolean
    ): Promise<void> {
        const targets = resolveTargets(item, items);
        updateSelectionContextKeys(targets as any);
        if (targets.length === 0) return;
        const specDirs = targets.map(t => rowPath(t)).filter((dir): dir is string => dir !== undefined);
        await applyBulkToSpecDirs(specDirs, apply, singular, plural, skipIf);
    }

    async function applyBulkToSpecDirs(
        specDirs: string[],
        apply: (specDir: string) => Promise<void>,
        singular: string,
        plural: string,
        skipIf?: (status: string | undefined) => boolean
    ): Promise<number> {
        const filtered = skipIf
            ? specDirs.filter(d => !skipIf(readSpecContextSyncSafe(d)?.status))
            : specDirs;
        if (filtered.length === 0) return 0;
        await Promise.all(filtered.map(d => apply(d)));
        specExplorer.refresh();
        NotificationUtils.showAutoDismissNotification(pluralize(filtered.length, singular, plural));
        return filtered.length;
    }

    async function runGroupBulk(
        item: SpecTreeItem | undefined,
        groupLabel: string,
        actionLabel: string,
        apply: (specDir: string) => Promise<void>,
        singular: string,
        plural: string,
        skipIf: (status: string | undefined) => boolean
    ): Promise<void> {
        if (!item) return;
        const { groupSpecs: rows = [], projectSlices } = item as { groupSpecs?: SpecInfo[]; projectSlices?: Map<string, SpecInfo[]> };
        // The group counts the slices under a parent, so the action reaches them too.
        const groupSpecs = rows.flatMap(spec => [spec, ...(projectSlices?.get(spec.path) ?? [])]);
        if (groupSpecs.length === 0) return;
        const specDirs = groupSpecs.map(s => rowPath(item, s.path)).filter((dir): dir is string => dir !== undefined);
        const eligible = specDirs.filter(d => !skipIf(readSpecContextSyncSafe(d)?.status));
        if (eligible.length === 0) return;
        const confirm = await vscode.window.showWarningMessage(
            `${actionLabel} all ${eligible.length} ${groupLabel} specs${fromProject(item)}?`,
            { modal: true },
            actionLabel
        );
        if (confirm !== actionLabel) return;
        await applyBulkToSpecDirs(eligible, apply, singular, plural);
    }

    // Mark as Completed
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.markCompleted', async (item: SpecTreeItem, items?: SpecTreeItem[]) => {
            await runBulkStatusChange(
                item,
                items,
                completeApply,
                'marked as completed',
                'marked as completed',
                s => s === SpecStatuses.COMPLETED
            );
        })
    );

    // Archive spec
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.archive', async (item: SpecTreeItem, items?: SpecTreeItem[]) => {
            await runBulkStatusChange(
                item,
                items,
                archiveApply,
                'archived',
                'archived',
                s => s === SpecStatuses.ARCHIVED
            );
        })
    );

    // Reactivate (Move to Active)
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.reactivate', async (item: SpecTreeItem, items?: SpecTreeItem[]) => {
            await runBulkStatusChange(
                item,
                items,
                specDir => reactivate(specDir),
                'moved to active',
                'moved to active',
                s => s !== SpecStatuses.COMPLETED && s !== SpecStatuses.ARCHIVED
            );
        })
    );

    // Force-override a spec's lifecycle status via the sanctioned forceStatus() writer, authored by:user.
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.specs.setStatus', async (item: SpecTreeItem) => {
            const specDir = item && rowPath(item);
            if (!specDir) return;
            const choice = await vscode.window.showQuickPick(FORCE_STATUS_CHOICES, {
                title: 'Set status',
                placeHolder: 'Force this spec to a lifecycle status',
            });
            const picked = FORCE_STATUS_CHOICES.find(s => s === choice);
            if (!picked) return;
            const confirm = await vscode.window.showWarningMessage(
                `Force status to ${picked}?`,
                { modal: true },
                'Force status'
            );
            if (confirm !== 'Force status') return;
            const ok = await forceStatus(specDir, picked, 'user');
            if (!ok) {
                vscode.window.showErrorMessage(`Could not set status to ${picked} — see the SpecKit Companion output for details.`);
                return;
            }
            specExplorer.refresh();
            NotificationUtils.showAutoDismissNotification(`Status set to ${picked}`);
        })
    );

    // Group bulk: Mark all as Completed (Active group)
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.group.markAllCompleted', async (item: SpecTreeItem) => {
            await runGroupBulk(
                item,
                'active',
                'Mark as Completed',
                completeApply,
                'marked as completed',
                'marked as completed',
                s => s === SpecStatuses.COMPLETED
            );
        })
    );

    // Group bulk: Archive all (Active or Completed group)
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.group.archiveAll', async (item: SpecTreeItem) => {
            const ctx = (item as { contextValue?: string })?.contextValue;
            const groupLabel = ctx === 'spec-group-completed' ? 'completed' : 'active';
            await runGroupBulk(
                item,
                groupLabel,
                'Archive',
                archiveApply,
                'archived',
                'archived',
                s => s === SpecStatuses.ARCHIVED
            );
        })
    );

    // Group bulk: Reactivate all (Completed or Archived group)
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.group.reactivateAll', async (item: SpecTreeItem) => {
            const ctx = (item as { contextValue?: string })?.contextValue;
            const groupLabel = ctx === 'spec-group-archived' ? 'archived' : 'completed';
            await runGroupBulk(
                item,
                groupLabel,
                'Reactivate',
                specDir => reactivate(specDir),
                'moved to active',
                'moved to active',
                s => s !== SpecStatuses.COMPLETED && s !== SpecStatuses.ARCHIVED
            );
        })
    );

    // Watch configured spec directories with a shared 300ms debounce — long
    // enough to coalesce bursts of writes (editors fire write→rename→cleanup
    // within ~50ms) so the tree doesn't flicker, short enough that refreshes
    // feel instant.
    const watcherPatterns = getFileWatcherPatterns();
    let refreshTimeout: NodeJS.Timeout | undefined;
    const debouncedRefresh = () => {
        if (refreshTimeout) {
            clearTimeout(refreshTimeout);
        }
        refreshTimeout = setTimeout(() => specExplorer.refresh(), 300);
    };
    for (const pattern of watcherPatterns.specs) {
        const watcher = vscode.workspace.createFileSystemWatcher(pattern);
        watcher.onDidCreate(debouncedRefresh);
        watcher.onDidDelete(debouncedRefresh);
        watcher.onDidChange(debouncedRefresh);
        context.subscriptions.push(watcher);
    }
}

// `NormalizedCustomCommand` type and the loadCustomCommands /
// normalizeCustomCommand / buildCustomCommand helpers moved to
// `./customCommandConfig.ts`.

/**
 * Default workflow step names that are always registered as VS Code commands
 */
const DEFAULT_WORKFLOW_STEP_NAMES = [WorkflowSteps.SPECIFY, WorkflowSteps.PLAN, WorkflowSteps.TASKS, WorkflowSteps.IMPLEMENT];

/**
 * Register phase-specific commands (specify, plan, tasks, implement, etc.)
 */
function registerPhaseCommands(
    context: vscode.ExtensionContext,
    specExplorer: SpecExplorerProvider,
    outputChannel: vscode.OutputChannel
): void {
    const phaseCommands = [
        { name: WorkflowSteps.SPECIFY, title: 'Specify', isWorkflowStep: true },
        { name: WorkflowSteps.PLAN, title: 'Plan', isWorkflowStep: true },
        { name: WorkflowSteps.TASKS, title: 'Tasks', isWorkflowStep: true },
        { name: WorkflowSteps.IMPLEMENT, title: 'Implement', isWorkflowStep: true },
        { name: 'clarify', title: 'Clarify', isWorkflowStep: false },
        { name: 'analyze', title: 'Analyze', isWorkflowStep: false },
        { name: 'checklist', title: 'Checklist', isWorkflowStep: false },
        { name: 'taskstoissues', title: 'Create GitHub Issues', isWorkflowStep: false },
    ];

    for (const cmd of phaseCommands) {
        context.subscriptions.push(
            vscode.commands.registerCommand(`speckit.${cmd.name}`, async (specDir?: string, refinementContext?: string) => {
                outputChannel.appendLine(`[SpecKit] ${cmd.title} command triggered for: ${specDir}`);

                const targetDir = specDir || await getActiveSpecDir();
                if (!targetDir) {
                    vscode.window.showErrorMessage(NO_SPEC_OPEN);
                    return;
                }

                if (cmd.name === 'taskstoissues') {
                    if (tasksStillWritten(readSpecContextSyncSafe(targetDir))) {
                        void vscode.window.showWarningMessage('The task list is still being written. Create the issues when Tasks is done.');
                        return;
                    }
                    const create = 'Create Issues';
                    const choice = await vscode.window.showWarningMessage(
                        `Create a GitHub issue for every task in ${path.basename(targetDir)}?`,
                        { modal: true, detail: 'Issues are created in this repository\'s GitHub remote and cannot be undone from here.' },
                        create
                    );
                    if (choice !== create) return;
                }

                // Mark this spec as active (spinning indicator)
                const specName = path.basename(targetDir);
                specExplorer.setActiveSpec(specName, getProjectRootForPath(targetDir));

                // Handle workflow-enabled steps (default steps + any step name from workflow)
                if (cmd.isWorkflowStep) {
                    await executeWorkflowStep(
                        cmd.name,
                        cmd.title,
                        targetDir,
                        refinementContext,
                        outputChannel
                    );
                    return;
                }

                // Non-workflow steps use default command
                const formattedCmd = formatCommandForProvider(
                    cmd.name === 'taskstoissues' ? tasksToIssuesCommand(dispatchRoot(targetDir)) : `speckit.${cmd.name}`,
                    undefined,
                    dispatchRoot(targetDir),
                );
                let prompt = optionalCommandLine(cmd.name, formattedCmd, commandTarget(targetDir));
                if (refinementContext) {
                    prompt += refinementContext;
                }
                const cmdPipeline = await resolveSpecPipeline(targetDir);
                const watch = watchStepDispatch({ specDir: targetDir, step: cmd.name, label: cmd.title, outputChannel });
                if (shouldRecordStepStart(cmdPipeline, cmd.name)) {
                    await startStep(targetDir, cmd.name as StepName, 'extension');
                }
                watch.started();
                const wrapped = buildPrompt({
                    command: prompt,
                    step: cmd.name,
                    specDir: promptSpecPath(targetDir),
                });
                const assistant = getConfiguredProviderType();
                const terminal = await watch.run(() => getAIProvider().executeInTerminal(wrapped, `SpecKit - ${cmd.title}`, { specDir: targetDir }));
                noteSpecDispatch(targetDir, terminal, assistant);
                if (shouldRecordStepStart(cmdPipeline, cmd.name)) {
                    trackTerminal(terminal, targetDir, cmd.name as StepName);
                }
            })
        );
    }

    // Companion's converge hooks time converge; without them the terminal's lifetime does.
    context.subscriptions.push(
        vscode.commands.registerCommand(Commands.converge, async (target?: SpecTreeItem | string) => {
            const targetDir = resolveSpecDirArg(target) || await getActiveSpecDir();
            if (!targetDir) {
                vscode.window.showErrorMessage(NO_SPEC_OPEN);
                return;
            }
            outputChannel.appendLine(`[SpecKit] Converge command triggered for: ${targetDir}`);
            const root = getProjectRootForPath(targetDir);
            const assistant = getConfiguredProviderType();
            const terminal = await getAIProvider().executeInTerminal(
                convergeCommandLine(formatCommandForProvider('speckit.converge', undefined, dispatchRoot(targetDir)), commandTarget(targetDir)),
                'SpecKit - Converge',
                { specDir: targetDir },
            );
            // Every converge pass gets its own start, so it is not deduped against the last one.
            if (terminal && root && !isCompanionInstalled(root)) {
                await startStep(targetDir, 'converge', 'extension', false);
                trackTerminal(terminal, targetDir, 'converge');
            }
            noteSpecDispatch(targetDir, terminal, assistant);
        })
    );

    // Constitution command (no spec directory required)
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.constitution', async (project?: unknown) => {
            outputChannel.appendLine(`[SpecKit] Constitution command triggered`);

            const root = typeof project === 'string' ? project : getProjectRoot();
            const at = dispatchRoot(root);
            const command = `/${formatCommandForProvider('speckit.constitution', undefined, at)}`;
            // An editor panel stays in the window's folder, so its prompt says whose constitution it is.
            const prompt = root === at ? command : `${command} Work on the project at ${root}, not on the folder this chat is open in.`;
            await getAIProvider().executeInTerminal(prompt, 'SpecKit - Constitution', { projectRoot: root });
        })
    );
}

/**
 * Execute a workflow-enabled step with workflow selection and custom command mapping
 */
async function executeWorkflowStep(
    step: WorkflowStep,
    title: string,
    targetDir: string,
    refinementContext: string | undefined,
    outputChannel: vscode.OutputChannel
): Promise<void> {
    // Get or select workflow for this feature
    const workflow = await getOrSelectWorkflow(targetDir);
    if (!workflow) {
        // User cancelled selection
        outputChannel.appendLine(`[SpecKit] ${title} cancelled - no workflow selected`);
        return;
    }

    outputChannel.appendLine(`[SpecKit] Using workflow: ${workflow.displayName || workflow.name}`);

    // The spec's pipeline as every surface draws it, so a project's added step runs like a shipped one.
    const pipelineSteps = await resolveSpecPipeline(targetDir);

    // Update step progress in .spec-context.json. Awaited (not fire-and-forget)
    // so it fully settles before any later lifecycle write for this spec —
    // `updateSpecContext` also serializes per file, but awaiting here keeps the
    // single start-write ordered ahead of dispatch. A write failure must not
    // block dispatch (R002), so the error is logged, not thrown.
    const held = waitsOnPlan(targetDir, step);
    const watch = watchStepDispatch({ specDir: targetDir, step, label: title, completesFromStep: !held, outputChannel });
    try {
        if (!held) await updateStepProgress(targetDir, step, pipelineSteps.map(s => s.name));
    } catch (err) {
        outputChannel.appendLine(`[SpecKit] Failed to update step progress: ${err}`);
    }
    watch.started();

    // Resolve the command for this step from the spec's workflow (a `companion`
    // spec resolves the /speckit.companion.* command family).
    const baseCommand = resolveStepCommand(workflow, step);

    // Warn when the workflow names a custom command that may not exist.
    if (baseCommand !== `speckit.${step}`) {
        outputChannel.appendLine(`[SpecKit] Using custom command: ${baseCommand}`);
    }

    // Per-step model/effort (Claude Code only; other providers ignore it).
    const stepConfig = pipelineSteps.find(s => s.name === step);
    const dispatchOptions = {
        specDir: targetDir,
        ...(stepConfig?.model ? { model: stepConfig.model } : {}),
        ...(stepConfig?.effort ? { effort: stepConfig.effort } : {}),
    };

    // The step's complete-on-advance + start-write is owned entirely by the
    // awaited `updateStepProgress` above (its lifecycle path completes the prior
    // step and starts this one). A second start-write here is what raced with
    // that one and could drop the start marker — so there is exactly one
    // start-write per step now.
    const terminal = await watch.run(() => dispatchStep(
        {
            baseCommand,
            step,
            targetPath: targetDir,
            specDirectory: targetDir,
            promptSpecDir: promptSpecPath(targetDir),
            refinementContext,
        },
        {
            outputChannel,
            logPrefix: 'SpecKit',
            run: prompt => getAIProvider().executeInTerminal(prompt, `SpecKit - ${title}`, dispatchOptions),
        },
    ));
    if (!terminal) {
        return;
    }
    if (!held && shouldRecordStepStart(pipelineSteps, step)) {
        trackTerminal(terminal, targetDir, step as StepName);
    }

    // Execute checkpoints after implement step
    if (!held && step === WorkflowSteps.IMPLEMENT) {
        await executeImplementCheckpoints(workflow, targetDir, outputChannel);
    }
}

/**
 * Execute checkpoints after the implement step
 */
async function executeImplementCheckpoints(
    workflow: WorkflowConfig,
    featureDir: string,
    outputChannel: vscode.OutputChannel
): Promise<void> {
    const featureName = path.basename(featureDir);

    // Get current branch name
    let branchName = 'main';
    try {
        const gitExtension = vscode.extensions.getExtension('vscode.git');
        if (gitExtension) {
            const git = gitExtension.exports.getAPI(1);
            const repo = git.getRepository?.(vscode.Uri.file(featureDir)) ?? git.repositories[0];
            if (repo && repo.state.HEAD) {
                branchName = repo.state.HEAD.name || 'main';
            }
        }
    } catch (error) {
        outputChannel.appendLine(`[SpecKit] Could not get branch name: ${error}`);
    }

    const context = {
        featureName,
        branchName,
        commitMessage: `feat(${featureName}): implement feature`,
    };

    // Execute 'after-implement' checkpoints
    outputChannel.appendLine(`[SpecKit] Checking for after-implement checkpoints...`);
    const results = await executeCheckpointsForTrigger(workflow, 'after-implement', featureDir, context);

    for (const result of results) {
        outputChannel.appendLine(`[SpecKit] Checkpoint result: ${result.status} - ${result.output || result.error || ''}`);
    }

    // Check if any checkpoint was completed that should trigger 'after-commit' checkpoints
    const commitCompleted = results.some(r => r.status === 'completed');
    if (commitCompleted) {
        outputChannel.appendLine(`[SpecKit] Checking for after-commit checkpoints...`);
        const afterCommitResults = await executeCheckpointsForTrigger(workflow, 'after-commit', featureDir, context);

        for (const result of afterCommitResults) {
            outputChannel.appendLine(`[SpecKit] Checkpoint result: ${result.status} - ${result.output || result.error || ''}`);
        }
    }
}

/**
 * Register custom command runner (Quick Pick)
 */
function registerCustomCommand(
    context: vscode.ExtensionContext,
    outputChannel: vscode.OutputChannel
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand(Commands.customCommand, async (specDir?: string) => {
            const customCommands = loadCustomCommands();

            const selection = await vscode.window.showQuickPick(
                customCommands.map(command => ({
                    label: command.label,
                    description: command.description,
                    command
                })),
                {
                    title: 'Run SpecKit Custom Command',
                    placeHolder: customCommands.length === 0
                        ? 'No custom commands configured — add speckit.customCommands in settings'
                        : 'Select a custom command'
                }
            );

            if (!selection) {
                return;
            }

            const selectedCommand = selection.command;
            const targetDir = selectedCommand.requiresSpecDir ? (specDir || await getActiveSpecDir()) : undefined;

            if (selectedCommand.requiresSpecDir && !targetDir) {
                vscode.window.showErrorMessage(NO_SPEC_OPEN);
                return;
            }

            let commandText = selectedCommand.command;
            if (selectedCommand.requiresSpecDir && targetDir) {
                if (commandText.includes('${specDir}')) {
                    commandText = commandText.replace(/\$\{specDir\}/g, targetDir);
                } else {
                    commandText = `${commandText} ${targetDir}`;
                }
            }

            outputChannel.appendLine(`[SpecKit] Custom command triggered: ${commandText}`);
            const assistant = getConfiguredProviderType();
            const terminal = await getAIProvider().executeSlashCommand(
                commandText,
                `SpecKit - ${selectedCommand.label}`,
                selectedCommand.autoExecute,
                targetDir ? { specDir: targetDir } : undefined,
            );
            if (targetDir) {
                noteSpecDispatch(targetDir, terminal, assistant);
            }
        })
    );
}

/**
 * The spec in front: the one open in the viewer, or the one the active editor's file belongs to
 */
async function getActiveSpecDir(): Promise<string | undefined> {
    const onPage = openSpecPage();
    if (onPage) return onPage;
    const activeEditor = vscode.window.activeTextEditor;
    if (!activeEditor) {
        return undefined;
    }

    const filePath = activeEditor.document.fileName;
    const projectRoot = getProjectRootForPath(filePath);
    if (!projectRoot) {
        return undefined;
    }

    const specRelPath = isInsideSpecDirectory(filePath, projectRoot);
    if (specRelPath) {
        return path.join(projectRoot, specRelPath);
    }

    return undefined;
}
