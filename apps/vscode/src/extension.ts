import * as vscode from 'vscode';
import * as path from 'path';
import { CONTEXT_KEYS, setContextKey } from './core/utils/contextKeys';

// AI Providers
import { IAIProvider, AIProviderFactory, isProviderConfigured, promptForProviderSelection, validatePermissionMode } from './ai-providers';

// Features
import { SteeringManager, SteeringExplorerProvider, registerSteeringCommands } from './features/steering';
import { SpecExplorerProvider, registerSpecKitCommands, updateSelectionContextKeys, SpecsFilterState, SpecsSortState } from './features/specs';
import { register as registerTerminalStepTracker } from './features/specs/terminalStepTracker';
import { registerSpecTerminals } from './features/specs/specTerminals';
import { setLifecycleOutputChannel } from './features/specs/stepLifecycle';
import { OverviewProvider } from './features/settings';
import { removeLeftoverPresets } from './features/settings/companionPresetReconciler';
import { AgentManager } from './features/agents';
import { SkillManager } from './features/skills';
import { registerPipelineBuildCommands, rebuildIfLost } from './features/specs/pipelineBuildCommands';
import { registerPipelineBuilderCommands } from './features/pipeline-builder/builderPanel';
import { registerSpecEditorCommands } from './features/spec-editor';
import { registerSpecViewerCommands, isSpecDocument } from './features/spec-viewer';
import { validateWorkflowsOnActivation, registerWorkflowConfigChangeListener } from './features/workflows';

// SpecKit CLI integration
import { SpecKitDetector, UpdateChecker, registerCliCommands, registerUtilityCommands, registerSpecKitExtensionInstallCommands } from './speckit';
import { createCompanionUpdateStatusBar, maybeShowCompanionUpdateNudge, maybeOfferCompanionInstall } from './speckit/companionUpdateNudge';
import { refreshCompanionGap, type CompanionGap } from './speckit/companionVersionGap';
import { noteInstallLanded, onDidDismissInstallPrompt } from './speckit/specKitExtensionInstall';
import { isCompanionInstalled } from './features/settings/companionPresetReconciler';

// Core
import { Views } from './core';
import { setupFileWatchers, setupTasksWatcher, setupSpecViewerWatcher } from './features/fileWatchers';
import { ConfigKeys } from './core/constants';
import { getOpenProjects, getProjectRoot, onDidChangeOpenProjects, onDidChangeProjectRoot, watchProjectRoot } from './core/projectRoot';
import { ConfigManager } from './core/utils/configManager';
import { migrateBetaTriStateSettings, mergeNotificationSettings, removeRetiredSettings } from './core/settingsMigration';
import { TelemetryService, initTelemetry, sendTelemetryEvent, buildActivatedProperties, reportInstallPromptShown, reportInstalledOnce, trackPanelOpened } from './core/telemetry';
import { getConfiguredProviderType } from './ai-providers/aiProvider';
import { suggestIntegrationProvider } from './speckit/integrationProvider';
import { resolveSpecDirectories } from './core/specDirectoryResolver';
import { startWhenTrusted } from './core/workspaceTrust';
import { BUG_SET } from 'speckit-viewer/node/bugs/bugReports';
import { bugsPaneConfig } from './features/bugs/bugsPane';
import { WORKFLOW_RUNS_DIR } from 'speckit-viewer/node/bugs/engineRuns';
import { tellFailedRun, watchRunTerminals } from './features/workflow-runs/runCommands';
import { ideaSetOf } from './features/ideas/ideaReports';
import { ideasPaneConfig, ideasViewDescription } from './features/ideas/ideasPane';
import { ProcessPaneProvider } from './features/processes/processPaneProvider';
import { registerProcessCommands } from './features/processes/processCommands';
import { ProcessCreateProvider } from './features/process-create/processCreateProvider';
import { registerProcessCreateCommands } from './features/process-create/processCreateCommands';
import { ReportSet, reportDirectoryOf } from 'speckit-viewer/node/reports/reportSet';
import { PROCESS_EXTENSION_IDS } from './speckit/processExtensions';

let aiProvider: IAIProvider;
let extensionContext: vscode.ExtensionContext;
export let outputChannel: vscode.OutputChannel;

/**
 * Resolve the AI provider for the *current* `speckit.aiProvider` setting.
 * Goes through the factory (which caches by type) rather than returning a
 * singleton frozen at activation, so changing the provider takes effect without
 * a window reload and every call site resolves the same provider (the spec
 * editor already resolved fresh; the viewer used the stale singleton, which is
 * why a switched provider only applied to some actions).
 */
export function getAIProvider(): IAIProvider {
    if (extensionContext) {
        return AIProviderFactory.getProvider(extensionContext, outputChannel);
    }
    return aiProvider;
}

export function activate(context: vscode.ExtensionContext): Promise<void> {
    return startWhenTrusted(context, () => start(context));
}

async function start(context: vscode.ExtensionContext): Promise<void> {
    // Create output channel for debugging
    outputChannel = vscode.window.createOutputChannel('SpecKit Companion');
    context.subscriptions.push(outputChannel);
    extensionContext = context;
    setLifecycleOutputChannel(outputChannel);
    context.subscriptions.push(registerTerminalStepTracker(context));
    context.subscriptions.push(watchProjectRoot(outputChannel));

    // Initialize SpecKit detector
    const specKitDetector = SpecKitDetector.getInstance();
    specKitDetector.setOutputChannel(outputChannel);

    // Detect SpecKit CLI and workspace initialization
    const { cliInstalled, workspaceInitialized, constitutionNeedsSetup } = await specKitDetector.detect();
    outputChannel.appendLine(`SpecKit CLI installed: ${cliInstalled}`);
    outputChannel.appendLine(`SpecKit workspace initialized: ${workspaceInitialized}`);
    outputChannel.appendLine(`Constitution needs setup: ${constitutionNeedsSetup}`);

    // Show init suggestion when CLI is installed but workspace is not initialized
    // ONLY if a workspace is actually open (US1 fix - 005-speckit-views-enhancement)
    const hasWorkspace = getProjectRoot() !== undefined;
    // A repository whose projects sit in its folders is offered those in the Specs view instead.
    if (cliInstalled && !workspaceInitialized && hasWorkspace && !specKitDetector.hasNestedProjects) {
        showInitSuggestion(context);
    }

    // Show constitution setup recommendation if needed
    if (workspaceInitialized && constitutionNeedsSetup) {
        showConstitutionSetupSuggestion();
    }

    // Check workspace state
    if (!hasWorkspace) {
        outputChannel.appendLine('WARNING: No workspace folder found!');
    }

    // Prompt for AI provider selection if not configured
    const providerWasConfigured = isProviderConfigured();
    if (!providerWasConfigured) {
        outputChannel.appendLine('[Extension] AI provider not configured, prompting user...');
        const selectedProvider = await promptForProviderSelection();
        if (!selectedProvider) {
            outputChannel.appendLine('[Extension] User cancelled provider selection, extension will not activate');
            vscode.window.showErrorMessage('SpecKit Companion requires an AI provider to be selected to function. Please configure an AI provider in the extension settings.');
            return;
        }
    }

    // Initialize providers and managers
    aiProvider = AIProviderFactory.getProvider(context, outputChannel);
    outputChannel.appendLine(`[Extension] Using AI provider: ${aiProvider.name}`);

    // Anonymous, PII-free telemetry. Gated on both `speckit.telemetry` and VS
    // Code's global telemetry level; fires nothing while the PostHog project key
    // is empty. Construct + register dispose now; the once-per-activation event
    // fires after the settings migration so the beta snapshot reads coerced
    // boolean values, not legacy tri-state strings.
    const telemetryService = new TelemetryService();
    initTelemetry(telemetryService);
    context.subscriptions.push({ dispose: () => telemetryService.dispose() });

    // Migrate the former tri-state beta settings (#259) to booleans before any
    // reader runs. Idempotent and scope-preserving: legacy `'beta'`/`'on'` → true,
    // `'off'` → false. Readers still coerce defensively, so an un-migrated scope or
    // an in-flight read is safe regardless.
    try {
        await migrateBetaTriStateSettings(outputChannel);
    } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        outputChannel.appendLine(`[Extension] Beta-settings migration skipped: ${detail}`);
    }

    // Fold the deprecated notifications.phaseCompletion toggle into the merged
    // notifications.stepComplete before the retired-key cleanup below removes it,
    // so an off preference survives. Idempotent and scope-preserving.
    try {
        await mergeNotificationSettings(outputChannel);
    } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        outputChannel.appendLine(`[Extension] Notification-settings merge skipped: ${detail}`);
    }

    // Drop retired settings (the collapsed spec-driven toggles, the former
    // Companion-workflow beta gate + its legacy keys, and the merged-away
    // phase-completion notification toggle) from settings.json. Activation
    // tolerates them either way; this just keeps users' settings tidy. Wrapped so a
    // bad stored value can never fail activation (the provider-rename lesson).
    try {
        await removeRetiredSettings(outputChannel);
    } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        outputChannel.appendLine(`[Extension] Retired-settings cleanup skipped: ${detail}`);
    }

    void fireActivatedEvent(context);

    // The funnel's once-ever installed rung — distinct from the per-session
    // activated event above. The marker is claimed only after a confirmed send.
    void reportInstalledOnce(context.globalState);

    // No activation prompt for the Companion extension. The activity-bar badge and
    // the pinned CTA row already say it, ambiently and permanently, so a toast on
    // top delivered the same message a third time before the user had done
    // anything. The badge and the row remain.

    // Reload ConfigManager settings on configuration changes (single listener for all consumers)
    const configManager = ConfigManager.getInstance();
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration(ConfigKeys.namespace)) {
                configManager.loadSettings();
            }
        })
    );

    const steeringManager = new SteeringManager(outputChannel);

    const agentManager = new AgentManager(context, outputChannel);
    if (hasWorkspace) {
        await agentManager.initializeBuiltInAgents();
    } else {
        outputChannel.appendLine('[Extension] No workspace open, skipping agent initialization');
    }

    const skillManager = new SkillManager(context, outputChannel);

    // Register tree data providers.
    // Filter state is constructed before the provider so the provider reads the
    // persisted query on first paint; the refresh callback closes over
    // `specExplorer` (declared next), resolved lazily at invocation time.
    const overviewProvider = new OverviewProvider(context);
    const settingsView = vscode.window.createTreeView(Views.settings, { treeDataProvider: overviewProvider });
    let specExplorer!: SpecExplorerProvider;
    const filterState = new SpecsFilterState(context, () => specExplorer.refresh());
    const sortState = new SpecsSortState(context, () => specExplorer.refresh());
    specExplorer = new SpecExplorerProvider(context, outputChannel, filterState, sortState);
    const steeringExplorer = new SteeringExplorerProvider(context);
    const bugsPane = new ProcessPaneProvider(context, bugsPaneConfig, outputChannel);
    const ideasPane = new ProcessPaneProvider(context, ideasPaneConfig, outputChannel);

    // Restore filter/sort from workspace state and sync the matching context
    // keys so title-bar menu visibility matches reality on activation.
    Promise.all([filterState.initialize(), sortState.initialize()]).then(undefined, () => { /* no-op */ });

    // Set managers
    steeringExplorer.setSteeringManager(steeringManager);
    steeringExplorer.setAgentManager(agentManager);
    steeringExplorer.setSkillManager(skillManager);

    const specsTreeView = vscode.window.createTreeView(Views.explorer, {
        treeDataProvider: specExplorer,
        canSelectMany: true,
    });
    specsTreeView.onDidChangeSelection(e => updateSelectionContextKeys(e.selection as any));
    // Funnel rung 2: panel.opened on the panel's first visibility this session
    // (initial-visible check + the visibility event; per-session de-dupe).
    context.subscriptions.push(trackPanelOpened(specsTreeView));

    const ideasView = vscode.window.createTreeView(Views.ideas, { treeDataProvider: ideasPane });
    const syncIdeasDescription = () => {
        const root = getProjectRoot();
        ideasView.description = root ? ideasViewDescription(root) : undefined;
    };
    syncIdeasDescription();
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(e => {
            if (!e.affectsConfiguration(ConfigKeys.assessmentsDirectory)) return;
            syncIdeasDescription();
            ideasPane.refresh();
        }),
    );

    context.subscriptions.push(
        settingsView,
        ...watchRunTerminals(),
        // Command files can go while the view is hidden, and nothing watches every assistant's folder.
        settingsView.onDidChangeVisibility(({ visible }) => { if (visible) { overviewProvider.refreshHealth(); } }),
        specsTreeView,
        vscode.window.registerTreeDataProvider(Views.bugs, bugsPane),
        ideasView,
        vscode.window.registerTreeDataProvider(Views.steering, steeringExplorer)
    );

    // Register Skills refresh command
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.skills.refresh', () => {
            steeringExplorer.refresh();
        })
    );

    // Initialize update checker
    const updateChecker = new UpdateChecker(context, outputChannel);

    // Register all commands
    registerCliCommands(context, specKitDetector);
    registerSpecKitExtensionInstallCommands(context);
    registerSteeringCommands(context, steeringManager, steeringExplorer, outputChannel);
    registerSpecKitCommands(context, specExplorer, outputChannel, specsTreeView, filterState, sortState, () => specViewer.activeSpecDirectory());
    registerProcessCommands(context, { bugs: bugsPane, ideas: ideasPane });
    registerProcessCreateCommands(context, new ProcessCreateProvider(context));
    registerUtilityCommands(context, updateChecker, outputChannel);

    // Spec viewer needs to exist before setupFileWatchers so the .spec-context.json
    // watcher can refresh the open viewer when transitions are appended externally.
    const specViewer = registerSpecViewerCommands(context, outputChannel);

    context.subscriptions.push(registerSpecTerminals(() => {
        specExplorer.refresh();
        void specViewer.refreshOpenPanels();
    }));

    // Set up file watchers
    setupFileWatchers(context, specExplorer, steeringExplorer, specViewer, outputChannel);

    // Set up tasks watcher for phase completion notifications
    setupTasksWatcher(context, outputChannel);

    // Validate custom workflows on activation and register change listener
    validateWorkflowsOnActivation(outputChannel);
    context.subscriptions.push(registerWorkflowConfigChangeListener(context));
    outputChannel.appendLine('Custom workflows validated');

    // Check for updates on startup
    updateChecker.checkForUpdates();
    outputChannel.appendLine('Update check initiated');

    // Register spec editor commands
    registerSpecEditorCommands(context, outputChannel);
    registerPipelineBuildCommands(context, outputChannel);
    registerPipelineBuilderCommands(context, outputChannel);

    // Set up spec viewer file watcher (specViewer was created above before setupFileWatchers)
    setupSpecViewerWatcher(context, specViewer, outputChannel);

    // Listen for provider configuration changes
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(async e => {
            if (e.affectsConfiguration('speckit.aiProvider')) {
                sendTelemetryEvent('provider.selected', { providerId: getConfiguredProviderType() });
                const action = await vscode.window.showInformationMessage(
                    'AI provider changed. Reload window to apply changes.',
                    'Reload Now'
                );
                if (action === 'Reload Now') {
                    vscode.commands.executeCommand('workbench.action.reloadWindow');
                }
            }
            if (
                e.affectsConfiguration('speckit.permissionMode') ||
                e.affectsConfiguration('speckit.aiProvider')
            ) {
                void validatePermissionMode(context);
            }
        })
    );

    if (providerWasConfigured) { void suggestIntegrationProvider(context, outputChannel); }

    // Validate provider/permission combination after activation completes (non-blocking)
    setTimeout(() => { void validatePermissionMode(context); }, 0);

    /** Refreshes the Bugs and Ideas panes, and their open pages, as one project's reports change. */
    const watchProcesses = (root: string): vscode.Disposable[] => {
        const watching: vscode.Disposable[] = [];
        // Bug and idea reports sit outside the spec directories the tree and viewer watchers cover.
        const watchReports = (set: ReportSet<string>, pane: { refresh(): void }, movable = false): void => {
            const refreshPane = trailing(() => pane.refresh(), 150);
            const changed = new Set<string>();
            const refreshOpen = trailing(() => {
                changed.forEach(item => void specViewer.refreshIfDisplaying(item));
                changed.clear();
            }, 300);
            const onChange = (uri: vscode.Uri) => {
                refreshPane.call();
                // A report, an item folder, or the set folder itself; stray files like .DS_Store redraw nothing.
                const setFolder = path.basename(set.dir);
                const name = path.basename(uri.fsPath);
                const isFolderEvent = name === setFolder || name === '.specify' || path.basename(path.dirname(uri.fsPath)) === setFolder;
                // Any other report a bug folder gains, such as evidence.md, redraws its folder.
                const extra = set.id === 'bugs' && (name.endsWith('.md') || name === '.spec-context.json') && path.basename(path.dirname(path.dirname(uri.fsPath))) === setFolder
                    ? path.dirname(uri.fsPath)
                    : undefined;
                const item = reportDirectoryOf(set, uri.fsPath) ?? extra ?? (isFolderEvent ? uri.fsPath : undefined);
                if (item) {
                    changed.add(item);
                    refreshOpen.call();
                }
            };
            const watch = (): vscode.FileSystemWatcher => {
                const folder = set.dir.split(path.sep).join('/');
                const created = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, `{${folder},${folder}/**}`));
                created.onDidCreate(onChange);
                created.onDidChange(onChange);
                created.onDidDelete(onChange);
                return created;
            };
            let watcher = watch();
            watching.push({ dispose: () => watcher.dispose() }, refreshPane, refreshOpen);
            if (movable) {
                watching.push(vscode.workspace.onDidChangeConfiguration(e => {
                    if (!e.affectsConfiguration(ConfigKeys.assessmentsDirectory)) return;
                    watcher.dispose();
                    watcher = watch();
                    void specViewer.refreshOpenPanels();
                }));
            }
        };
        watchReports(BUG_SET, bugsPane);
        watchReports(ideaSetOf(root), ideasPane, true);

        // An install row clears once its extension's folder appears; turning one off or on rewrites the registry.
        const processExtensionsWatcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(root, `.specify/extensions/{.registry,${PROCESS_EXTENSION_IDS.flatMap(id => [id, `${id}/**`]).join(',')}}`)
        );
        const refreshPanes = trailing(() => {
            bugsPane.refresh();
            ideasPane.refresh();
            void specViewer.refreshReportPanels();
        }, 300);
        processExtensionsWatcher.onDidCreate(refreshPanes.call);
        processExtensionsWatcher.onDidChange(refreshPanes.call);
        processExtensionsWatcher.onDidDelete(refreshPanes.call);
        watching.push(processExtensionsWatcher, refreshPanes);

        // A run that stops at a review or moves past it rewrites its state.json.
        const workflowRunsWatcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(root, `${WORKFLOW_RUNS_DIR}/*/state.json`)
        );
        const refreshBugs = trailing(() => {
            bugsPane.refresh();
            void specViewer.refreshReportPanels('bugs');
            void specViewer.refreshOpenPanels();
        }, 300);
        const onRun = (uri: vscode.Uri) => {
            refreshBugs.call();
            void tellFailedRun(root, path.basename(path.dirname(uri.fsPath)));
        };
        workflowRunsWatcher.onDidCreate(onRun);
        workflowRunsWatcher.onDidChange(onRun);
        workflowRunsWatcher.onDidDelete(refreshBugs.call);
        watching.push(workflowRunsWatcher, refreshBugs);
        return watching;
    };

    // On activation, idempotently ensure the standard /speckit.* command family is
    // present. The ensure is add-only — it re-materializes the standard family on a
    // fresh checkout and recovers a project a prior swap left stranded, and it
    // never removes a command set. No-ops when already present.
    {
        // The status bar outlives any one folder; the watchers and the surfaces below are rewired when the
        // workspace gains or loses one, so a folder added to an empty window is not stuck on activation's answer.
        const updateStatusBar = createCompanionUpdateStatusBar(context);
        let wiring: vscode.Disposable[] = [];
        // Any open project counts: Resume works in its row's own project, and Get Companion sits in each one that lacks it.
        const syncInstalledKey = (): void =>
            void setContextKey(CONTEXT_KEYS.companionInstalled, getOpenProjects().some(isCompanionInstalled));
        const restoreAfterInstall = (root: string, gap: CompanionGap): void => {
            if (gap.state === 'missing') return;
            const log = (msg: string): void => outputChannel.appendLine(msg);
            void removeLeftoverPresets(root, { log });
            void rebuildIfLost(root, context.extensionPath, log);
        };
        const wireCompanionSurfaces = (): void => {
            wiring.forEach(d => d.dispose());
            wiring = [];
            const root = getProjectRoot();
            if (!root) {
                // No project to install into: the closed folder's answer must not outlive it.
                updateStatusBar.sync({ state: 'missing' });
                void setContextKey(CONTEXT_KEYS.companionInstalled, false);
                specsTreeView.badge = undefined;
                return;
            }
            // One gap resolution per tick feeds every install/update surface. Pure UI — no child processes, so
            // a setting toggle or a dismissed banner can call it too.
            let retry: ReturnType<typeof setTimeout> | undefined;
            // `undefined` means the tick told us nothing: mid-`--force` the extension dir is briefly gone, and
            // acting on that would flip the badge, shell out at the CLI mid-copy, or record an update as landed
            // before anything had. Every caller waits for the next tick instead.
            const syncCompanionSurfaces = (): CompanionGap | undefined => {
                const { gap, masked } = refreshCompanionGap(root, context.extensionPath);
                if (masked) {
                    clearTimeout(retry);
                    retry = setTimeout(() => { syncCompanionSurfaces(); }, 1000);
                    return undefined;
                }
                clearTimeout(retry);
                const installed = gap.state !== 'missing';
                syncInstalledKey();
                specsTreeView.badge = installed
                    ? undefined
                    : { value: 1, tooltip: 'Install SpecKit Companion' };
                if (!installed) {
                    reportInstallPromptShown('sidebarBadge');
                }
                specExplorer.refresh();
                steeringExplorer.refresh();
                void specViewer.refreshOpenPanels();
                updateStatusBar.sync(gap);
                return gap;
            };
            // The extension landing on disk changes the surfaces and removes any preset an earlier version left installed.
            const onCompanionFilesChanged = (): CompanionGap | undefined => {
                const gap = syncCompanionSurfaces();
                if (gap) restoreAfterInstall(root, gap);
                return gap;
            };
            const activationGap = onCompanionFilesChanged();
            if (activationGap) {
                maybeShowCompanionUpdateNudge(context, activationGap);
                maybeOfferCompanionInstall(context, activationGap, root);
            }
            // Change events only for the two version files: an install writes hundreds of files under `companion/**`.
            const companionRefresh = trailing(() => {
                // A settled, unmasked tick after the directory changed is the only evidence the extension has
                // that a dispatched update ran and what it left behind.
                const gap = onCompanionFilesChanged();
                if (gap) {
                    void noteInstallLanded(context, gap, root);
                }
            }, 150);
            const extDirWatcher = vscode.workspace.createFileSystemWatcher(
                new vscode.RelativePattern(root, '.specify/extensions/companion/**'),
                false,
                true,
                false
            );
            const extVersionWatcher = vscode.workspace.createFileSystemWatcher(
                new vscode.RelativePattern(root, '.specify/extensions/{.registry,companion/extension.yml}')
            );
            for (const watcher of [extDirWatcher, extVersionWatcher]) {
                watcher.onDidCreate(companionRefresh.call);
                watcher.onDidDelete(companionRefresh.call);
                wiring.push(watcher);
            }
            // Only the version watcher reports changes; `extDirWatcher` is created with change events ignored.
            extVersionWatcher.onDidChange(companionRefresh.call);
            // Turning the prompt off must clear the status-bar warning without waiting for a file to change.
            wiring.push(
                vscode.workspace.onDidChangeConfiguration(e => {
                    if (e.affectsConfiguration('speckit.companion.installPrompt')) {
                        syncCompanionSurfaces();
                    }
                }),
                // Skipping a version or closing a banner must clear the status-bar warning at once.
                onDidDismissInstallPrompt(() => syncCompanionSurfaces()),
                companionRefresh,
                { dispose: () => clearTimeout(retry) },
            );

            wiring.push(...watchProcesses(root));

            // Initialising or removing Spec Kit mid-session shows or hides the views gated on the detected key.
            const markerWatcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, '.specify'));
            const redetect = trailing(() => void specKitDetector.detect(), 300);
            markerWatcher.onDidCreate(redetect.call);
            markerWatcher.onDidDelete(redetect.call);
            wiring.push(markerWatcher, redetect);
        };
        wireCompanionSurfaces();

        let otherProjects: vscode.Disposable[] = [];
        const watchOtherProjects = (): void => {
            otherProjects.forEach(d => d.dispose());
            otherProjects = getOpenProjects().filter(root => root !== getProjectRoot()).flatMap(root => {
                refreshCompanionGap(root, context.extensionPath);
                const watcher = vscode.workspace.createFileSystemWatcher(
                    new vscode.RelativePattern(root, '.specify/extensions/{.registry,companion/extension.yml}')
                );
                const refresh = trailing(() => {
                    const { gap, masked } = refreshCompanionGap(root, context.extensionPath);
                    if (!masked) {
                        restoreAfterInstall(root, gap);
                        void noteInstallLanded(context, gap, root);
                    }
                    syncInstalledKey();
                    specExplorer.refresh();
                    void specViewer.refreshOpenPanels();
                }, 150);
                watcher.onDidCreate(refresh.call);
                watcher.onDidChange(refresh.call);
                watcher.onDidDelete(refresh.call);
                return [watcher, refresh, ...watchProcesses(root)];
            });
        };
        watchOtherProjects();
        context.subscriptions.push(
            onDidChangeOpenProjects(() => {
                watchOtherProjects();
                syncInstalledKey();
                specExplorer.refresh();
                bugsPane.refresh();
                ideasPane.refresh();
                steeringExplorer.projectsChanged();
            }),
            { dispose: () => otherProjects.forEach(d => d.dispose()) },
            onDidChangeProjectRoot(() => {
                wireCompanionSurfaces();
                watchOtherProjects();
                void configManager.loadSettings();
                steeringExplorer.rebuildProjectWatchers();
                specExplorer.refresh();
                steeringExplorer.refresh();
                bugsPane.refresh();
                ideasPane.refresh();
                void specViewer.refreshOpenPanels();
                void specKitDetector.detect();
            }),
            { dispose: () => wiring.forEach(d => d.dispose()) },
        );
    }
}

/** Trailing-edge debounce: a burst of calls runs `fn` once, `ms` after the last one. */
function trailing(fn: () => void, ms: number): { call: () => void; dispose: () => void } {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return {
        call: () => {
            if (timer) {
                clearTimeout(timer);
            }
            timer = setTimeout(fn, ms);
        },
        dispose: () => {
            if (timer) {
                clearTimeout(timer);
            }
        },
    };
}

/**
 * Fire the once-per-activation `extension.activated` event: version
 * distribution + spec count + the beta-flag snapshot. All anonymous.
 */
async function fireActivatedEvent(context: vscode.ExtensionContext): Promise<void> {
    let specCount = 0;
    let companionInstalled = false;
    try {
        const root = getProjectRoot();
        if (root) {
            specCount = (await resolveSpecDirectories(root)).length;
            companionInstalled = isCompanionInstalled(root);
        }
    } catch {
        /* spec discovery failure is non-fatal — report 0 */
    }
    sendTelemetryEvent('extension.activated', buildActivatedProperties({
        extensionVersion: String(context.extension.packageJSON.version ?? 'unknown'),
        vscodeVersion: vscode.version,
        // No CLI version detector exists today — the detector only checks presence.
        speckitCliVersion: 'unknown',
        specCount,
        companionInstalled,
    }));
}

/**
 * Show initialization suggestion for SpecKit
 */
async function showInitSuggestion(context: vscode.ExtensionContext): Promise<void> {
    // Check if user dismissed this globally (for all projects)
    const dismissed = context.globalState.get<boolean>(ConfigKeys.globalState.initSuggestionDismissed, false);
    if (dismissed) {
        return;
    }

    const selection = await vscode.window.showInformationMessage(
        'SpecKit CLI detected! Initialize this workspace to start building with specs.',
        'Initialize Now',
        'Learn More',
        "Don't Ask Again"
    );
    if (selection === 'Initialize Now') {
        vscode.commands.executeCommand('speckit.initWorkspace');
    } else if (selection === 'Learn More') {
        vscode.env.openExternal(vscode.Uri.parse('https://github.com/github/spec-kit#-get-started'));
    } else if (selection === "Don't Ask Again") {
        // Save globally so it won't show in any project
        await context.globalState.update(ConfigKeys.globalState.initSuggestionDismissed, true);
    }
}

/**
 * Show constitution setup suggestion
 */
async function showConstitutionSetupSuggestion(): Promise<void> {
    const selection = await vscode.window.showInformationMessage(
        'SpecKit detected! Configure your project principles by running /speckit.constitution',
        'Run Setup',
        'Dismiss'
    );
    if (selection === 'Run Setup') {
        vscode.commands.executeCommand('speckit.constitution');
    }
}

export function deactivate() {
    // All disposables are registered in context.subscriptions and disposed automatically by VS Code
}
