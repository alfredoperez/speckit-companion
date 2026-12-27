/**
 * SpecKit Companion - Message Handlers
 * Handles messages from the webview
 */

import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { dismissInstallPrompt } from "../../speckit/specKitExtensionInstall";
import { formatCommandForProvider, getConfiguredProviderType, dispatchRoot } from "../../ai-providers/aiProvider";
import { sendTelemetryEvent, getSpecTelemetryContext, phaseTelemetryId, reportInstallPromptClicked } from "../../core/telemetry";
import {
  buildLifecyclePrompt,
  buildPrompt,
} from "../../ai-providers/promptBuilder";
import {
  Commands,
  ConfigKeys,
  FooterActionIds,
  SpecStatuses,
} from "../../core/constants";
import { getProjectRoot, getProjectRootForPath } from "../../core/projectRoot";
import { otherCheckoutOf, projectRootIn } from "../../core/worktrees";
import type { CustomCommandConfig } from "../../core/types/config";
import {
  commandMatchesStep,
  normalizeCustomCommand,
  type EnhancementCommand,
} from "./customCommands";
import type { SpecContext, StepName } from "../../core/types/specContext";
import { NotificationUtils } from "../../core/utils/notificationUtils";
import { createDispatcher, DispatcherMap } from "../../core/utils/dispatcher";
import {
  SPEC_CONTEXT_FILENAME,
  readSpecContext,
  readSpecContextSyncSafe,
} from "../specs/specContextReader";
import { updateSpecContext } from "../specs/specContextWriter";
import { planAnswerText } from "speckit-viewer/core/planQuestion";
import { readPlanQuestion, waitsOnPlan } from "../specs/planQuestion";
import { synthesizeCustomProgress, stepHasOutput } from "../specs/customWorkflowProgress";
import { dispatchStep } from "../specs/dispatchStep";
import { watchStepDispatch, type StepDispatchWatch } from "../specs/dispatchFailure";
import { lastEntryIsCompletionFor } from "../specs/historyHelpers";
import {
  completeStep,
  reactivate,
  setStatus,
  startStep,
} from "../specs/stepLifecycle";
import type { WorkflowStepConfig } from "../workflows/types";
import { nextWorkflowStep, workflowStepIndex } from "../workflows/stepSequence";
import { shouldRecordStepStart } from "../workflows";
import { isOptionalCommand } from "./optionalCommands";
import { wordsFor } from "speckit-viewer/core/sayMore";
import {
  addComment as addCommentToCtx,
  buildReviewComment,
  editComment as editCommentInCtx,
  markApplied,
  pendingForDoc,
  removeComment as removeCommentFromCtx,
} from "./reviewComments";
import type { CoreDocumentType } from "./types";
import { readVerifyDoc } from "speckit-viewer/core/markdown/ledger/reviewDocs";
import { applyVerifyResult, failedStepsPrompt, recordHandChecks } from "speckit-viewer/core/verifySteps";
import { keptDecisionText, pickDecisionText, recordDecision, reviewRowComment, setReviewRowComment } from "./docReviewWrites";
import { isFeatureSpecFile, stepDocType } from "../specs/featureSpecPath";
import { isSpecDocument } from "./utils";
import { REPORT_SETS, readReportPanel } from "./reportPanels";
import { commandForAction, ideaSpecDescription, repeatsFromFolder } from "../processes/processActions";
import { reportFile } from "../reports/reportSet";
import { ideaPageFile } from "../ideas/ideaReports";
import { lineageFor, resolveSpecLink, roadmapOf } from "../specs/specLineage";
import { nextSlice } from "speckit-viewer/core/specChain";
import { recordReview } from "speckit-viewer/node/documentReviews";
import type { ReviewedDoc } from "speckit-viewer/contract";
import type { BugStory, IdeaDecision } from "../reports/reportPageModel";
import { readBugReport } from "../bugs/bugReports";
import { answerReviewGate, coerceGateVerdict } from "../bugs/engineGate";
import { answerRun, leaveRun } from "../workflow-runs/runCommands";
import { questionKey } from "../reports/asking";
import { clarificationsIn } from "../reports/clarifications";
import { buildAnswerPrompt, stageReportAnswer } from "../reports/reportAnswers";
import type { ReviewComment, ReviewCommentDoc } from "../../core/types/specContext";
import {
  DocumentType,
  isReviewField,
  reviewDecisionId,
  reviewedDocOf,
  SpecViewerState,
  ViewerToExtensionMessage,
} from "./types";

/**
 * Interface for message handler dependencies
 */
export interface MessageHandlerDependencies {
  getInstance: (
    specDirectory: string,
  ) =>
    | { state: SpecViewerState; debounceTimer: NodeJS.Timeout | undefined; panel?: { viewColumn?: vscode.ViewColumn } }
    | undefined;
  updateContent: (
    specDirectory: string,
    documentType: DocumentType,
  ) => Promise<void>;
  sendContentUpdateMessage: (
    specDirectory: string,
    documentType: DocumentType,
  ) => Promise<void>;
  refreshContextIfDisplaying: (specContextPath: string) => Promise<void>;
  /** Re-derive the editor tab title from the instance's landing and document. */
  refreshPanelTitle: (specDirectory: string) => void;
  resolveWorkflowSteps: () => Promise<WorkflowStepConfig[]>;
  executeInTerminal: (prompt: string) => Promise<vscode.Terminal | undefined | void>;
  outputChannel: vscode.OutputChannel;
  context: vscode.ExtensionContext;
  /** Fixed when the panel opens: a read-only panel accepts only the messages that read. */
  readOnly?: boolean;
}

/**
 * The handler map is built on top of the generic `createDispatcher` utility
 * in `core/utils/dispatcher.ts` — same pattern (exhaustive `{ [K in U['type']]: Handler<K> }`
 * over a discriminated union), just lifted so workflow-editor and future
 * webview surfaces can reuse it without re-deriving the type plumbing.
 */

/**
 * Footer-action sub-dispatch. Same shape as the top-level map: every
 * `FooterActionIds.*` either maps to a handler or it's an unknown id.
 */
const FOOTER_ACTION_HANDLERS: Record<
  string,
  (specDirectory: string, deps: MessageHandlerDependencies, words?: string) => Promise<void>
> = {
  [FooterActionIds.ARCHIVE]: (dir, deps) => handleLifecycleAction(dir, SpecStatuses.ARCHIVED, deps),
  [FooterActionIds.REACTIVATE]: (dir, deps) => handleLifecycleAction(dir, SpecStatuses.ACTIVE, deps),
  [FooterActionIds.COMPLETE]: (dir, deps) => handleLifecycleAction(dir, SpecStatuses.COMPLETED, deps),
  [FooterActionIds.REGENERATE]: (dir, deps, words) => handleRegenerate(dir, deps, words),
  [FooterActionIds.APPROVE]: (dir, deps, words) => handleApprove(dir, deps, words),
  [FooterActionIds.START]: (dir, deps, words) => handleApprove(dir, deps, words),
  [FooterActionIds.CONVERGE]: async (dir, deps) => {
    await vscode.commands.executeCommand(Commands.converge, dir);
  },
  [FooterActionIds.IMPLEMENT_GAPS]: (dir, deps, words) => handleImplementGaps(dir, deps, words),
  [FooterActionIds.AMEND]: (dir, deps, words) => handleAmend(dir, deps, words),
  [FooterActionIds.OPEN_TASKS]: (dir, deps) => handleSwitchDocument(dir, "tasks", deps),
  [FooterActionIds.OPEN_SLICE]: (dir) => handleOpenSlice(dir),
};

/**
 * Build the per-message dispatch map for a panel. Each entry is a thin
 * adapter that unpacks the typed message payload and invokes the handler.
 * Adding a new message type fails the build until an adapter is added —
 * that's the whole point of `DispatcherMap`'s indexed-access type.
 */
/** Workspace-relative spec path for a synthetic tree-command item (falls back to the abs path). */
function toWorkspaceRelativeSpecPath(specDirectory: string): string {
  const root = getProjectRoot();
  return root ? path.relative(root, specDirectory) : specDirectory;
}

function buildHandlerMap(): DispatcherMap<ViewerToExtensionMessage, [string, MessageHandlerDependencies]> {
  return {
    switchDocument: (msg, dir, deps) => handleSwitchDocument(dir, msg.documentType, deps),
    editDocument: (_msg, dir, deps) => handleEditDocument(dir, deps),
    editSource: (_msg, dir, deps) => handleEditDocument(dir, deps),
    refreshContent: (_msg, dir, deps) => handleRefresh(dir, deps),
    ready: async (_msg, dir, deps) => {
      deps.outputChannel.appendLine("[SpecViewer] Webview ready");
      // Push viewerState (incl. transitions) — initial HTML hydrates navState
      // and markdown, but viewerState only flows via message.
      await deps.refreshContextIfDisplaying(path.join(dir, SPEC_CONTEXT_FILENAME));
    },
    stepperClick: (msg, dir, deps) => handleStepperClick(dir, msg.phase, deps),
    regenerate: (_msg, dir, deps) => handleRegenerate(dir, deps),
    approve: (_msg, dir, deps) => handleApprove(dir, deps),
    clarify: (msg, dir, deps) => handleClarify(dir, deps, msg.command),
    refineLine: (msg, dir, deps) => handleRefineLine(dir, msg.lineNum, msg.content, msg.instruction, deps),
    editLine: (msg, dir, deps) => handleEditLine(dir, msg.lineNum, msg.newText, deps),
    removeLine: (msg, dir, deps) => handleRemoveLine(dir, msg.lineNum, deps),
    toggleCheckbox: (msg, dir, deps) => handleToggleCheckbox(dir, msg.lineNum, msg.checked, deps),
    addComment: (msg, dir, deps) =>
      handleAddComment(dir, msg.id, msg.doc, msg.lineNum, msg.lineContent, msg.comment, deps),
    removeComment: (msg, dir, deps) => handleRemoveComment(dir, msg.id, deps),
    editComment: (msg, dir, deps) => handleEditComment(dir, msg.id, msg.comment, deps),
    runDocRefinement: (msg, dir, deps) => dispatchDocRefinement(dir, msg.doc, deps, msg.ids),
    markReviewed: (_msg, dir, deps) => saveReview(dir, deps.getInstance(dir)?.state.currentDocument, "whole", deps),
    completeSpec: (_msg, dir, deps) => handleLifecycleAction(dir, SpecStatuses.COMPLETED, deps),
    archiveSpec: (_msg, dir, deps) => handleLifecycleAction(dir, SpecStatuses.ARCHIVED, deps),
    reactivateSpec: (_msg, dir, deps) => handleLifecycleAction(dir, SpecStatuses.ACTIVE, deps),
    // Run-recovery affordance (#418). Both reuse the existing tree commands via a
    // synthetic { specPath } item — resume carries its own install-missing fallback,
    // and setStatus opens the force-status picker (user-driven; never automatic).
    resumeRun: async (_msg, dir, _deps) => {
      await vscode.commands.executeCommand('speckit.specs.resume', { specPath: toWorkspaceRelativeSpecPath(dir) });
    },
    setStatus: async (_msg, dir, _deps) => {
      await vscode.commands.executeCommand('speckit.specs.setStatus', { specPath: toWorkspaceRelativeSpecPath(dir) });
    },
    showTerminal: async (_msg, dir) => {
      await vscode.commands.executeCommand(Commands.specsShowTerminal, dir);
    },
    overviewChosen: async (_msg, dir, deps) => {
      const instance = deps.getInstance(dir);
      if (!instance) return;
      instance.state.landing = 'overview';
      instance.state.removedDocument = undefined;
      deps.refreshPanelTitle(dir);
    },
    reportAction: (msg, dir, deps) => handleReportAction(dir, msg.id, deps),
    reportAnswer: (msg, dir, deps) => handleReportAnswer(dir, msg, deps),
    workflowRunAction: async (msg, dir, deps) => {
      const root = getProjectRootForPath(dir);
      if (!root) return;
      if (msg.leave) await leaveRun(deps.context, msg.runId);
      else await answerRun(projectRootIn(root, dir), dir, msg);
      await deps.refreshContextIfDisplaying(path.join(dir, SPEC_CONTEXT_FILENAME));
    },
    openFile: (msg, dir, deps) => handleOpenFile(dir, msg.filename, deps, validLine(msg.line)),
    openIdea: (msg, dir) => handleOpenIdea(dir, msg.folder),
    openSpecFolder: (msg, dir) => handleOpenSpecFolder(dir, msg.folder),
    webviewError: async (msg, _dir, deps) => {
      deps.outputChannel.appendLine(
        `[SpecViewer] Webview error (${msg.source}): ${msg.message}` +
          (msg.stack ? `\n${msg.stack}` : ""),
      );
    },
    footerAction: async (msg, dir, deps) => {
      const fn = FOOTER_ACTION_HANDLERS[msg.id];
      if (fn) await fn(dir, deps, wordsFor(msg.guidance, msg.part));
      else deps.outputChannel.appendLine(`[SpecViewer] Unknown footerAction id: ${msg.id}`);
    },
    installSpecKitExtension: async (msg, dir, _deps) => {
      reportInstallPromptClicked(msg.prompt?.kind === 'update' ? 'activityUpdate' : 'activity');
      // The install runs in a terminal; the banner changes when the files land, which the watcher reports.
      await vscode.commands.executeCommand('speckit.companion.installSpecKitExtension', getProjectRootForPath(dir));
    },
    openReadme: async (_msg, _dir, _deps) => {
      await vscode.commands.executeCommand('speckit.companion.openReadme');
    },
    dismissInstallBanner: async (msg, dir, deps) => {
      await dismissInstallPrompt(deps.context, msg.prompt);
      await handleRefresh(dir, deps);
    },
    reviewChoice: (msg, dir, deps) => handleReviewChoice(dir, msg, deps),
    pickOption: (msg, dir, deps) => handlePickOption(dir, msg, deps),
    answerPlan: (msg, dir, deps) => handleAnswerPlan(dir, msg, deps),
    verifyResult: (msg, dir, deps) => handleVerifyResult(dir, msg, deps),
    fixFailedSteps: (_msg, dir, deps) => handleFixFailedSteps(dir, deps),
  };
}

/** The only messages a read-only bug or idea panel may act on. Every write is dropped, and the two dispatches allowed, `reportAction` and `reportAnswer`, re-check what they were sent against the item's files. */
const READING_MESSAGES: ReadonlySet<ViewerToExtensionMessage["type"]> = new Set<ViewerToExtensionMessage["type"]>([
  "ready",
  "switchDocument",
  "stepperClick",
  "refreshContent",
  "openFile",
  "editSource",
  "webviewError",
  "reportAction",
  "reportAnswer",
]);

/** A spec from another worktree also takes the messages that only move around the page, open something in this project, answer the install banner, or answer its run, whose files are read again first. */
const WORKTREE_SPEC_MESSAGES: ReadonlySet<ViewerToExtensionMessage["type"]> = new Set<ViewerToExtensionMessage["type"]>([
  "overviewChosen",
  "openIdea",
  "openSpecFolder",
  "workflowRunAction",
  "installSpecKitExtension",
  "openReadme",
  "dismissInstallBanner",
]);

/** An archived spec changes nothing, so it takes the messages a read-only page takes and the ones that open it again. */
function archivedTakes(message: ViewerToExtensionMessage): boolean {
  if (message.type === "footerAction") return message.id === FooterActionIds.REACTIVATE;
  return READING_MESSAGES.has(message.type) || WORKTREE_SPEC_MESSAGES.has(message.type)
    || message.type === "reactivateSpec" || message.type === "setStatus" || message.type === "editDocument" || message.type === "showTerminal";
}

/**
 * Create message handlers for a spec directory.
 *
 * The previous implementation was a 140-line switch ladder with manual
 * field extraction at every case. It's now a typed dispatch map (see
 * `buildHandlerMap`) — TypeScript verifies exhaustiveness at compile time
 * and a single 3-line dispatcher routes every variant to its adapter.
 */
export function createMessageHandlers(
  specDirectory: string,
  deps: MessageHandlerDependencies,
) {
  const dispatch = createDispatcher(buildHandlerMap(), {
    onUnhandled: (msg) => {
      // Version-skewed webview (e.g. mid install-local hot-swap) sent a
      // type this extension build doesn't know. Log and drop — silently
      // matches the pre-dispatcher switch ladder's default-fall-through.
      deps.outputChannel.appendLine(
        `[SpecViewer] Unhandled message type: ${(msg as { type: string }).type} — dropped`,
      );
    },
  });
  return async (message: ViewerToExtensionMessage) => {
    deps.outputChannel.appendLine(`[SpecViewer] Received message: ${message.type}`);
    const report = deps.getInstance(specDirectory)?.state.bug;
    const readOnly = deps.readOnly || report;
    const allowed = READING_MESSAGES.has(message.type) || (!report && WORKTREE_SPEC_MESSAGES.has(message.type));
    if (readOnly && !allowed) {
      deps.outputChannel.appendLine(`[SpecViewer] ${report ? 'Report' : 'Spec'} is read-only: ${message.type} dropped`);
      return;
    }
    // Read from the record, since the sidebar can archive a spec while its page is open.
    if (!report && !archivedTakes(message) && readSpecContextSyncSafe(specDirectory)?.status === SpecStatuses.ARCHIVED) {
      deps.outputChannel.appendLine(`[SpecViewer] Spec is archived: ${message.type} dropped`);
      return;
    }
    await dispatch(message, specDirectory, deps);
  };
}

/**
 * Handle document switch request
 */
async function handleSwitchDocument(
  specDirectory: string,
  documentType: DocumentType,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;
  // Recorded here, not echoed back by the webview: the next nav state resets
  // the webview's own choice, so an unrecorded pick snaps back to the Overview.
  instance.state.landing = "document";
  instance.state.removedDocument = undefined;

  // Debounce rapid clicks
  if (instance.debounceTimer) {
    clearTimeout(instance.debounceTimer);
  }

  instance.debounceTimer = setTimeout(async () => {
    // Use message-based update for smoother transition (no page flash)
    await deps.sendContentUpdateMessage(specDirectory, documentType);
  }, 50);
}

/**
 * Handle edit document request
 */
async function handleEditDocument(
  specDirectory: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  const currentDoc = instance.state.availableDocuments.find(
    (d) => d.type === instance.state.currentDocument,
  );

  if (!currentDoc || !currentDoc.exists || !currentDoc.filePath) {
    vscode.window.showWarningMessage("Cannot edit: document not found");
    return;
  }

  try {
    const doc = await vscode.workspace.openTextDocument(currentDoc.filePath);
    await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
    deps.outputChannel.appendLine(
      `[SpecViewer] Opened for editing: ${currentDoc.filePath}`,
    );
  } catch (error) {
    deps.outputChannel.appendLine(
      `[SpecViewer] Error opening document: ${error}`,
    );
    vscode.window.showErrorMessage(`Failed to open document: ${error}`);
  }
}

/**
 * Handle refresh request
 */
async function handleRefresh(
  specDirectory: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;
  await deps.updateContent(
    instance.state.specDirectory,
    instance.state.currentDocument,
  );
}

/**
 * Handle stepper click - navigate to phase document
 */
async function handleStepperClick(
  specDirectory: string,
  phase: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  if (phase === "done") return; // Done is not clickable

  const instance = deps.getInstance(specDirectory);
  if (instance) {
    instance.state.landing = "document";
    instance.state.removedDocument = undefined;
  }

  // Message-based update, like the artifact chips: a full HTML regeneration
  // would reload the webview and wipe its in-memory shell state (the
  // Overview/document selection), so picking a pipeline document from the
  // Overview would snap straight back to the Overview.
  await deps.sendContentUpdateMessage(specDirectory, phase);
}

/**
 * Handle regenerate request
 */
async function handleRegenerate(
  specDirectory: string,
  deps: MessageHandlerDependencies,
  words?: string,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  // Regenerate targets the spec's actual current step, not the viewed
  // tab. Clicking regenerate while on a child doc (data-model.md,
  // research.md) would otherwise no-op or write a start entry for the
  // wrong step.
  const ctx = readSpecContextSyncSafe(specDirectory);
  const targetStepName = ctx?.currentStep;
  const steps = await deps.resolveWorkflowSteps();
  const stepDef = targetStepName
    ? steps.find((s) => s.name === targetStepName)
    : undefined;

  if (stepDef && targetStepName) {
    const watch = watchStepDispatch({ specDir: specDirectory, step: targetStepName, label: stepDef.label, outputChannel: deps.outputChannel });
    if (shouldRecordStepStart(steps, targetStepName)) {
      await startStep(specDirectory, targetStepName, "extension");
    }
    watch.started();
    await deps.updateContent(specDirectory, instance.state.currentDocument);
    await executeStepInTerminal(stepDef, specDirectory, deps, watch, words);
  }
}

/** Build the tasks converge added: dispatches the implement step, whatever step is current. */
async function handleImplementGaps(
  specDirectory: string,
  deps: MessageHandlerDependencies,
  words?: string,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;
  const steps = await deps.resolveWorkflowSteps();
  const stepDef = steps.find((s) => s.name === "implement");
  if (!stepDef) {
    deps.outputChannel.appendLine("[implement-gaps] No implement step in the workflow, nothing dispatched");
    return;
  }
  const watch = watchStepDispatch({ specDir: specDirectory, step: stepDef.name, label: stepDef.label, outputChannel: deps.outputChannel });
  if (shouldRecordStepStart(steps, stepDef.name)) {
    await startStep(specDirectory, stepDef.name as StepName, "extension");
  }
  watch.started();
  await deps.updateContent(specDirectory, instance.state.currentDocument);
  await executeStepInTerminal(stepDef, specDirectory, deps, watch, words);
}

/** Send the change to the amend command, which records it and plans again when it must. */
async function handleAmend(
  specDirectory: string,
  deps: MessageHandlerDependencies,
  words?: string,
): Promise<void> {
  if (!words) return;
  const command = formatCommandForProvider("speckit.companion.amend", undefined, dispatchRoot(specDirectory));
  await deps.executeInTerminal(`/${command} ${deps.getInstance(specDirectory)?.state.changeRoot || specDirectory}${words}`);
}

/**
 * Handle approve request - generate next phase or implement tasks
 */
async function handleApprove(
  specDirectory: string,
  deps: MessageHandlerDependencies,
  words?: string,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  const steps = await deps.resolveWorkflowSteps();

  // Custom workflows don't emit capture context, so ctx.currentStep can lag the
  // files their commands produced. Reconstruct the real position from the step output
  // files so Approve dispatches the correct next command (no-op otherwise).
  const ctx = synthesizeCustomProgress(
    readSpecContextSyncSafe(specDirectory),
    steps,
    (s) => stepHasOutput(specDirectory, s, steps),
  );

  // Dispatch routes off ctx.currentStep so a past stepper tab can't
  // misdirect the action; fall back to the displayed document's step. The
  // walk uses the FULL ordered step list — the same traversal the footer
  // label uses (getApproveLabel) — so action-only steps between document
  // steps are dispatched in workflow order, never skipped or reordered.
  let currentName: string | undefined = ctx?.currentStep;
  if (workflowStepIndex(steps, currentName) < 0) {
    const docType = instance.state.currentDocument;
    const relatedDoc = instance.state.availableDocuments.find(
      (d) => d.type === docType && d.category === "related",
    );
    const stepOf = (tab?: string) => steps?.find((s) => stepDocType(s) === tab)?.name;
    currentName = stepOf(docType) ?? stepOf(relatedDoc?.parentStep);
  }

  const nextStep = nextWorkflowStep(steps, currentName);
  // While the plan asks something the command goes out, and the run stays where it is.
  const held = !!nextStep && waitsOnPlan(specDirectory, nextStep.name);

  const targetStep = ctx?.currentStep;
  if (!held && targetStep && shouldRecordStepStart(steps, targetStep)) {
    const alreadyComplete = lastEntryIsCompletionFor(
      ctx?.history ?? [],
      targetStep,
    );
    if (!alreadyComplete) {
      await completeStep(specDirectory, targetStep, "extension");
    }
  }

  if (nextStep) {
    if (!held) await saveReview(specDirectory, currentName, "whole", deps);
    const watch = watchStepDispatch({
      specDir: specDirectory,
      step: nextStep.name,
      label: nextStep.label,
      fromStep: currentName,
      outputChannel: deps.outputChannel,
    });
    if (shouldRecordStepStart(steps, nextStep.name)) {
      await startStep(specDirectory, nextStep.name as StepName, "extension");
    }
    watch.started();
    await deps.updateContent(specDirectory, instance.state.currentDocument);
    await executeStepInTerminal(nextStep, specDirectory, deps, watch, words);
  } else {
    deps.outputChannel.appendLine(
      `[approve] No next step after '${currentName ?? "unknown"}' — nothing dispatched`,
    );
  }
}

/**
 * Execute a workflow step command in a VS Code terminal.
 * Uses changeRoot (if available) as the path argument so commands receive
 * the change root, not the nested spec dir.
 */
async function executeStepInTerminal(
  step: WorkflowStepConfig,
  specDirectory: string,
  deps: MessageHandlerDependencies,
  watch: StepDispatchWatch,
  refinementContext?: string,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  const targetPath = instance?.state.changeRoot || specDirectory;
  await watch.run(() => dispatchStep(
    {
      baseCommand: step.command,
      step: step.name,
      targetPath,
      specDirectory,
      promptSpecDir: specDirectory,
      refinementContext,
    },
    {
      outputChannel: deps.outputChannel,
      logPrefix: 'SpecViewer',
      run: prompt => deps.executeInTerminal(prompt),
    },
  ));
}

/**
 * Handle lifecycle action (complete or archive a spec)
 */
async function handleLifecycleAction(
  specDirectory: string,
  status:
    | typeof SpecStatuses.COMPLETED
    | typeof SpecStatuses.ARCHIVED
    | typeof SpecStatuses.ACTIVE,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  const label = status === SpecStatuses.ACTIVE ? "reactivated" : status;
  deps.outputChannel.appendLine(
    `[SpecViewer] Setting spec status to ${status}: ${specDirectory}`,
  );

  if (status === SpecStatuses.ACTIVE) {
    await reactivate(specDirectory);
  } else {
    await setStatus(specDirectory, status as "completed" | "archived");
  }
  await vscode.commands.executeCommand("speckit.refresh");
  await deps.updateContent(specDirectory, instance.state.currentDocument);

  NotificationUtils.showAutoDismissNotification(
    `Spec "${instance.state.specName}" marked as ${label}`,
  );
}

function customCommandsFromConfig(): EnhancementCommand[] {
  const config = vscode.workspace.getConfiguration(ConfigKeys.namespace);
  const raw = config.get<Array<CustomCommandConfig | string>>("customCommands", []);
  return raw
    .map(normalizeCustomCommand)
    .filter((c): c is EnhancementCommand => !!c);
}

/**
 * Whether a candidate matches this dispatch. A clicked button names its command
 * exactly; an implicit request ("run the command for where I am") matches by
 * step through the same rule the buttons were rendered with.
 */
function matchesCommand(
  candidate: EnhancementCommand,
  buttonCommand: string | undefined,
  docType: string,
  currentStep?: string,
): boolean {
  if (buttonCommand) return candidate.command === buttonCommand;
  return commandMatchesStep(candidate.step, docType, currentStep);
}

async function dispatchEnhancement(
  command: EnhancementCommand,
  source: "enhancement" | "workflow",
  targetPath: string,
  specDirectory: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const label = command.title || command.name || "Enhancement";
  const rawPrompt = `${command.command} "${targetPath}"`;
  const isMultiStep = command.command.includes(":auto");
  const prompt = isMultiStep ? buildLifecyclePrompt(rawPrompt, specDirectory) : rawPrompt;
  deps.outputChannel.appendLine(
    `[SpecViewer] Executing ${source} command "${label}": ${rawPrompt}`,
  );
  await deps.executeInTerminal(prompt);
}

async function handleClarify(
  specDirectory: string,
  deps: MessageHandlerDependencies,
  buttonCommand?: string,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  const docType = instance.state.currentDocument;
  const targetPath = instance.state.changeRoot || specDirectory;
  const currentStep = readSpecContextSyncSafe(specDirectory)?.currentStep;

  // Source 1: custom commands from settings.
  for (const cmd of customCommandsFromConfig()) {
    if (matchesCommand(cmd, buttonCommand, docType, currentStep)) {
      await dispatchEnhancement(cmd, "enhancement", targetPath, specDirectory, deps);
      return;
    }
  }

  // Source 2: built-in optional SpecKit commands (OPTIONAL_SPECKIT_COMMANDS).
  // Dispatch through the registered VS Code command so provider formatting
  // and step tracking match invoking it from the Command Palette.
  if (buttonCommand && isOptionalCommand(buttonCommand)) {
    deps.outputChannel.appendLine(
      `[SpecViewer] Executing optional command "${buttonCommand}" for: ${specDirectory}`,
    );
    await vscode.commands.executeCommand(buttonCommand, specDirectory);
    return;
  }

  deps.outputChannel.appendLine(
    `[SpecViewer] No custom command configured for step: ${docType}`,
  );
}

/**
 * Handle refine line request
 */
async function handleRefineLine(
  specDirectory: string,
  lineNum: number,
  content: string,
  instruction: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  deps.outputChannel.appendLine(
    `[SpecViewer] Refine line ${lineNum}: ${instruction}`,
  );
  // TODO: Implement AI-based refinement
  NotificationUtils.showStatusBarMessage(
    `$(sync~spin) Refining line ${lineNum}...`,
  );
}

/**
 * Handle edit line request
 */
async function handleEditLine(
  specDirectory: string,
  lineNum: number,
  newText: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  const currentDoc = instance.state.availableDocuments.find(
    (d) => d.type === instance.state.currentDocument,
  );

  if (!currentDoc || !currentDoc.exists) return;

  try {
    const uri = vscode.Uri.file(currentDoc.filePath);
    const document = await vscode.workspace.openTextDocument(uri);
    const edit = new vscode.WorkspaceEdit();

    if (lineNum > 0 && lineNum <= document.lineCount) {
      const line = document.lineAt(lineNum - 1);
      edit.replace(uri, line.range, newText);
      await vscode.workspace.applyEdit(edit);
      await document.save();
      deps.outputChannel.appendLine(`[SpecViewer] Edited line ${lineNum}`);
    }
  } catch (error) {
    deps.outputChannel.appendLine(`[SpecViewer] Error editing line: ${error}`);
  }
}

/**
 * Handle remove line request
 */
async function handleRemoveLine(
  specDirectory: string,
  lineNum: number,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  const currentDoc = instance.state.availableDocuments.find(
    (d) => d.type === instance.state.currentDocument,
  );

  if (!currentDoc || !currentDoc.exists) return;

  try {
    const uri = vscode.Uri.file(currentDoc.filePath);
    const document = await vscode.workspace.openTextDocument(uri);
    const edit = new vscode.WorkspaceEdit();

    if (lineNum > 0 && lineNum <= document.lineCount) {
      const line = document.lineAt(lineNum - 1);
      const range = line.rangeIncludingLineBreak;
      edit.delete(uri, range);
      await vscode.workspace.applyEdit(edit);
      await document.save();
      deps.outputChannel.appendLine(`[SpecViewer] Removed line ${lineNum}`);
    }
  } catch (error) {
    deps.outputChannel.appendLine(`[SpecViewer] Error removing line: ${error}`);
  }
}

/**
 * Handle checkbox toggle request - updates [ ] to [x] or vice versa
 */
async function handleToggleCheckbox(
  specDirectory: string,
  lineNum: number,
  checked: boolean,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;

  const currentDoc = instance.state.availableDocuments.find(
    (d) => d.type === instance.state.currentDocument,
  );

  if (!currentDoc || !currentDoc.exists) return;

  try {
    const uri = vscode.Uri.file(currentDoc.filePath);
    const document = await vscode.workspace.openTextDocument(uri);

    if (lineNum > 0 && lineNum <= document.lineCount) {
      const line = document.lineAt(lineNum - 1);
      const lineText = line.text;

      // Replace [ ] with [x] or [x]/[X] with [ ]
      let newText: string;
      if (checked) {
        newText = lineText.replace(/\[ \]/, "[x]");
      } else {
        newText = lineText.replace(/\[[xX]\]/, "[ ]");
      }

      if (newText !== lineText) {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(uri, line.range, newText);
        await vscode.workspace.applyEdit(edit);
        await document.save();
        deps.outputChannel.appendLine(
          `[SpecViewer] Toggled checkbox on line ${lineNum} to ${checked ? "checked" : "unchecked"}`,
        );
      }
    }
  } catch (error) {
    deps.outputChannel.appendLine(
      `[SpecViewer] Error toggling checkbox: ${error}`,
    );
  }
}

type MessageOf<T extends ViewerToExtensionMessage["type"]> = Extract<ViewerToExtensionMessage, { type: T }>;

/** Pass ticks the step, Fail asks what went wrong for "What did not work", Skip asks why for "Skipped", none clears them all. */
async function handleVerifyResult(
  specDirectory: string,
  msg: MessageOf<"verifyResult">,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;
  const doc = instance.state.availableDocuments.find((d) => d.type === instance.state.currentDocument);
  const lineNum = validLine(msg.lineNum);
  const step = validLine(msg.step);
  const resend = () => deps.sendContentUpdateMessage(specDirectory, instance.state.currentDocument);
  if (!doc?.exists || path.basename(doc.filePath) !== "verify.md" || !lineNum || !step) return;
  if (msg.result !== "pass" && msg.result !== "fail" && msg.result !== "skip" && msg.result !== "none") return;

  let note = "";
  if (msg.result === "fail" || msg.result === "skip") {
    const fail = msg.result === "fail";
    const answer = await vscode.window.showInputBox({
      title: fail ? `What did not work in step ${step}?` : `Why skip step ${step}?`,
      prompt: fail ? 'Written under "What did not work" in verify.md.' : 'Written under "Skipped" in verify.md. A skipped step never counts as passed.',
      ignoreFocusOut: true,
      validateInput: (value) => (value.trim() ? undefined : fail ? "Say what you saw." : "Say why it cannot be run."),
    });
    if (answer === undefined || !answer.trim()) {
      await resend();
      return;
    }
    note = answer;
  }

  try {
    const text = await fs.promises.readFile(doc.filePath, "utf-8");
    const next = applyVerifyResult(text, step, msg.result, lineNum, note);
    if (next === null) {
      deps.outputChannel.appendLine(`[SpecViewer] verify.md changed under the page: line ${lineNum} is no longer step ${step}`);
    } else if (next !== text) {
      await fs.promises.writeFile(doc.filePath, next, "utf-8");
      await persistContextMutation(specDirectory, (ctx) => recordHandChecks(ctx, readVerifyDoc(next)?.steps ?? []), deps);
    }
  } catch (error) {
    deps.outputChannel.appendLine(`[SpecViewer] Could not write verify.md: ${error}`);
  }
  await resend();
}

/** Sends the failed steps of verify.md, with what the person saw, to the assistant. */
async function handleFixFailedSteps(specDirectory: string, deps: MessageHandlerDependencies): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  const doc = instance?.state.availableDocuments.find((d) => d.exists && path.basename(d.filePath) === "verify.md");
  if (!instance || !doc) return;
  try {
    const text = await fs.promises.readFile(doc.filePath, "utf-8");
    const prompt = failedStepsPrompt(`${instance.state.changeRoot || specDirectory}/${doc.fileName}`, readVerifyDoc(text)?.steps ?? []);
    if (prompt) await deps.executeInTerminal(prompt);
  } catch (error) {
    deps.outputChannel.appendLine(`[SpecViewer] Could not send the failed steps: ${error}`);
  }
}

const REVIEW_CHOICES = new Set(["keep", "overrule", "answer"]);

/** Keep on a "Decisions needed" row is a decision; Overrule and Answer ask for text and become a pending comment for Refine. */
async function handleReviewChoice(
  specDirectory: string,
  msg: MessageOf<"reviewChoice">,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  const type = instance?.state.currentDocument;
  const doc = reviewedDocOf(type);
  if (!instance || !type || !doc || !isReviewField(msg.field) || !REVIEW_CHOICES.has(msg.choice)) return;
  const reviewId = reviewDecisionId(doc, msg.field);
  const content = typeof msg.lineContent === "string" ? msg.lineContent : "";
  const putBack = () => deps.refreshContextIfDisplaying(path.join(specDirectory, SPEC_CONTEXT_FILENAME));

  if (msg.choice === "keep") {
    await persistReviewChoice(specDirectory, doc, (ctx) => setReviewRowComment(
      recordDecision(ctx, { id: reviewId, decision: keptDecisionText(content), by: "you", at: new Date().toISOString() }),
      reviewId,
      null,
    ), deps);
    return;
  }

  const overrule = msg.choice === "overrule";
  const text = await vscode.window.showInputBox({
    title: overrule ? "Why overrule this?" : "Your answer",
    prompt: content,
    ignoreFocusOut: true,
    validateInput: (value) => (value.trim() ? undefined : "Write it, or press Escape."),
  });
  if (text === undefined || !text.trim()) {
    await putBack();
    return;
  }

  const source = instance.state.availableDocuments.find((d) => d.type === type);
  let lines: string[] = [];
  try {
    if (source) lines = (await fs.promises.readFile(source.filePath, "utf-8")).split(/\r?\n/);
  } catch (error) {
    deps.outputChannel.appendLine(`[SpecViewer] Could not read ${doc}.md for a review comment: ${error}`);
  }
  const comment = reviewRowComment(reviewId, type, overrule ? "overrule" : "answer", text, lines, validLine(msg.lineNum) ?? 0);
  if (!comment) {
    deps.outputChannel.appendLine(`[SpecViewer] Review row moved under the page: no comment written for ${reviewId}`);
    await putBack();
    return;
  }
  await persistReviewChoice(specDirectory, doc, (ctx) => setReviewRowComment(ctx, reviewId, comment), deps);
}

/** A pick on the plan's decision card, kept as decision `plan-option`; a later pick replaces it. */
async function handlePickOption(
  specDirectory: string,
  msg: MessageOf<"pickOption">,
  deps: MessageHandlerDependencies,
): Promise<void> {
  if (deps.getInstance(specDirectory)?.state.currentDocument !== "plan") return;
  if (typeof msg.option !== "string" || !/^[A-F]$/.test(msg.option)) return;
  const name = typeof msg.lineContent === "string" ? msg.lineContent : "";
  const entry = { id: "plan-option", decision: pickDecisionText(msg.option, name), by: "you", at: new Date().toISOString() };
  await persistReviewChoice(specDirectory, "plan", (ctx) => recordDecision(ctx, entry), deps);
}

/** Sends the answer to the question the plan stopped at back to the plan step, which is still open. */
async function handleAnswerPlan(
  specDirectory: string,
  msg: MessageOf<"answerPlan">,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const asked = readPlanQuestion(specDirectory);
  const step = (await deps.resolveWorkflowSteps()).find((s) => s.name === "plan");
  if (!deps.getInstance(specDirectory) || !asked || !step) return;
  const answer = typeof msg.answer === "string" ? msg.answer : await vscode.window.showInputBox({
    title: "Your answer",
    prompt: asked.question,
    ignoreFocusOut: true,
    validateInput: (value) => (value.trim() ? undefined : "Write it, or press Escape."),
  });
  if (!answer?.trim()) return;
  const watch = watchStepDispatch({ specDir: specDirectory, step: step.name, label: step.label, outputChannel: deps.outputChannel });
  watch.started();
  await executeStepInTerminal(step, specDirectory, deps, watch, planAnswerText(answer));
}

/** Records the text on disk as reviewed; `name` is a step or a document type, and one that is not a spec or a plan is ignored. */
async function saveReview(
  specDirectory: string,
  name: string | undefined,
  mode: "whole" | "first",
  deps: MessageHandlerDependencies,
): Promise<void> {
  const doc = reviewedDocOf(name);
  const file = doc && deps.getInstance(specDirectory)?.state.availableDocuments.find((d) => d.isCore && d.exists && reviewedDocOf(d.type) === doc);
  if (!doc || !file) return;
  try {
    const text = await fs.promises.readFile(file.filePath, "utf-8");
    await persistContextMutation(specDirectory, (ctx) => recordReview(ctx, doc, text, mode), deps);
  } catch (error) {
    deps.outputChannel.appendLine(`[SpecViewer] Could not record the review of ${doc}: ${error}`);
  }
}

/** Writes a choice the page already shows; when nothing could be written, the page is sent again so it drops the choice. */
async function persistReviewChoice(
  specDirectory: string,
  doc: ReviewedDoc,
  mutate: (ctx: SpecContext) => SpecContext,
  deps: MessageHandlerDependencies,
): Promise<void> {
  if (await persistContextMutation(specDirectory, mutate, deps)) {
    await saveReview(specDirectory, doc, "first", deps);
    return;
  }
  const instance = deps.getInstance(specDirectory);
  if (instance) await deps.sendContentUpdateMessage(specDirectory, instance.state.currentDocument);
}

function validLine(line: unknown): number | undefined {
  return typeof line === "number" && Number.isInteger(line) && line > 0 ? line : undefined;
}

/** A spec's Source row names an idea folder: open that idea's page, latest report first. */
async function handleOpenIdea(specDirectory: string, folder: unknown): Promise<void> {
  const root = getProjectRootForPath(specDirectory);
  if (typeof folder !== "string" || !root) return;
  const doc = ideaPageFile(root, folder);
  if (!doc) {
    void vscode.window.showWarningMessage(`No idea page found at ${folder}.`);
    return;
  }
  await vscode.commands.executeCommand("speckit.viewSpecDocument", doc, { report: "ideas", landing: true });
}

/** A spec's Extends or Replaces row names another spec: open it, but only when the host resolves it inside the project. */
async function handleOpenSpecFolder(specDirectory: string, folder: unknown): Promise<void> {
  const project = getProjectRootForPath(specDirectory);
  if (typeof folder !== "string" || !project) return;
  const root = projectRootIn(project, specDirectory);
  const spec = resolveSpecLink((await lineageFor(root)).index, folder);
  if (!spec) return;
  await vscode.commands.executeCommand("speckit.openSpec", path.join(root, spec.path));
}

/** From a spec that was split: open its first slice that is not done. */
async function handleOpenSlice(specDirectory: string): Promise<void> {
  const root = getProjectRootForPath(specDirectory);
  if (!root) return;
  const { index, nodes } = await lineageFor(root);
  const self = resolveSpecLink(index, specDirectory);
  const slice = nextSlice((self && roadmapOf(nodes, self.path)?.slices) ?? []);
  if (slice) await vscode.commands.executeCommand("speckit.openSpec", path.join(index.root, slice.folder));
  else void vscode.window.showInformationMessage("Every slice of this spec is done.");
}

function isInsideRoot(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

/**
 * Handle open file request from a file reference click
 */
async function handleOpenFile(
  specDirectory: string,
  filename: string,
  deps: MessageHandlerDependencies,
  line?: number,
): Promise<void> {
  const basename = path.basename(filename);
  if (path.isAbsolute(filename)) {
    const folder = workspaceFolderOf(filename);
    if (!folder || !fs.existsSync(filename)) {
      vscode.window.showWarningMessage(`File not found in workspace: ${basename}`);
      return;
    }
    if (isSpecDocument(filename, folder.uri.fsPath)) {
      await vscode.commands.executeCommand("speckit.viewSpecDocument", filename);
      return;
    }
    await showFileBeside(vscode.Uri.file(filename), specDirectory, deps, line);
    return;
  }
  if (/[\\/]/.test(filename)) {
    const project = getProjectRootForPath(specDirectory);
    // A spec from another worktree names that worktree's files, not this window's copies.
    const roots = [project && otherCheckoutOf(project, specDirectory), project, specDirectory].filter((r): r is string => !!r && path.dirname(r) !== r);
    for (const root of roots) {
      const candidate = path.resolve(root, filename);
      if (isInsideRoot(root, candidate) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        await showFileBeside(vscode.Uri.file(candidate), specDirectory, deps, line);
        return;
      }
    }
    const suffix = filename.split(/[\\/]/).filter((part) => part && part !== ".").join("/");
    if (suffix && !/[*?[\]{}!]/.test(suffix) && !suffix.split("/").includes("..")) {
      const [match] = await vscode.workspace.findFiles(`**/${suffix}`, "**/node_modules/**", 1);
      if (match) {
        await showFileBeside(match, specDirectory, deps, line);
        return;
      }
    }
    vscode.window.showWarningMessage(`File not found in project: ${basename}`);
    return;
  }
  const results = await vscode.workspace.findFiles(`**/${basename}`, null, 1);
  if (results.length === 0) {
    vscode.window.showWarningMessage(
      `File not found in workspace: ${basename}`,
    );
    return;
  }
  await showFileBeside(results[0], specDirectory, deps, line);
}

function workspaceFolderOf(filePath: string): vscode.WorkspaceFolder | undefined {
  return (vscode.workspace.workspaceFolders ?? []).find((folder) => {
    const rel = path.relative(folder.uri.fsPath, filePath);
    return rel !== "" && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
  });
}

/** One fixed group to the right of the viewer, so repeated clicks reuse it instead of splitting again. */
function besideViewerColumn(specDirectory: string, deps: MessageHandlerDependencies): vscode.ViewColumn {
  const viewerColumn = deps.getInstance(specDirectory)?.panel?.viewColumn;
  return viewerColumn && viewerColumn > 0 ? viewerColumn + 1 : vscode.ViewColumn.Beside;
}

async function showFileBeside(
  uri: vscode.Uri,
  specDirectory: string,
  deps: MessageHandlerDependencies,
  line?: number,
): Promise<void> {
  try {
    const doc = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(doc, {
      viewColumn: besideViewerColumn(specDirectory, deps),
    });
    if (line && editor) {
      const pos = new vscode.Position(line - 1, 0);
      editor.selection = new vscode.Selection(pos, pos);
      editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
    }
    deps.outputChannel.appendLine(`[SpecViewer] Opened file ref: ${uri.fsPath}`);
  } catch (error) {
    deps.outputChannel.appendLine(
      `[SpecViewer] Error opening file ref: ${error}`,
    );
  }
}

/** A folder name that is safe to place in a prompt as it stands. */
const PROMPT_SAFE_SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function firstRationaleParagraph(decisionPath: string | undefined): string {
  if (!decisionPath) return "";
  let lines: string[];
  try {
    lines = fs.readFileSync(decisionPath, "utf-8").split(/\r?\n/);
  } catch {
    return "";
  }
  const heading = lines.findIndex(line => /^##\s+Verdict & Rationale\s*$/.test(line));
  if (heading === -1) return "";
  const rest = lines.slice(heading + 1);
  const start = rest.findIndex(line => line.trim() !== "");
  if (start === -1 || rest[start].startsWith("#")) return "";
  const end = rest.findIndex((line, i) => i > start && (line.trim() === "" || line.startsWith("#")));
  return rest.slice(start, end === -1 ? undefined : end).join(" ").trim();
}

/** A bug or idea page's footer button. The id is checked against what the item's files offer right now. */
async function handleReportAction(
  specDirectory: string,
  id: unknown,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const drop = (why: string) => deps.outputChannel.appendLine(`[SpecViewer] Report action dropped: ${why}`);
  const state = deps.getInstance(specDirectory)?.state;
  if (!state?.bug) return drop("not a bug or idea page");
  const item = readReportPanel(state.reportSet ?? "bugs", state.specDirectory);
  if (!item) return drop("the item has no reports on disk");
  if (!workspaceFolderOf(state.specDirectory)) {
    void vscode.window.showWarningMessage("Nothing was sent: this page's project is no longer open in this window.");
    return drop("its project is closed");
  }
  const verdict = typeof id === "string" && id.startsWith("bug.") ? coerceGateVerdict(id.slice(4)) : undefined;
  if (verdict) {
    const paused = item.kind === "bug" ? (item.page as BugStory | undefined)?.engine?.paused : undefined;
    const root = getProjectRootForPath(state.specDirectory);
    if (!paused?.answerable || !root) {
      drop("the bug is not waiting at spec-kit's review gate");
      await deps.updateContent(specDirectory, state.currentDocument);
      return;
    }
    if (!(await answerReviewGate(root, readBugReport(state.specDirectory)?.engine, verdict))) drop("the run could not be resumed");
    return;
  }
  const action = typeof id === "string" ? item.actions.find(a => a.id === id) : undefined;
  if (!action) {
    drop("the item does not offer that action in its current state");
    await deps.updateContent(specDirectory, state.currentDocument);
    return;
  }

  if (action.id === "idea.createSpec") {
    const decision = item.kind === "idea" ? (item.page as IdeaDecision | undefined) : undefined;
    const description = ideaSpecDescription({
      title: item.title,
      folder: item.folder,
      rationale: [decision?.lead, decision?.rationale].filter(Boolean).join(" ") || firstRationaleParagraph(item.decisionPath),
      decision,
    });
    await vscode.commands.executeCommand("speckit.openSpecEditor", description, getProjectRootForPath(state.specDirectory));
    return;
  }

  const command = commandForAction(action.id);
  if (!command) return drop("no command is mapped to that action");
  if (!PROMPT_SAFE_SLUG.test(item.slug)) {
    drop("the folder name cannot be sent as a slug");
    vscode.window.showWarningMessage(
      `The folder "${item.slug}" has characters in its name that Companion will not send to a terminal. Rename it using only letters, digits and dashes.`,
    );
    return;
  }
  const step = `/${formatCommandForProvider(command, undefined, dispatchRoot(state.specDirectory))} slug=${item.slug}`;
  await deps.executeInTerminal(
    repeatsFromFolder(action.id) ? `${step} Start again from the existing reports in ${item.folder}.` : step,
  );
}

const MAX_QUESTION_LENGTH = 500;
const MAX_ANSWER_LENGTH = 4000;

/** An answer to one open question on a report. The question must be one the report file still asks. */
async function handleReportAnswer(
  specDirectory: string,
  msg: { question?: unknown; answer?: unknown; document?: unknown },
  deps: MessageHandlerDependencies,
): Promise<void> {
  const drop = (why: string) => {
    deps.outputChannel.appendLine(`[SpecViewer] Report answer dropped: ${why}`);
    void vscode.window.showWarningMessage(`Your answer was not sent: ${why}.`);
    // The page already shows the answer as sent; drawing it again brings Answer back.
    if (state?.bug) void deps.updateContent(specDirectory, state.currentDocument);
  };
  const state = deps.getInstance(specDirectory)?.state;
  if (!state?.bug) return drop("not a bug or idea page");
  const setId = state.reportSet ?? "bugs";
  const item = readReportPanel(setId, state.specDirectory);
  if (!item) return drop("the item has no reports on disk");
  if (!PROMPT_SAFE_SLUG.test(item.slug)) return drop("the folder name cannot be sent as a slug");

  const set = REPORT_SETS[setId];
  const document = typeof msg.document === "string" && set.kinds.includes(msg.document) ? msg.document : undefined;
  if (!document) return drop("the document is not one of this item's reports");
  const report = reportFile(set, state.specDirectory, document);
  if (!report.exists) return drop(`${report.fileName} is not on disk`);

  const question = typeof msg.question === "string" ? msg.question.trim() : "";
  if (question === "" || question.length > MAX_QUESTION_LENGTH) return drop("the question is empty or too long");
  if (/[\r\n]/.test(question)) return drop("the question spans more than one line");
  const answer = typeof msg.answer === "string" ? msg.answer.trim() : "";
  if (answer === "" || answer.length > MAX_ANSWER_LENGTH) return drop("the answer is empty or too long");

  let text: string;
  try {
    text = fs.readFileSync(report.path, "utf-8");
  } catch {
    return drop(`${report.fileName} could not be read`);
  }
  if (!clarificationsIn(text).includes(question)) return drop(`${report.fileName} does not ask that question`);

  const root = workspaceFolderOf(state.specDirectory) && getProjectRootForPath(state.specDirectory);
  if (!root) return drop("its project is not open in this window");

  let staged: string;
  try {
    staged = stageReportAnswer(root, { kind: item.kind, slug: item.slug, document, question, answer });
  } catch {
    return drop("the answer could not be saved");
  }
  const reviseDecision =
    item.kind === "idea" && document !== "decision" && reportFile(set, state.specDirectory, "decision" as typeof document).exists;
  const key = questionKey(question);
  const alsoIn = set.kinds.filter(kind => {
    const other = reportFile(set, state.specDirectory, kind as typeof document);
    if (kind === document || !other.exists) return false;
    try {
      return clarificationsIn(fs.readFileSync(other.path, "utf-8")).some(asked => questionKey(asked) === key);
    } catch {
      return false;
    }
  });
  try {
    await deps.executeInTerminal(buildAnswerPrompt({ kind: item.kind, folder: item.folder, document, alsoIn, staged, reviseDecision }));
  } catch {
    return drop("your assistant could not be started");
  }
  // Kept with the panel only: closing it brings Answer back, should the assistant never write the answer in.
  // Read again, because the page may have been drawn anew while the terminal opened.
  const current = deps.getInstance(specDirectory)?.state;
  if (current) current.sentAnswers = { ...current.sentAnswers, [key]: answer };
}

/**
 * Per-spec-dir write queue. `updateSpecContext` is read-modify-write with no
 * locking, so two comment mutations firing in quick succession (the webview
 * posts them fire-and-forget) could both read the same baseline and the second
 * write would clobber the first. Chaining per directory serializes them.
 */
// `commentWriteQueues` was lifted into the `CommentMutationQueue` class
// below; the bare-Map pattern is gone.

/**
 * Per-spec serial queue for review-comment mutations.
 *
 * Each spec directory's mutations chain through one Promise — concurrent
 * `addComment` / `removeComment` from the webview can't interleave reads
 * and writes against the same `.spec-context.json`. The previous shape was
 * a module-scope `Map<string, Promise<unknown>>` mutated in passing from
 * inside an async function with a manual `finally` cleanup. That worked
 * but was load-bearing module state pretending to be a variable.
 *
 * This class owns the same semantics but the lifecycle is explicit: each
 * call returns its run-promise, the map cleans itself once that promise
 * settles, and there is no exported handle for anything else to mutate.
 */
class CommentMutationQueue {
  private readonly queues = new Map<string, Promise<unknown>>();

  async enqueue(specDirectory: string, run: () => Promise<void>): Promise<void> {
    const prev = this.queues.get(specDirectory) ?? Promise.resolve();
    // .then(run, run) — chain even if a prior mutation rejected, so one
    // failed write doesn't permanently deadlock the spec's queue.
    const next = prev.then(run, run);
    this.queues.set(specDirectory, next);
    try {
      await next;
    } finally {
      if (this.queues.get(specDirectory) === next) {
        this.queues.delete(specDirectory);
      }
    }
  }
}

const commentQueue = new CommentMutationQueue();

/**
 * Persist a review comment or a decision through `specContextWriter` (the only
 * sanctioned writer) and push the refreshed viewerState to the webview so the
 * inline cards, the review parts and the Activity list stay in sync. These writes
 * never touch `history`, so the writer's append-only guard passes untouched.
 */
async function persistContextMutation(
  specDirectory: string,
  mutate: (ctx: SpecContext) => SpecContext,
  deps: MessageHandlerDependencies,
): Promise<boolean> {
  let changed = false;
  await commentQueue.enqueue(specDirectory, async () => {
    let current: SpecContext | null = null;
    try {
      current = await readSpecContext(specDirectory);
    } catch (err) {
      // Refuse to persist when the existing context is unreadable —
      // doing so would risk overwriting a real file with the fallback.
      deps.outputChannel.appendLine(
        `[SpecViewer] Skipping spec-context write — readSpecContext failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return;
    }
    if (!current) {
      deps.outputChannel.appendLine(
        "[SpecViewer] No .spec-context.json — skipping spec-context write",
      );
      return;
    }
    await updateSpecContext(
      specDirectory,
      (ctx) => {
        const next = mutate(ctx);
        changed = next !== ctx;
        return next;
      },
      current,
    );
    await deps.refreshContextIfDisplaying(
      path.join(specDirectory, SPEC_CONTEXT_FILENAME),
    );
  });
  return changed;
}

/**
 * Persist a newly added inline comment. The anchor records the nearest heading
 * and surrounding block (read best-effort from the live source) so the comment
 * can be re-anchored on reopen even after the source drifts.
 */
async function handleAddComment(
  specDirectory: string,
  id: string,
  doc: ReviewCommentDoc,
  lineNum: number,
  lineContent: string,
  comment: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  let sourceLines: string[] | null = null;
  const sourceDoc = instance?.state.availableDocuments.find(
    (d) => d.type === doc || d.fileName === `${doc}.md` || d.fileName === doc
      || (doc === "spec" && isFeatureSpecFile(d.fileName)),
  );
  if (sourceDoc) {
    try {
      const data = await vscode.workspace.fs.readFile(
        vscode.Uri.file(sourceDoc.filePath),
      );
      sourceLines = Buffer.from(data).toString("utf-8").split("\n");
    } catch {
      sourceLines = null;
    }
  }
  const rc = buildReviewComment(
    doc,
    lineNum,
    lineContent,
    sourceLines,
    comment,
    id,
  );
  await persistContextMutation(
    specDirectory,
    (ctx) => addCommentToCtx(ctx, rc),
    deps,
  );
  deps.outputChannel.appendLine(
    `[SpecViewer] Persisted comment ${id} on ${doc}:${lineNum}`,
  );
}

/** Persist a comment's revised text. A blank, unchanged, or unknown-id edit is a no-op. */
async function handleEditComment(
  specDirectory: string,
  id: string,
  comment: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  const text = comment.trim();
  const changed = await persistContextMutation(
    specDirectory,
    (ctx) => editCommentInCtx(ctx, id, text),
    deps,
  );
  if (changed) {
    deps.outputChannel.appendLine(`[SpecViewer] Edited comment ${id}`);
  }
}

/** Persist removal of a comment. */
async function handleRemoveComment(
  specDirectory: string,
  id: string,
  deps: MessageHandlerDependencies,
): Promise<void> {
  await persistContextMutation(
    specDirectory,
    (ctx) => removeCommentFromCtx(ctx, id),
    deps,
  );
  deps.outputChannel.appendLine(`[SpecViewer] Removed comment ${id}`);
}

function refinementPrompt(target: string, pending: ReviewComment[]): string {
  const blockquote = (text: string) =>
    text
      .split("\n")
      .map((l) => `> ${l}`)
      .join("\n");
  const promptRefinementText = pending
    .map((c) => {
      const where = c.anchor.heading
        ? `Line ${c.anchor.line} in section "${c.anchor.heading}"`
        : `Line ${c.anchor.line}`;
      const indented = blockquote(c.anchor.blockText).replace(/^/gm, "  ");
      return `- ${where}: ${c.comment}\n${indented}`;
    })
    .join("\n\n");
  return [
    `Edit ${target} in place to apply ONLY these line-specific refinements.`,
    `DO NOT regenerate from any template.`,
    `DO NOT run any setup script (e.g. setup-spec.sh, setup-plan.sh, setup-tasks.sh).`,
    `DO NOT replace the file — make targeted edits only.`,
    ``,
    `Refinements requested:`,
    promptRefinementText,
  ].join("\n");
}

/**
 * Mark a document's pending comments `applied` (kept as history) and dispatch
 * them to the AI as a direct-edit prompt. Used by both the inline Refine
 * button and the Activity per-document Run refinement action.
 *
 * Never invoke a per-step slash command (e.g. /speckit.plan) — those re-run
 * setup scripts that overwrite the source from a template (issue #153).
 */
async function dispatchDocRefinement(
  specDirectory: string,
  doc: ReviewCommentDoc,
  deps: MessageHandlerDependencies,
  onlyIds?: string[],
): Promise<void> {
  const instance = deps.getInstance(specDirectory);
  if (!instance) return;
  let ctx: SpecContext | null = null;
  try {
    ctx = await readSpecContext(specDirectory);
  } catch (err) {
    deps.outputChannel.appendLine(
      `[SpecViewer] dispatchDocRefinement(comments): readSpecContext failed — ${err instanceof Error ? err.message : String(err)}`,
    );
    return;
  }
  if (!ctx) return;

  const pending = pendingForDoc(ctx, doc).filter((c) => !onlyIds || onlyIds.includes(c.id));
  if (pending.length === 0) {
    deps.outputChannel.appendLine(
      `[SpecViewer] No pending comments for ${doc} — nothing to refine`,
    );
    return;
  }

  // Resolve the AI-prompt target filename from the source doc so workflows
  // with non-matching step / file names (a `specify` step → `spec.md`)
  // or non-core docs (e.g. `data-model`, `checklists/requirements`) target
  // the correct file. Fall back to `${doc}.md` when unresolved.
  const sourceDoc = instance.state.availableDocuments.find(
    (d) => d.type === doc || d.fileName === `${doc}.md` || d.fileName === doc,
  );
  const filename = sourceDoc?.fileName ?? `${doc}.md`;
  const targetPath = instance.state.changeRoot || specDirectory;
  const prompt = refinementPrompt(`${targetPath}/${filename}`, pending);

  deps.outputChannel.appendLine(
    `[SpecViewer] Dispatching ${pending.length} refinement(s) for ${doc} (direct edit)`,
  );
  // Applied before the send: starting a terminal takes seconds, and a second Refine in that time would send them again.
  const ids = pending.map((c) => c.id);
  await persistContextMutation(specDirectory, (c) => markApplied(c, ids), deps);
  await saveReview(specDirectory, doc, "first", deps);
  try {
    await deps.executeInTerminal(prompt);
  } catch (err) {
    await persistContextMutation(specDirectory, (c) => markApplied(c, ids, "pending"), deps);
    throw err;
  }
}
