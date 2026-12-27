/**
 * SpecKit Companion - Spec Viewer Provider
 * Provides the spec viewer webview panel for viewing spec documents.
 * Supports multiple panels - one per spec directory.
 */

import { askingTerminal, leftRuns } from "../workflow-runs/runCommands";
import { readSpecRun } from "../workflow-runs/specRuns";
import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { randomUUID } from "crypto";
import { scanDocuments } from "./documentScanner";
import { generateHtml } from "./html";
import { createMessageHandlers } from "./messageHandlers";
import { computeStaleness, isStalenessRelevant } from "./staleness";
import {
  computePanelDerivedState,
  inFlightTask,
  resolveDisplayDocument,
  resolveTabClickDocument,
  resolveSpecStatus,
  type PanelDerivedState,
} from "./panelStateComputer";
import { PanelInstance, PanelRegistry } from "./panelRegistry";
import { getAIProvider } from "../../extension";
import { dispatchRoot, getConfiguredProviderType, elsewhereNote } from "../../ai-providers/aiProvider";
import {
  calculatePhases,
  calculateTaskCompletion,
  calculateWorkflowPhase,
  getPhaseNumber,
  mapStepToTab,
  computeCreatedDate,
  computeLastUpdatedDate,
  getDocTypeLabel,
} from "./phaseCalculation";
import {
  CORE_DOCUMENTS,
  CoreDocumentType,
  DEFAULT_EMPTY_MESSAGE,
  DocumentType,
  EMPTY_STATE_MESSAGES,
  EnhancementButton,
  ExtensionToViewerMessage,
  NavState,
  SpecDocument,
  SpecStatus,
  StalenessMap,
  SpecViewerState,
} from "./types";
import { getDocumentTypeFromPath, getSpecDirectoryFromPath } from "./utils";
import { customCommandButtons, optionalCommandButtonsForTab, tasksStillWritten } from "./optionalCommands";
import { Commands, ConfigKeys, SpecStatuses } from "../../core/constants";
import { getProjectRoot, getProjectRootForPath } from "../../core/projectRoot";
import { readSpecContextSyncSafe } from "../specs/specContextReader";
import { coerceLegacyBoolean } from "../../core/settingsMigration";
import { hasOverview } from "../../core/utils/overviewAvailability";
import type { CustomCommandConfig } from "../../core/types/config";
import { deriveChangeRoot } from "../../core/specDirectoryResolver";
import { resolveSpecDisplayName } from "speckit-viewer/core/specDisplayName";
import { definedIds } from "speckit-viewer/core/definedIds";
import { specTitleOf } from "speckit-viewer/core/specTitle";
import { readSpecContext, SPEC_CONTEXT_FILENAME, SpecContextParseError } from "../specs/specContextReader";
import { writeSpecContext } from "../specs/specContextWriter";
import { synthesizeCustomProgress, stepHasOutput } from "../specs/customWorkflowProgress";
import { makeDefaultGitRunner } from "speckit-viewer/node/git";
import { changedSinceReview } from "speckit-viewer/node/documentReviews";
import { isInOtherCheckout, otherWorktreeTag, projectRootIn, WORKTREES_TIMEOUT_MS } from "../../core/worktrees";
import { deriveStepHistory } from "../specs/stepHistoryDerivation";
import { backfillMinimalContext } from "../specs/specContextBackfill";
import { resetMalformedContext } from "../specs/specContextReset";
import { reconcileAndPersist } from "../specs/specContextReconciler";
import { resolveInstallPrompt, type InstallPrompt } from "../../speckit/specKitExtensionInstall";
import { reportInstallPromptShown, reportSpecOpened } from "../../core/telemetry";
import { openPlanQuestion } from "../specs/planQuestion";
import { deriveViewerState, openQuestionsOf, isStepCompleted, findRunningStep, markMissingTests, markStaleChecks } from "./stateDerivation";
import { FRESHNESS_TIMEOUT_MS, staleCounts } from "speckit-viewer/node/checkFreshness";
import { deriveConvergeResult } from "speckit-viewer/core/convergeResult";
import { bugDirectoryOf } from "speckit-viewer/node/bugs/bugReports";
import { ideaDirectoryOf, ideaPageFile, ideaSetOf } from "../ideas/ideaReports";
import { isCompanionInstalled } from "../settings/companionPresetReconciler";
import { sayMoreActions } from "./sayMore";
import { chainOf, earlierDecisions, lineageFor, resolveSpecLink, roadmapOf } from "../specs/specLineage";
import { isReportPath, reportDirectoryOf, reportDocuments, type ReportSet } from "speckit-viewer/node/reports/reportSet";
import { REPORT_SETS, readReportPanel, specsFromIdea, type ReportSetId } from "./reportPanels";
import { askedElsewhere } from "speckit-viewer/core/reports/asking";
import { drawReport } from "speckit-viewer/core/reports/drawReport";
import { sentAnswersOf } from "../reports/reportAnswers";
import { featureSpecPath } from "../specs/featureSpecPath";
import { noteSpecDispatch, resolveSpecAssistant } from "../specs/specAssistant";
import { getSpecTerminal } from "../specs/specTerminals";
import { StepCompletionNotifier, NotifierContext } from "./stepCompletionNotifier";
import { StepName, STEP_NAMES, Status, ViewerState as CoreViewerState } from "../../core/types/specContext";
import {
  DEFAULT_WORKFLOW,
  getFeatureWorkflow,
  resolveSpecPipeline,
  resolveWorkflow,
} from "../workflows";
import type { FeatureWorkflowContext, WorkflowStepConfig } from "../workflows/types";
import { resolveSpecBranch } from "../specs/specBranch";

function reportSetOfPath(filePath: string): ReportSet<string> | undefined {
  return [REPORT_SETS.bugs, ideaSetOf(getProjectRootForPath(filePath))].find(set => isReportPath(set, filePath));
}

// Re-export utility functions for external use
export {
  getDocumentTypeFromPath,
  getSpecDirectoryFromPath,
  isSpecDocument,
} from "./utils";

// `mapStepHistoryKeys` and `deriveStepBadgesWithAlias` previously lived
// here; they were structurally identical to the helpers in
// `./panelStateComputer.ts` and were extracted there so all
// three render paths (full render, tab click, viewer-state refresh) share
// one implementation.

/**
 * Create a minimal `.spec-context.json` when none exists (FR-011).
 * Marks only what can be verified: workflow, branch, specName, status=draft.
 * Never reads step files to infer completion.
 *
 * On a READ failure (file exists but is mid-write / corrupt / unreadable),
 * returns an in-memory backfill WITHOUT touching disk — clobbering a real
 * file because we couldn't parse it would destroy lifecycle history.
 */
async function ensureSpecContext(
  specDirectory: string,
  workflowName?: string,
  outputChannel?: vscode.OutputChannel,
  onParseError?: (detail: { filePath: string; reason: string }) => void,
): Promise<ReturnType<typeof readSpecContext> extends Promise<infer T> ? T : never> {
  let existing: Awaited<ReturnType<typeof readSpecContext>>;
  try {
    existing = await readSpecContext(specDirectory);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    outputChannel?.appendLine(
      `[SpecViewer] readSpecContext failed for ${specDirectory}: ${msg} — rendering with in-memory backfill, NOT writing.`,
    );
    if (err instanceof SpecContextParseError) {
      onParseError?.({ filePath: err.filePath, reason: err.reason });
    }
    const specName = path.basename(specDirectory);
    return backfillMinimalContext({
      workflow: workflowName || 'speckit-companion',
      specName,
      branch: specName,
    });
  }
  if (existing) return existing;
  const specName = path.basename(specDirectory);
  const ctx = backfillMinimalContext({
    workflow: workflowName || 'speckit-companion',
    specName,
    branch: specName,
  });
  try {
    await writeSpecContext(specDirectory, ctx);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    outputChannel?.appendLine(
      `[SpecViewer] writeSpecContext failed for ${specDirectory}: ${msg}`,
    );
  }
  return ctx;
}

// `PanelInstance` interface and the Map ownership moved to
// `./panelRegistry.ts`. The provider now uses
// `this.panels.get(...)` etc. as methods on the registry rather than
// raw Map operations, and lifecycle behaviour (debounce-timer cleanup
// on delete) lives in the registry.

/**
 * Provides the spec viewer webview panel for viewing spec documents.
 * Supports multiple panels - one per spec directory.
 */
export class SpecViewerProvider {
  /** Per-spec-directory panel instances; debounce-timer cleanup lives in the registry's `delete`. */
  private readonly panels = new PanelRegistry();

  /** Fires VS Code + OS notifications when a dispatched step completes. */
  private readonly stepCompletionNotifier = new StepCompletionNotifier();

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly outputChannel: vscode.OutputChannel,
  ) {}

  /**
   * Read `speckit.viewer.activityPanel` from VS Code settings as a boolean.
   * Defaults to `true` (shown). Tolerates a legacy tri-state string
   * (`'beta'`/`'on'` → `true`, `'off'` → `false`) until the settings migration
   * rewrites it.
   */
  private readActivityPanelEnabled(): boolean {
    const raw = vscode.workspace
      .getConfiguration('speckit.viewer')
      .get<unknown>('activityPanel', true);
    return coerceLegacyBoolean(raw, true);
  }

  /** The banner the Activity panel shows: install, update, or none. Installed, current projects get none. */
  private computeInstallPrompt(specDirectory: string): InstallPrompt | null {
    // The banner renders inside the Activity panel — with it off there is no surface, so don't report a "shown".
    if (!this.readActivityPanelEnabled()) {
      return null;
    }
    const prompt = resolveInstallPrompt(this.context, getProjectRootForPath(specDirectory));
    if (prompt) {
      reportInstallPromptShown(prompt.kind === 'update' ? 'activityUpdate' : 'activity');
    }
    return prompt;
  }

  /**
   * The spec's pipeline, from the one shared resolution the sidebar also uses,
   * so no two surfaces can disagree about which steps exist.
   */
  private async resolveWorkflowSteps(specDir?: string): Promise<WorkflowStepConfig[]> {
    return resolveSpecPipeline(specDir, specDir ? this.computeChangeRoot(specDir) : null);
  }

  /**
   * Compute the change root for a spec directory
   */
  private computeChangeRoot(specDirectory: string): string | null {
    const projectRoot = getProjectRootForPath(specDirectory);
    if (!projectRoot) return null;
    return deriveChangeRoot(specDirectory, projectRoot);
  }

  /**
   * Show the spec viewer with the specified document
   */
  public async show(
    filePath: string,
    opts?: { bug?: boolean; report?: ReportSetId; landing?: boolean },
  ): Promise<void> {
    const reportSet = bugDirectoryOf(filePath)
      ? "bugs"
      : ideaDirectoryOf(filePath)
        ? "ideas"
        : opts?.report ?? (opts?.bug ? "bugs" : undefined);
    if (reportSet) {
      return this.showReport(filePath, reportSet, opts?.landing);
    }
    let specDirectory = getSpecDirectoryFromPath(filePath);
    let documentType = getDocumentTypeFromPath(filePath);

    reportSpecOpened(specDirectory);

    this.outputChannel.appendLine(
      `[SpecViewer] Opening ${documentType} from ${specDirectory}`,
    );

    // Check if panel already exists for this spec
    let existingInstance = this.panels.get(specDirectory);

    // If no exact match, check if this file is a sub-doc of an existing panel
    if (!existingInstance) {
      for (const [panelDir, inst] of this.panels) {
        if (filePath.startsWith(panelDir + path.sep)) {
          // Find the matching related doc by filePath
          const matchingDoc = inst.state.availableDocuments.find(
            d => d.filePath === filePath,
          );
          if (matchingDoc) {
            specDirectory = panelDir;
            documentType = matchingDoc.type;
            existingInstance = inst;
            break;
          }
        }
      }
    }

    if (existingInstance) {
      // Update existing panel and reveal
      existingInstance.state.landing = 'document';
      existingInstance.state.removedDocument = undefined;
      await this.updateContent(specDirectory, documentType);
      existingInstance.panel.reveal(vscode.ViewColumn.One);
      return;
    }

    // Create new panel for this spec
    await this.createPanel(specDirectory, documentType, 'document');
  }

  /**
   * Open a spec as a whole. Rendering regenerates the panel HTML, which resets the
   * webview's shell state, so `showingOverview` re-applies its landing rule.
   */
  public async showSpec(specDirectory: string): Promise<void> {
    reportSpecOpened(specDirectory);
    const existing = this.panels.get(specDirectory);
    if (existing) {
      existing.state.landing = 'overview';
      existing.state.removedDocument = undefined;
      await this.updateContent(specDirectory, existing.state.currentDocument);
      existing.panel.reveal(vscode.ViewColumn.One);
      return;
    }
    await this.createPanel(specDirectory, undefined, 'overview');
  }

  /** One read-only panel per bug or idea, keyed by its folder, showing the clicked report. */
  private readonly awaitingOverview = new Set<string>();

  private async showReport(filePath: string, reportSet: ReportSetId, landing = false): Promise<void> {
    const set = REPORT_SETS[reportSet];
    const directory = reportDirectoryOf(set, filePath) ?? path.dirname(filePath);
    const fileName = path.basename(filePath);
    const clicked = set.kinds.find(kind => fileName === `${kind}.md`) ?? set.kinds[0];
    const documentType = ((landing && readReportPanel(reportSet, directory)?.defaultDocument) || clicked) as DocumentType;

    const existing = this.panels.get(directory);
    if (existing?.state.bug) {
      existing.state.landing = "document";
      await this.updateReportContent(directory, documentType);
      existing.panel.reveal(vscode.ViewColumn.One);
      return;
    }
    await this.createPanel(directory, documentType, "document", { report: reportSet });
  }

  /**
   * Get panel instance for a spec directory
   */
  private getInstance(specDirectory: string): PanelInstance | undefined {
    return this.panels.get(specDirectory);
  }

  /** Re-post state to every open panel. Used when something outside a spec changes what a panel renders (install/update banner). */
  public async refreshOpenPanels(): Promise<void> {
    const dirs: string[] = [];
    this.panels.forEach((instance, dir) => {
      if (!instance.state.bug) dirs.push(dir);
    });
    for (const dir of dirs) {
      await this.refreshContextIfDisplaying(path.join(dir, SPEC_CONTEXT_FILENAME));
    }
  }

  /** Re-render every open bug or idea page, for a change outside its folder (a workflow run, the extension registry). */
  public async refreshReportPanels(reportSet?: string): Promise<void> {
    const keys = [...this.panels]
      .filter(([, inst]) => inst.state.bug && (!reportSet || (inst.state.reportSet ?? "bugs") === reportSet))
      .map(([key]) => key);
    for (const key of keys) {
      const instance = this.panels.get(key);
      if (!instance) continue;
      try {
        await this.updateReportContent(key, instance.state.currentDocument);
      } catch (error) {
        this.outputChannel.appendLine(`[SpecViewer] Report page refresh failed: ${String(error)}`);
      }
    }
  }

  /**
   * Refresh content if currently displaying the specified file
   */
  public async refreshIfDisplaying(filePath: string): Promise<void> {
    const reportSet = reportSetOfPath(filePath);
    if (reportSet) {
      const reportKey = [reportDirectoryOf(reportSet, filePath), path.dirname(filePath), filePath]
        .find(key => key && this.panels.get(key)?.state.bug);
      const keys = reportKey
        ? [reportKey]
        : [...this.panels].filter(([key, inst]) => inst.state.bug && key.startsWith(filePath + path.sep)).map(([key]) => key);
      for (const key of keys) {
        this.outputChannel.appendLine(`[SpecViewer] Refreshing ${reportSet.panelPrefix.toLowerCase()} report due to file change: ${filePath}`);
        await this.updateReportContent(key, (this.awaitingOverview.has(key) && reportSet.overview?.type as DocumentType) || this.panels.get(key)!.state.currentDocument);
      }
      return;
    }
    const root = getProjectRootForPath(filePath);
    if (root && path.basename(filePath) === ".spec-context.json") {
      const source = readSpecContextSyncSafe(path.dirname(filePath))?.source;
      const idea = typeof source === "string" ? path.resolve(root, source.trim()) : undefined;
      const panel = idea && [...this.panels].find(([key, inst]) => inst.state.bug && inst.state.reportSet === "ideas" && path.resolve(key) === idea);
      if (panel) {
        try {
          await this.updateReportContent(panel[0], panel[1].state.currentDocument);
        } catch (error) {
          this.outputChannel.appendLine(`[SpecViewer] Idea page refresh failed: ${String(error)}`);
        }
      }
    }
    const specDirectory = getSpecDirectoryFromPath(filePath);
    const instance = this.panels.get(specDirectory);

    if (!instance) {
      return;
    }

    this.outputChannel.appendLine(
      `[SpecViewer] Refreshing due to file change: ${filePath}`,
    );

    // Auto-navigate to newly created file
    const docType = getDocumentTypeFromPath(filePath);
    const wasNew = !instance.state.availableDocuments.find(
      d => d.type === docType && d.exists,
    );
    // A step's new document opens even when the panel was landed on the Overview.
    if (wasNew && instance.state.availableDocuments.length > 0 && ([CORE_DOCUMENTS.SPEC, CORE_DOCUMENTS.PLAN, CORE_DOCUMENTS.TASKS] as string[]).includes(docType)) {
      instance.state.landing = "document";
    }

    await this.updateContent(
      instance.state.specDirectory,
      wasNew ? docType : instance.state.currentDocument,
    );
  }

  /**
   * Re-read `.spec-context.json` and re-post a COMPLETE `viewerState` +
   * `navState` to the open viewer (markdown untouched). Fires on every
   * `.spec-context.json` change — post-action and external (FR-007). Uses the
   * same shared payload builder as the tab-switch path so the footer never
   * mixes a fresh viewerState with a stale partial navState, but skips
   * document-content and tasks.md reads (neither is used by
   * `viewerStateUpdated`). No-op when no panel is open.
   */
  public async refreshContextIfDisplaying(specContextPath: string): Promise<void> {
    const specDir = path.dirname(specContextPath);
    const instance = this.panels.get(specDir);
    if (!instance || instance.state.bug) return;

    try {
      const built = await this.buildViewerPayload(specDir, instance.state.currentDocument, {
        skipContent: true,
      });
      if (!built) return;
      this.refreshPanelTitle(specDir);
      // Archived or reactivated from the sidebar: the page itself is written as read-only or not.
      if (!!instance.archived !== (built.navState.specStatus === SpecStatuses.ARCHIVED)) {
        await this.updateContent(specDir, instance.state.currentDocument);
        return;
      }
      if (!built.viewerState) return;
      instance.panel.webview.postMessage({
        type: 'viewerStateUpdated',
        viewerState: built.viewerState,
        navState: built.navState,
      });
    } catch (error) {
      this.outputChannel.appendLine(
        `[SpecViewer] refreshContextIfDisplaying failed: ${error}`,
      );
    }
  }

  /** The spec whose page has the focus. One from another worktree is only read here, so no command runs on it. */
  public activeSpecDirectory(): string | undefined {
    for (const [dir, { panel, state }] of this.panels) {
      if (panel.active && !state.bug && !this.isWorktreeSpec(dir)) return dir;
    }
    return undefined;
  }

  /** A slice changed, so the open pages of its parent and of the other slices show its new status. */
  public refreshRoadmap(specDir: string, parent: string): void {
    for (const [dir] of this.panels) {
      if (dir === specDir || path.dirname(dir) !== path.dirname(specDir)) continue;
      if (path.basename(dir) === parent || readSpecContextSyncSafe(dir)?.parent?.trim() === parent) {
        void this.refreshContextIfDisplaying(path.join(dir, SPEC_CONTEXT_FILENAME));
      }
    }
  }

  /**
   * Surface a malformed `.spec-context.json` to the user and offer a one-click
   * reset. Non-blocking: the viewer has already rendered the read-only backfill;
   * dismissing the toast leaves the broken file untouched on disk.
   */
  private async promptResetMalformedContext(
    specDirectory: string,
    workflowName: string,
    detail: { filePath: string; reason: string },
  ): Promise<void> {
    const choice = await vscode.window.showErrorMessage(
      `Spec context is corrupt and could not be read: ${detail.reason} (${detail.filePath}). Reset backs the file up first.`,
      'Reset context',
    );
    if (choice !== 'Reset context') return;
    try {
      const specName = path.basename(specDirectory);
      const backupPath = await resetMalformedContext(
        specDirectory,
        { workflow: workflowName, specName, branch: specName },
        this.outputChannel,
      );
      vscode.window.showInformationMessage(
        `Spec context reset — original backed up to ${path.basename(backupPath)}.`,
      );
      await this.refreshContextIfDisplaying(path.join(specDirectory, SPEC_CONTEXT_FILENAME));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.outputChannel.appendLine(`[SpecViewer] resetMalformedContext failed: ${msg}`);
      vscode.window.showErrorMessage(`Failed to reset spec context: ${msg}`);
    }
  }

  /**
   * Handle file deletion
   */
  public handleFileDeleted(filePath: string): void {
    if (reportSetOfPath(filePath)) {
      void this.refreshIfDisplaying(filePath);
      return;
    }
    const specDirectory = getSpecDirectoryFromPath(filePath);
    const instance = this.panels.get(specDirectory);

    if (!instance) {
      return;
    }

    const documentType = getDocumentTypeFromPath(filePath);

    this.outputChannel.appendLine(`[SpecViewer] File deleted: ${filePath}`);

    // If `.spec-context.json` was the deleted file, invalidate the cached
    // `lastFeatureCtx` so the step-completion notifier doesn't fire on a
    // stale "previous" context when the file is recreated. Without this,
    // a delete-then-recreate sequence could surface a bogus delta.
    if (filePath.endsWith(SPEC_CONTEXT_FILENAME)) {
      instance.lastFeatureCtx = null;
    }

    // If the current document was deleted, show error message
    if (documentType === instance.state.currentDocument) {
      instance.state.removedDocument =
        instance.state.availableDocuments.find(d => d.type === documentType)?.label
        ?? path.basename(filePath);
      this.postMessage(specDirectory, {
        type: "fileDeleted",
        filePath,
      });
    }

    // Refresh documents list
    this.updateContent(
      instance.state.specDirectory,
      instance.state.currentDocument,
    );
  }

  /**
   * The spec folder a panel is keyed by was moved, renamed or deleted. The
   * panel cannot follow it, so it says so instead of rendering a stale rail
   * over an empty document. Fired by the folder watcher; a no-op for paths
   * that are not an open panel or that still exist.
   */
  public handleSpecDirectoryGone(specDirectory: string): void {
    const instance = this.panels.get(specDirectory);
    if (!instance || fs.existsSync(specDirectory)) return;
    this.markSpecMoved(specDirectory);
  }

  /**
   * True once a folder the panel has rendered from stops existing. A folder
   * that was never seen is not "gone" — the panel is still opening it.
   */
  private specDirectoryGone(instance: PanelInstance): boolean {
    if (fs.existsSync(instance.state.specDirectory)) {
      instance.specDirectorySeen = true;
      return false;
    }
    return !!instance.specDirectorySeen;
  }

  private markSpecMoved(specDirectory: string): void {
    const instance = this.panels.get(specDirectory);
    if (!instance) return;
    this.outputChannel.appendLine(`[SpecViewer] Spec folder gone: ${specDirectory}`);
    const kind = instance.state.bug ? REPORT_SETS[instance.state.reportSet ?? "bugs"].panelPrefix : "Spec";
    instance.panel.title = `${kind}: ${instance.state.specName} (moved)`;
    this.postMessage(specDirectory, { type: "specMoved", specDirectory });
  }

  /** The tab names the Overview when that is what the pane shows, else the document. */
  private panelTitle(instance: PanelInstance, docLabel: string | undefined): string {
    const showsOverview = instance.state.landing === "overview" && instance.overviewAvailable !== false;
    const suffix = showsOverview ? "Overview" : docLabel || "Spec";
    return `Spec: ${instance.state.specName} - ${suffix}`;
  }

  private refreshPanelTitle(specDirectory: string): void {
    const instance = this.panels.get(specDirectory);
    if (!instance || instance.state.bug) return;
    const doc = instance.state.availableDocuments.find(d => d.type === instance.state.currentDocument);
    instance.panel.title = this.panelTitle(instance, doc?.label);
  }

  /**
   * Create the webview panel
   */
  private async createPanel(
    specDirectory: string,
    documentType: DocumentType | undefined,
    landing?: 'overview' | 'document',
    mode?: { report?: ReportSetId },
  ): Promise<void> {
    const report = mode?.report;
    const bug = !!report;
    const specName = path.basename(specDirectory);

    const panel = vscode.window.createWebviewPanel(
      "speckit.specViewer",
      `${report ? REPORT_SETS[report].panelPrefix : "Spec"}: ${specName}`,
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        enableFindWidget: true,
        retainContextWhenHidden: false,
        localResourceRoots: [
          vscode.Uri.joinPath(this.context.extensionUri, "apps", "vscode", "webview"),
          vscode.Uri.joinPath(this.context.extensionUri, "dist", "webview"),
        ],
      },
    );

    // Initialize state with defaults
    const initialState: SpecViewerState = {
      specName,
      specDirectory,
      ...(report ? { bug: true, reportSet: report } : {}),
      currentDocument: documentType ?? CORE_DOCUMENTS.SPEC,
      landing,
      availableDocuments: [],
      lastUpdated: Date.now(),
      phases: [],
      currentPhase: 1,
      taskCompletionPercent: 0,
    };

    // Create panel instance
    const instance: PanelInstance = {
      panel,
      state: initialState,
      debounceTimer: undefined,
      firstOpenComplete: false,
    };

    // Store in map
    this.panels.set(specDirectory, instance);

    // Handle disposal
    panel.onDidDispose(() => {
      this.outputChannel.appendLine(
        `[SpecViewer] Panel disposed for ${specDirectory}`,
      );
      if (!bug) {
        this.stepCompletionNotifier.forget(specDirectory);
      }
      this.awaitingOverview.delete(specDirectory);
      // PanelRegistry.delete clears any pending debounceTimer for us.
      this.panels.delete(specDirectory);
    });

    // Setup message handling
    this.setupMessageHandling(specDirectory, bug || this.isWorktreeSpec(specDirectory));

    // Load initial content
    await this.updateContent(specDirectory, documentType);
  }

  /**
   * Setup message handling from webview
   */
  private setupMessageHandling(specDirectory: string, readOnly = false): void {
    const instance = this.panels.get(specDirectory);
    if (!instance) return;

    const messageHandler = createMessageHandlers(specDirectory, {
      readOnly,
      getInstance: dir => this.getInstance(dir),
      updateContent: (dir, docType) => this.updateContent(dir, docType),
      sendContentUpdateMessage: (dir, docType) =>
        this.sendContentUpdateMessage(dir, docType),
      refreshContextIfDisplaying: ctxPath => this.refreshContextIfDisplaying(ctxPath),
      refreshPanelTitle: dir => this.refreshPanelTitle(dir),
      resolveWorkflowSteps: () => this.resolveWorkflowSteps(specDirectory),
      executeInTerminal: async (prompt: string) => {
        const assistant = getConfiguredProviderType();
        const projectRoot = getProjectRootForPath(specDirectory);
        // A bug or idea report folder is not a spec, so only a spec pins the terminal.
        const terminal = reportSetOfPath(specDirectory)
          ? await getAIProvider().executeInTerminal(prompt + elsewhereNote(projectRoot), undefined, { projectRoot })
          : await getAIProvider().executeInTerminal(prompt, undefined, { specDir: specDirectory });
        noteSpecDispatch(specDirectory, terminal, assistant);
        return terminal;
      },
      outputChannel: this.outputChannel,
      context: this.context,
    });

    instance.panel.webview.onDidReceiveMessage(
      messageHandler,
      undefined,
      this.context.subscriptions,
    );
  }

  /** Render one bug or idea report read-only: its reports as the rail, no run record or run machinery. */
  private async updateReportContent(
    bugDirectory: string,
    documentType: DocumentType,
  ): Promise<void> {
    const instance = this.panels.get(bugDirectory);
    if (!instance?.state.bug) return;
    if (this.specDirectoryGone(instance)) {
      this.markSpecMoved(bugDirectory);
      return;
    }

    const reportSet = instance.state.reportSet ?? "bugs";
    const set = REPORT_SETS[reportSet];
    const report = readReportPanel(reportSet, bugDirectory);
    const projectRoot = getProjectRootForPath(bugDirectory);
    const specs = report?.kind === "idea" && projectRoot ? await specsFromIdea(report.folder, projectRoot) : [];
    const documents = reportDocuments(set, bugDirectory);
    // The overview has no file: it exists only when its page could be built.
    for (const d of documents) if (!d.filePath) d.exists = !!report?.page;
    // Switching reports reloads the page, so no id could land on another one.
    for (const d of documents) d.defines = [];
    const reports = documents.filter(d => d.filePath);
    const wanted = documents.find(d => d.type === documentType);
    // The overview has no file, so it can only be shown as a built page.
    const doc = wanted && (wanted.filePath || report?.page) ? wanted : reports[0];
    // A reader sent off the overview because it could not be built goes back once it can.
    if (wanted && doc !== wanted) this.awaitingOverview.add(bugDirectory);
    else this.awaitingOverview.delete(bugDirectory);
    const page = report && doc.type === report.pageDocument ? report.page : undefined;

    let content = "";
    let emptyMessage = "This report has not been created yet.";
    if (doc.exists && doc.filePath) {
      try {
        const texts = await Promise.all(reports.filter(d => d.exists).map(async d => ({
          kind: d.type,
          label: d.label,
          text: await fs.promises.readFile(d.filePath, "utf-8").catch(() => ""),
        })));
        content = drawReport(doc.type, await fs.promises.readFile(doc.filePath, "utf-8"), askedElsewhere(doc.type, texts));
      } catch (error) {
        emptyMessage = `Error reading file: ${error}`;
      }
    }
    // The panel may have closed, or been replaced, while the report was read.
    if (this.panels.get(bugDirectory) !== instance) return;

    const staleness: StalenessMap = {};
    for (const kind of report?.staleDocuments ?? []) {
      staleness[kind as DocumentType] = {
        isStale: true,
        staleReason: "Written for an earlier assessment",
        newerUpstream: "Assessment",
      };
    }

    const title = report?.title ?? path.basename(bugDirectory);
    const badgeText = report?.badge?.toUpperCase() ?? set.fallbackBadge;

    instance.state = {
      ...instance.state,
      specName: title,
      currentDocument: doc.type,
      availableDocuments: documents,
      lastUpdated: Date.now(),
      phases: [],
      currentPhase: 1,
      taskCompletionPercent: 0,
    };
    instance.firstOpenComplete = true;
    instance.panel.title = `${set.panelPrefix}: ${title}`;

    instance.panel.webview.html = generateHtml(
      instance.panel.webview,
      this.context.extensionUri,
      content,
      emptyMessage,
      documents,
      doc.type,
      title,
      [],            // phases — no stepper
      0,             // taskCompletionPercent
      SpecStatuses.ACTIVE,
      [],            // enhancementButtons
      staleness,
      null,          // activeStep
      badgeText,
      null,          // createdDate
      null,          // lastUpdatedDate
      title,         // contextSpecName (header title)
      null,          // branch
      doc.filePath,
      null,          // currentStep
      {},            // stepHistory
      false,         // activity panel off — no run to narrate
      null,          // no install prompt
      true,          // titleFromHeading
      "document",
      undefined,     // removedDocument
      true,          // readOnly
      undefined,     // assistantName
      false,         // hasTerminal
      report?.actions ?? [],
      report ? { kind: report.kind, page, results: report.results, sent: { ...(projectRoot && sentAnswersOf(projectRoot, report.kind, report.slug, set.kinds)), ...instance.state.sentAnswers }, ...(report.badgeTone && { badgeTone: report.badgeTone }), ...(specs.length > 0 && { specs }) } : { kind: reportSet === "ideas" ? "idea" : "bug" },
    );

    this.outputChannel.appendLine(
      `[SpecViewer] Updated ${set.panelPrefix.toLowerCase()} report: ${path.basename(bugDirectory)}/${doc.type}`,
    );
  }

  /**
   * Update content in the panel
   */
  private async updateContent(
    specDirectory: string,
    documentType: DocumentType | undefined,
  ): Promise<void> {
    const instance = this.panels.get(specDirectory);
    if (!instance) return;
    if (instance.state.bug) {
      return this.updateReportContent(specDirectory, documentType ?? instance.state.currentDocument);
    }
    if (this.specDirectoryGone(instance)) {
      this.markSpecMoved(specDirectory);
      return;
    }

    try {
      // Compute change root for two-level layouts
      const changeRoot = this.computeChangeRoot(specDirectory);

      // Scan for available documents using the spec's resolved pipeline steps
      const steps = await this.resolveWorkflowSteps(specDirectory);
      const documents = await scanDocuments(specDirectory, this.outputChannel, steps, changeRoot);
      const specName = path.basename(specDirectory);

      // Single context read: determine spec status + drive stepHistory badges.
      // Tolerate getFeatureWorkflow throws (post-Fix-2 it raises on
      // parse/IO errors instead of silently returning undefined) — a
      // transient read failure must not crash a tab click.
      let featureCtx: FeatureWorkflowContext | undefined;
      try {
        featureCtx = await getFeatureWorkflow(specDirectory, changeRoot);
      } catch (err) {
        this.outputChannel.appendLine(
          `[SpecViewer] getFeatureWorkflow failed for ${specDirectory}: ${err instanceof Error ? err.message : String(err)} — rendering without context.`,
        );
        featureCtx = undefined;
      }
      // First-open only: create the context file if missing. Subsequent
      // tab clicks are strictly read-only — never re-trigger ensureSpecContext
      // because a transient read failure mid-write could otherwise wipe
      // real lifecycle history.
      if (!featureCtx && !instance.firstOpenComplete && !this.isWorktreeSpec(specDirectory)) {
        const workflowName =
          (await resolveWorkflow(specDirectory))?.name ?? DEFAULT_WORKFLOW.name;
        await ensureSpecContext(specDirectory, workflowName, this.outputChannel, detail =>
          void this.promptResetMalformedContext(specDirectory, workflowName, detail),
        );
        try {
          featureCtx = await getFeatureWorkflow(specDirectory, changeRoot);
        } catch {
          featureCtx = undefined;
        }
      }
      instance.firstOpenComplete = true;
      const root = getProjectRootForPath(specDirectory);
      instance.otherWorktree = root ? await otherWorktreeTag(root, specDirectory, makeDefaultGitRunner(WORKTREES_TIMEOUT_MS)) : undefined;

      // Resolve which document to display (cascading fallback)
      const doc = resolveDisplayDocument(documents, documentType);
      if (documents.some(d => d.exists && d.label === instance.state.removedDocument)) {
        instance.state.removedDocument = undefined;
      }

      // Read content + tasks.md (I/O)
      const { content, emptyMessage } = await this.readDocumentContent(doc);
      const tasksContent = await this.readTasksContent(doc, documents, content);
      await this.readDefinedIds(documents);

      // Resolve enhancement buttons (vscode config + workflow defaults)
      const enhancementButtons = this.isWorktreeSpec(specDirectory) ? [] : this.resolveEnhancementButtons(
        doc?.type || CORE_DOCUMENTS.SPEC,
        featureCtx,
      );

      // Pure derivation: stepHistory, phases, status, badges, dates, footer
      const derived = computePanelDerivedState(
        { documents, doc, tasksContent, featureCtx },
        enhancementButtons,
      );

      // Update state (I/O + cache)
      instance.state = {
        ...instance.state,
        specName,
        specDirectory,
        changeRoot,
        currentDocument: doc?.type || CORE_DOCUMENTS.SPEC,
        availableDocuments: documents,
        lastUpdated: Date.now(),
        phases: derived.phases,
        currentPhase: derived.currentPhase,
        taskCompletionPercent: derived.taskCompletionPercent,
        taskCounts: derived.taskCounts,
      };

      const viewerState = await this.readViewerState(specDirectory);
      instance.overviewAvailable = hasOverview(viewerState, this.readActivityPanelEnabled());
      instance.panel.title = this.panelTitle(instance, doc?.label);
      instance.archived = derived.specStatus === SpecStatuses.ARCHIVED;

      // Staleness is I/O (filesystem probes); compute here after derived state.
      const stalenessMap = isStalenessRelevant(featureCtx?.status)
        ? await computeStaleness(documents)
        : {};
      const runInfo = this.deriveRunningStepInfo(derived.derivedStepHistory);

      // Generate and set HTML
      instance.panel.webview.html = generateHtml(
        instance.panel.webview,
        this.context.extensionUri,
        content,
        emptyMessage,
        documents,
        doc?.type || CORE_DOCUMENTS.SPEC,
        specName,
        derived.phases,
        derived.taskCompletionPercent,
        derived.specStatus,
        enhancementButtons,
        stalenessMap,
        runInfo.tab,
        derived.badgeText,
        derived.createdDate,
        derived.lastUpdatedDate,
        resolveSpecDisplayName(featureCtx?.specName, specDirectory),
        resolveSpecBranch(featureCtx) ?? null,
        doc?.filePath ?? null,
        featureCtx?.currentStep ?? doc?.type ?? null,
        derived.stepHistoryByTab,
        this.readActivityPanelEnabled(),
        this.computeInstallPrompt(specDirectory),
        undefined,     // titleFromHeading — default
        instance.state.landing,
        instance.state.removedDocument,
        this.isWorktreeSpec(specDirectory) || instance.archived,
        resolveSpecAssistant(featureCtx),
        getSpecTerminal(specDirectory) !== undefined,
        undefined,     // reportActions — default
        undefined,     // report — default
        derived.taskCounts,
        doc?.type === CORE_DOCUMENTS.SPEC ? tasksContent : undefined,
        await this.readSpecTitle(doc, documents, content),
        viewerState,
        instance.otherWorktree,
        this.reviewChanges(specDirectory, documents),
        this.workflowRun(specDirectory, featureCtx?.status),
      );

      this.outputChannel.appendLine(
        `[SpecViewer] Updated content: ${specName}/${doc?.type || "unknown"}`,
      );
    } catch (error) {
      this.outputChannel.appendLine(
        `[SpecViewer] Error updating content: ${error}`,
      );
      this.postMessage(specDirectory, {
        type: "error",
        message: `Failed to load document: ${error}`,
        recoverable: true,
      });
    }
  }

  /**
   * Resolve enhancement buttons for a document type from the customCommands
   * setting and the built-in optional SpecKit commands. The panel does not
   * read the workflow definition to build these — driving logic lives in the
   * commands, not the panel.
   */
  private resolveEnhancementButtons(
    docType: DocumentType,
    featureCtx?: FeatureWorkflowContext,
  ): EnhancementButton[] {
    const config = vscode.workspace.getConfiguration(ConfigKeys.namespace);
    const rawCommands = config.get<Array<CustomCommandConfig | string>>("customCommands", []);

    const seenCommands = new Set<string>();
    const buttons = customCommandButtons(rawCommands, docType, seenCommands, featureCtx?.currentStep);

    // Append built-in optional SpecKit command buttons for this tab, deduped
    // against the user's custom commands (which take precedence).
    if (tasksStillWritten(featureCtx)) seenCommands.add(Commands.tasksToIssues);
    buttons.push(...optionalCommandButtonsForTab(docType, seenCommands));

    return buttons;
  }

  /**
   * Newest mtime (ms epoch) across the spec's activity files — `.spec-context.json`,
   * `.spec-context.events.jsonl`, and the top-level spec `*.md` files. Used by the
   * run-recovery affordance (#418) to tell whether an in-flight run has gone quiet.
   * Computed on demand at render (no watcher/polling). Returns undefined when
   * nothing readable is found.
   */
  private async computeNewestActivityMs(specDirectory: string): Promise<number | undefined> {
    const candidates: string[] = [
      path.join(specDirectory, ".spec-context.json"),
      path.join(specDirectory, ".spec-context.events.jsonl"),
    ];
    try {
      const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(specDirectory));
      for (const [name, type] of entries) {
        if (type === vscode.FileType.File && name.endsWith(".md")) {
          candidates.push(path.join(specDirectory, name));
        }
      }
    } catch {
      // Directory unreadable — fall back to the two context files below.
    }
    let newest: number | undefined;
    for (const file of candidates) {
      try {
        const stat = await vscode.workspace.fs.stat(vscode.Uri.file(file));
        if (newest === undefined || stat.mtime > newest) newest = stat.mtime;
      } catch {
        // Missing file — skip.
      }
    }
    return newest;
  }

  /** Tab id of the in-flight step (for the active-step indicator), or null when idle. */
  private deriveRunningStepInfo(
    stepHistory: Record<string, { startedAt?: string; completedAt?: string | null }> | undefined,
  ): { tab: string | null } {
    const running = findRunningStep(stepHistory);
    if (!running) {
      return { tab: null };
    }
    return { tab: mapStepToTab(running.step) || running.step };
  }

  /**
   * Read the content of the active document. Returns the file content (or
   * an empty string) plus an `emptyMessage` that's only populated when the
   * doc is missing or unreadable. Centralising this here means
   * `updateContent` and `sendContentUpdateMessage` no longer carry copies
   * of the same try/catch + empty-state ladder.
   */
  private async readDocumentContent(
    doc: SpecDocument | undefined,
  ): Promise<{ content: string; emptyMessage: string }> {
    if (doc?.exists) {
      try {
        const uri = vscode.Uri.file(doc.filePath);
        const data = await vscode.workspace.fs.readFile(uri);
        return { content: Buffer.from(data).toString("utf-8"), emptyMessage: "" };
      } catch (error) {
        this.outputChannel.appendLine(
          `[SpecViewer] Error reading ${doc.filePath}: ${error}`,
        );
        return { content: "", emptyMessage: `Error reading file: ${error}` };
      }
    }
    const emptyMessage =
      doc?.type && doc.type in EMPTY_STATE_MESSAGES
        ? EMPTY_STATE_MESSAGES[doc.type as CoreDocumentType]
        : DEFAULT_EMPTY_MESSAGE;
    return { content: "", emptyMessage };
  }

  /** Tells the page which ids each document defines, so an id chip opens the right one. */
  private async readDefinedIds(documents: SpecDocument[]): Promise<void> {
    await Promise.all(documents.filter(d => d.exists && d.filePath.endsWith(".md")).map(async d => {
      d.defines = definedIds((await this.readDocumentContent(d)).content);
    }));
  }

  /** The spec's own title from its spec document's H1, so the header keeps it on every tab. */
  private async readSpecTitle(
    activeDoc: SpecDocument | undefined,
    documents: SpecDocument[],
    activeContent: string,
  ): Promise<string | null> {
    if (activeDoc?.type === CORE_DOCUMENTS.SPEC) return specTitleOf(activeContent);
    const specDoc = documents.find(d => d.type === CORE_DOCUMENTS.SPEC);
    if (!specDoc?.exists) return null;
    try {
      const data = await vscode.workspace.fs.readFile(vscode.Uri.file(specDoc.filePath));
      return specTitleOf(Buffer.from(data).toString("utf-8"));
    } catch {
      return null;
    }
  }

  /**
   * Read `tasks.md` content for completion-percentage computation. When the
   * active doc IS tasks.md, reuse the already-loaded content rather than
   * hitting disk a second time.
   */
  private async readTasksContent(
    activeDoc: SpecDocument | undefined,
    documents: SpecDocument[],
    activeContent: string,
  ): Promise<string> {
    if (activeDoc?.type === CORE_DOCUMENTS.TASKS) return activeContent;
    const tasksDoc = documents.find(d => d.type === CORE_DOCUMENTS.TASKS);
    if (!tasksDoc || !tasksDoc.exists) return "";
    try {
      const uri = vscode.Uri.file(tasksDoc.filePath);
      const data = await vscode.workspace.fs.readFile(uri);
      return Buffer.from(data).toString("utf-8");
    } catch (error) {
      this.outputChannel.appendLine(
        `[SpecViewer] Error reading tasks.md for completion: ${error}`,
      );
      return "";
    }
  }

  /**
   * Post message to webview
   */
  private postMessage(
    specDirectory: string,
    message: ExtensionToViewerMessage,
  ): void {
    const instance = this.panels.get(specDirectory);
    instance?.panel.webview.postMessage(message);
  }

  /**
   * Send content update via message (no full HTML regeneration)
   * Used for smoother tab switching without page flash
   */
  private async sendContentUpdateMessage(
    specDirectory: string,
    documentType: DocumentType,
  ): Promise<void> {
    const instance = this.panels.get(specDirectory);
    if (!instance) return;
    if (instance.state.bug) {
      return this.updateReportContent(specDirectory, documentType);
    }
    if (this.specDirectoryGone(instance)) {
      this.markSpecMoved(specDirectory);
      return;
    }

    try {
      const built = await this.buildViewerPayload(specDirectory, documentType);
      if (!built) return;
      const { doc, content, navState, viewerState, featureCtx, derived } = built;
      const resolvedType = doc.type;

      // Fire step-complete notifications based on transitions in
      // derivedStepHistory (content-update path only).
      const notifierCtx: NotifierContext | null = derived.derivedStepHistory
        ? { status: featureCtx?.status, stepHistory: derived.derivedStepHistory }
        : null;
      const prevDerived = instance.lastFeatureCtx
        ? deriveStepHistory(
            (instance.lastFeatureCtx.history ?? []) as any,
            instance.lastFeatureCtx.currentStep as StepName | undefined,
            instance.lastFeatureCtx.status as Status | undefined,
          )
        : undefined;
      const prevNotifierCtx: NotifierContext | null = prevDerived
        ? { stepHistory: prevDerived }
        : null;
      this.stepCompletionNotifier.observe(specDirectory, prevNotifierCtx, notifierCtx);
      instance.lastFeatureCtx = featureCtx ?? null;

      instance.state.currentDocument = resolvedType;
      instance.state.taskCompletionPercent = derived.taskCompletionPercent;
      instance.state.taskCounts = derived.taskCounts;
      instance.state.currentPhase = getPhaseNumber(resolvedType);

      instance.panel.title = this.panelTitle(instance, doc.label);

      // Send content via message (no full HTML regeneration)
      const encodedContent = Buffer.from(content).toString("base64");
      this.postMessage(specDirectory, {
        type: "contentUpdated",
        content: encodedContent,
        documentType: resolvedType,
        specName: instance.state.specName,
        navState,
        viewerState,
      });

      this.outputChannel.appendLine(
        `[SpecViewer] Sent content update: ${instance.state.specName}/${resolvedType}`,
      );
    } catch (error) {
      this.outputChannel.appendLine(
        `[SpecViewer] Error sending content update: ${error}`,
      );
    }
  }

  /**
   * Build the COMPLETE webview payload (full `navState` + serialized
   * `viewerState`) for a spec directory + document. Both refresh paths —
   * `sendContentUpdateMessage` (contentUpdated) and `refreshContextIfDisplaying`
   * (viewerStateUpdated) — go through this single builder so their shapes can
   * never drift: the footer reads `viewerState` only, and no footer-affecting
   * message is ever a partial merged onto a stale snapshot (INV-3). Returns
   * `null` when the requested document can't be resolved.
   */
  private async buildViewerPayload(
    specDirectory: string,
    documentType: DocumentType,
    options?: {
      /**
       * When true, skips reading document content and `tasks.md`. Use for `viewerStateUpdated` refreshes
       * triggered by `.spec-context.json` changes: the message doesn't carry
       * `content`, so the extra disk I/O is unnecessary and increases the risk
       * of transient failures. Cached `taskCompletionPercent` and `specStatus`
       * are reused to keep navState self-consistent.
       */
      skipContent?: boolean;
    },
  ): Promise<{
    doc: SpecDocument;
    content: string;
    navState: NavState;
    viewerState: CoreViewerState | undefined;
    featureCtx: FeatureWorkflowContext | undefined;
    derived: PanelDerivedState;
  } | null> {
    const instance = this.panels.get(specDirectory);
    if (!instance) return null;

    // Tab-click resolution: honour the user's pick; only redirect when the
    // chosen core doc doesn't exist but a sub-spec under it does.
    const doc = resolveTabClickDocument(instance.state.availableDocuments, documentType);
    if (!doc) {
      // Returning quietly leaves the previous document on screen, so the click reads as having
      // opened the wrong thing rather than as having failed. That hid a real bug for a long time.
      this.outputChannel.appendLine(`[SpecViewer] Document not found: ${documentType}`);
      void vscode.window.showWarningMessage(`This spec has no document named "${documentType}".`);
      return null;
    }
    const resolvedType = doc.type;

    // Skip document + tasks reads for context-only refreshes (viewerStateUpdated).
    // These refreshes don't send content to the webview, so the I/O is wasted work
    // that adds latency and transient-failure surface area.
    let content = "";
    let tasksContent = "";
    if (!options?.skipContent) {
      ({ content } = await this.readDocumentContent(doc));
      tasksContent = await this.readTasksContent(doc, instance.state.availableDocuments, content);
      await this.readDefinedIds(instance.state.availableDocuments);
    }

    // Tolerate transient read failures so a render pass during a concurrent
    // CLI write degrades gracefully rather than crashing the whole update.
    const changeRoot = instance.state.changeRoot;
    let featureCtx: FeatureWorkflowContext | undefined;
    try {
      featureCtx = await getFeatureWorkflow(specDirectory, changeRoot);
    } catch (err) {
      this.outputChannel.appendLine(
        `[SpecViewer] buildViewerPayload: getFeatureWorkflow failed — ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const enhancementButtons = this.isWorktreeSpec(specDirectory) ? [] : this.resolveEnhancementButtons(resolvedType, featureCtx);

    const newestActivityMs = await this.computeNewestActivityMs(specDirectory);
    const derived = computePanelDerivedState(
      { documents: instance.state.availableDocuments, doc, tasksContent, featureCtx, newestActivityMs, nowMs: Date.now() },
      enhancementButtons,
    );

    // For context-only refreshes, reuse the cached task-completion percent and
    // re-derive specStatus from it so navState stays self-consistent without
    // re-reading tasks.md.
    const effectiveTaskPct = options?.skipContent
      ? instance.state.taskCompletionPercent
      : derived.taskCompletionPercent;
    const effectiveTaskCounts = options?.skipContent
      ? instance.state.taskCounts
      : derived.taskCounts;
    const effectiveSpecStatus = options?.skipContent
      ? resolveSpecStatus(featureCtx, effectiveTaskPct)
      : derived.specStatus;

    const stalenessMap = isStalenessRelevant(featureCtx?.status)
      ? await computeStaleness(instance.state.availableDocuments)
      : {};

    const runInfo = this.deriveRunningStepInfo(derived.derivedStepHistory);

    const navState: NavState = {
      coreDocs: derived.pipelineDocs,
      relatedDocs: derived.relatedDocs,
      currentDoc: resolvedType,
      workflowPhase: derived.workflowPhase,
      taskCompletionPercent: effectiveTaskPct,
      taskCounts: effectiveTaskCounts,
      tasksMarkdown: options?.skipContent || resolvedType !== CORE_DOCUMENTS.SPEC ? undefined : tasksContent,
      isViewingRelatedDoc: derived.isViewingRelatedDoc,
      enhancementButtons,
      stalenessMap,
      specStatus: effectiveSpecStatus,
      currentTask: inFlightTask(featureCtx),
      activeStep: runInfo.tab,
      stepHistory: derived.stepHistoryByTab,
      badgeText: derived.badgeText,
      createdDate: derived.createdDate,
      lastUpdatedDate: derived.lastUpdatedDate,
      specContextName: resolveSpecDisplayName(featureCtx?.specName, specDirectory),
      specTitle: await this.readSpecTitle(
        options?.skipContent ? undefined : doc,
        instance.state.availableDocuments,
        content,
      ),
      branch: resolveSpecBranch(featureCtx) ?? null,
      assistantName: resolveSpecAssistant(featureCtx),
      hasTerminal: getSpecTerminal(specDirectory) !== undefined,
      currentStep: featureCtx?.currentStep ?? resolvedType ?? null,
      filePath: doc?.filePath ?? null,
      docTypeLabel: getDocTypeLabel(featureCtx?.currentStep ?? resolvedType),
      runRecovery: derived.runRecovery,
      activityPanelEnabled: this.readActivityPanelEnabled(),
      // Re-sent on every update like installPrompt: the webview replaces the
      // whole navState, so omitting this would drop a tree click's explicit
      // document request on the first content refresh after it opened.
      landing: instance.state.landing,
      removedDocument: instance.state.removedDocument ?? null,
      otherWorktree: instance.otherWorktree,
      reviewChanges: this.reviewChanges(specDirectory, instance.state.availableDocuments),
      workflowRun: this.workflowRun(specDirectory, featureCtx?.status),
      // Must be re-sent on every update: the webview replaces the whole navState
      // object, so omitting this would make the relocated Activity-panel banner
      // (#255) vanish on the first content/spec-context refresh after load.
      installPrompt: this.computeInstallPrompt(specDirectory),
    };

    const viewerState = await this.readViewerState(specDirectory);
    // A plan that waits for a person is quiet on purpose, so nobody is asked whether it still runs.
    if (viewerState?.planQuestion && navState.runRecovery) navState.runRecovery = { ...navState.runRecovery, show: false };
    instance.overviewAvailable = hasOverview(viewerState, navState.activityPanelEnabled ?? true);

    return { doc, content, navState, viewerState, featureCtx, derived };
  }

  /** The review or failure this spec's workflow run waits at, unless the person went on by hand. */
  private workflowRun(specDirectory: string, status: string | undefined): NavState["workflowRun"] {
    const project = getProjectRootForPath(specDirectory);
    if (!project || status === SpecStatuses.COMPLETED || status === SpecStatuses.ARCHIVED) return undefined;
    const root = projectRootIn(project, specDirectory);
    const run = readSpecRun(root, specDirectory);
    if (!run || leftRuns(this.context).includes(run.runId)) return undefined;
    const { asking, createdAt: _createdAt, verdictInput: _verdictInput, ...view } = run;
    return { ...view, ...(asking && !askingTerminal(root, run) && { elsewhere: true }) };
  }

  /** The spec and plan whose text is not the one a person last reviewed. */
  private reviewChanges(specDirectory: string, documents: SpecDocument[]): NavState["reviewChanges"] {
    const ctx = readSpecContextSyncSafe(specDirectory);
    return Object.fromEntries(documents.flatMap(d => {
      const reviewedAt = d.isCore && d.exists && changedSinceReview(ctx, d.type, d.filePath);
      return reviewedAt ? [[d.type, { reviewedAt }]] : [];
    }));
  }

  /** A spec from another worktree: its run belongs to that window, so this one only shows it. */
  private isWorktreeSpec(specDirectory: string): boolean {
    const root = getProjectRootForPath(specDirectory);
    return !!root && isInOtherCheckout(root, specDirectory);
  }

  /**
   * Derive ViewerState from the canonical .spec-context.json — the footer's
   * sole input. The run-step artifact-ready flag is the only I/O-derived
   * field, injected into the otherwise-pure derivation.
   */
  private async readViewerState(specDirectory: string): Promise<CoreViewerState | undefined> {
    let viewerState: CoreViewerState | undefined;
    try {
      let specCtx = await readSpecContext(specDirectory);
      const worktree = this.isWorktreeSpec(specDirectory);
      if (specCtx) {
        if (!worktree) {
          specCtx = await reconcileAndPersist(specDirectory, specCtx, (m) => this.outputChannel.appendLine(m));
        }
        const wfSteps = await this.resolveWorkflowSteps(specDirectory);
        // Custom workflows whose commands don't emit capture context get their
        // progression reconstructed from the step output files on disk, so the
        // forward button lights up. No-op for built-in / capturing workflows.
        specCtx = synthesizeCustomProgress(specCtx, wfSteps, (s) =>
          stepHasOutput(specDirectory, s, wfSteps)
        );
        const active: StepName = STEP_NAMES.includes(specCtx.currentStep as StepName)
          ? (specCtx.currentStep as StepName)
          : (specCtx.currentStep as StepName) || 'specify';
        // Context-only refreshes skip the tasks.md read, and converge's finish is one of them.
        const converge = Array.isArray(specCtx.convergePasses) && specCtx.convergePasses.length > 0
          ? deriveConvergeResult(specCtx, await fs.promises.readFile(path.join(specDirectory, "tasks.md"), "utf-8").catch(() => ""))
          : undefined;
        const derivedVs = deriveViewerState(specCtx, active, wfSteps, converge);
        derivedVs.openQuestions = openQuestionsOf(
          await fs.promises.readFile(featureSpecPath(specDirectory), "utf-8").catch(() => "")
        );
        derivedVs.planQuestion = openPlanQuestion(specDirectory, specCtx);
        // Coverage is the same shape of enrichment: the derivation cannot open a
        // file, so the table would otherwise present a named test that is not
        // there exactly like one that is.
        {
          const wsRoot = getProjectRootForPath(specDirectory);
          if (wsRoot) {
            derivedVs.coverage = markMissingTests(derivedVs.coverage, rel =>
              fs.existsSync(path.isAbsolute(rel) ? rel : path.join(wsRoot, rel))
            );
          }
        }
        if (derivedVs.source) {
          const wsRoot = getProjectRootForPath(specDirectory);
          derivedVs.sourceIsIdea = Boolean(wsRoot && ideaPageFile(wsRoot, derivedVs.source.trim()));
        }
        try {
          const wsRoot = getProjectRootForPath(specDirectory);
          if (wsRoot) {
            // A worktree's specs link to each other, not to this window's copies.
            const { index, nodes } = await lineageFor(projectRootIn(wsRoot, specDirectory));
            const self = resolveSpecLink(index, specDirectory);
            if (self) {
              derivedVs.specChain = chainOf(nodes, self.path);
              derivedVs.roadmap = roadmapOf(nodes, self.path);
            }
            const earlier = earlierDecisions(index, specDirectory, specCtx);
            if (earlier.length) derivedVs.earlierDecisions = earlier;
          }
        } catch { /* links stay plain text */ }
        {
          const trees = [...new Set((derivedVs.verified ?? []).flatMap(v => (v.source === 'derived' && v.tree ? [v.tree] : [])))];
          const wsRoot = getProjectRootForPath(specDirectory);
          if (trees.length > 0 && wsRoot) {
            try {
              derivedVs.verified = markStaleChecks(derivedVs.verified, await staleCounts(wsRoot, specDirectory, trees, makeDefaultGitRunner(FRESHNESS_TIMEOUT_MS)));
            } catch { /* leave verified unchanged */ }
          }
        }
        viewerState = {
          ...derivedVs,
          footer: worktree ? [] : sayMoreActions(
            // visibleWhen stripped at serialization boundary
            derivedVs.footer.map(({ id, label, scope, tooltip }) => ({ id, label, scope, tooltip })),
            specCtx,
            wfSteps,
            await fs.promises.readFile(path.join(specDirectory, "tasks.md"), "utf-8").catch(() => ""),
            isCompanionInstalled(dispatchRoot(specDirectory) ?? ""),
          ) as CoreViewerState['footer'],
        };
      }
    } catch (error) {
      this.outputChannel.appendLine(`[SpecViewer] deriveViewerState failed: ${error}`);
    }
    return viewerState;
  }
}
