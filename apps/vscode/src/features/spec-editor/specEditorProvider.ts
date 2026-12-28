import * as vscode from 'vscode';
import { TempFileManager } from './tempFileManager';
import { SpecDraftManager } from './specDraftManager';
import { AIProviderFactory, getConfiguredProviderType } from '../../ai-providers';
import type {
    SpecEditorToExtensionMessage,
    ExtensionToSpecEditorMessage,
    AttachedImage,
    WorkflowChosenAs,
    WorkflowDefinition
} from './types';
import { buildWorkflowChoices, resolveEffectiveDefaultWorkflow } from '../workflows';
import { dispatchRoot, formatCommandForProvider, getProviderDisplayName } from '../../ai-providers/aiProvider';
import { warnCompanionFallback } from '../specs/dispatchStep';
import { buildSpecifyCreationPreamble } from '../../ai-providers/promptBuilder';
import { resolveDispatchForRoot } from '../specs/profileDispatch';
import { isCompanionInstalled } from '../settings/companionPresetReconciler';
import { resolveInstallPrompt, dismissInstallPrompt } from '../../speckit/specKitExtensionInstall';
import { renderInstallBannerHtml } from './installBanner';
import { AIProviders, WorkflowSteps, ConfigKeys, COMPANION_WORKFLOW_NAME, SPECKIT_WORKFLOW_NAME } from '../../core/constants';
import { getOpenProjects, getProjectRoot, isInWindow, onDidChangeOpenProjects, projectName } from '../../core/projectRoot';
import { reportSpecCreated, sendTelemetryEvent, workflowTelemetryId, reportInstallPromptShown, reportInstallPromptClicked } from '../../core/telemetry';
import * as crypto from 'crypto';

/** The Companion specify command the picker dispatches when the Companion workflow is chosen. */
const COMPANION_SPECIFY_COMMAND = 'speckit.companion.specify';

/** The Companion auto orchestrator the Auto button dispatches — runs the whole pipeline hands-off. */
const COMPANION_AUTO_COMMAND = 'speckit.companion.auto';

/**
 * Generates a random nonce for CSP
 */
function generateNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}

/**
 * Generates a unique session ID
 */
function generateSessionId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Provides the spec editor webview panel for creating rich specifications.
 * Handles multi-line text editing, image attachments, and submission to AI CLI.
 */
export class SpecEditorProvider {
    private panel: vscode.WebviewPanel | undefined;
    private sessionId: string | undefined;
    private attachedImages: Map<string, AttachedImage> = new Map();
    private workflows: Map<string, WorkflowDefinition> = new Map();
    private initPrefill: string | undefined;
    private offeredPrefill: string | undefined;
    private chosenProject: string | undefined;
    private shownName = '';

    constructor(
        private readonly context: vscode.ExtensionContext,
        private readonly outputChannel: vscode.OutputChannel,
        private readonly tempFileManager: TempFileManager,
        private readonly draftManager: SpecDraftManager
    ) {
        context.subscriptions.push(onDidChangeOpenProjects(() => this.followOpenProjects()));
    }

    /** The project the form shows, which is the window's once the chosen one is gone. */
    private project(): string | undefined {
        return this.chosenProject && isInWindow(this.chosenProject) ? this.chosenProject : getProjectRoot();
    }

    private chooseProject(root: string | undefined): void {
        const before = this.project();
        this.chosenProject = root;
        if (this.panel && this.project() !== before) {
            this.sendProjects();
            this.sendWorkflows();
        }
    }

    private followOpenProjects(): void {
        if (!this.panel) return;
        const left = this.chosenProject;
        const leftName = this.shownName;
        const root = this.project();
        this.sendProjects();
        if (!left || left === root) return;
        this.chosenProject = root;
        this.sendWorkflows();
        if (root) {
            void vscode.window.showInformationMessage(
                `${leftName} is no longer open in this window. The new spec will go to ${projectName(root)}.`
            );
        }
    }

    private sendProjects(): void {
        const project = this.project();
        const open = [...new Set([...getOpenProjects(), ...(project ? [project] : [])])];
        const projects = open.length > 1 ? open.map(root => ({ root, name: projectName(root) })) : [];
        this.shownName = project ? projectName(project) : '';
        this.postMessage({ type: 'projects', projects, project });
    }

    private sendWorkflows(prefill?: string): void {
        const root = this.project();
        const workflows = this.buildWorkflowDefinitions();
        const defaultWorkflow = resolveEffectiveDefaultWorkflow(root);
        this.outputChannel.appendLine(`[SpecEditor] Sending ${workflows.length} workflows to webview (default: ${defaultWorkflow})`);
        this.postMessage({
            type: 'init',
            workflows,
            defaultWorkflow,
            installBanner: this.renderBanner(root),
            assistantName: getProviderDisplayName(getConfiguredProviderType()),
            ...(prefill ? { prefill } : {}),
        });
    }

    /** The install banner of a project: install when the spec-kit extension is missing, update when it is behind this build, else empty. */
    private renderBanner(root: string | undefined): string {
        const prompt = resolveInstallPrompt(this.context, root);
        if (prompt) {
            reportInstallPromptShown(prompt.kind === 'update' ? 'createSpecUpdate' : 'createSpec');
        }
        return renderInstallBannerHtml(prompt);
    }

    private installCompanion(root = this.project()): void {
        void vscode.commands.executeCommand('speckit.companion.installSpecKitExtension', root);
    }

    /**
     * The workflow entries sent to the webview: the shared pick-surface builder's
     * choices (FR-007 — no private list derivation here), with only the
     * provider-specific command formatting applied on top.
     */
    private buildWorkflowDefinitions(): WorkflowDefinition[] {
        const root = this.project();
        const choices = buildWorkflowChoices(root, getConfiguredProviderType(), this.outputChannel);
        const workflows: WorkflowDefinition[] = choices.map(choice => ({
            name: choice.name,
            displayName: choice.displayName,
            description: choice.description,
            installed: choice.installed,
            stepSpecify: `/${formatCommandForProvider(choice.entryCommand, undefined, dispatchRoot(root))}`,
            ...(choice.supportsAuto ? { supportsAuto: true } : {}),
            ...(choice.projectWorkflow !== undefined ? { projectWorkflow: choice.projectWorkflow } : {}),
            ...(choice.specifyCommands?.length ? { specifyCommands: choice.specifyCommands } : {}),
        }));

        // Cache workflows for lookup. Rebuilt on every panel open; correctness
        // across an aiProvider change relies on that change forcing a window
        // reload (see extension.ts) which disposes this provider. If live
        // provider switching is ever added, rebuild this on panel reveal too.
        this.workflows.clear();
        for (const wf of workflows) {
            this.workflows.set(wf.name, wf);
        }

        return workflows;
    }

    /**
     * Non-blocking warning shown when a Companion specify dispatch was downgraded
     * to the stock command because the spec-kit extension is missing
     * (FR-006/FR-007). Offers a one-click install without leaving the editor.
     */
    private warnFellBackToStock(root: string | undefined): void {
        this.outputChannel.appendLine(
            '[SpecEditor] Companion specify unavailable — spec-kit extension not installed; running stock speckit.specify.'
        );
        warnCompanionFallback(root);
    }

    /**
     * The highest-intent install moment: the user picked SpecKit Companion in
     * Create Spec but the spec-kit extension isn't installed. Presents the benefits
     * and a one-click install FIRST (no surprise install). Returns 'install'
     * (install kicked off — the caller aborts so no stock spec is silently made),
     * 'continue' (graceful stock downgrade), or 'cancel' (abort, create nothing).
     */
    private async promptCompanionInstallFirst(root: string | undefined): Promise<'install' | 'continue' | 'cancel'> {
        // Asked once. This is the only nudge that fires because the user asked for
        // something the extension provides, which is what earns it a modal — but a
        // modal that reappears after being answered is not asking, it is nagging.
        if (this.context.globalState.get<boolean>(
            ConfigKeys.globalState.companionDeclinedAtCreate, false)) {
            return 'continue';
        }
        reportInstallPromptShown('createSpec');
        const choice = await vscode.window.showInformationMessage(
            'SpecKit Companion adds full lifecycle capture, a fast-path for small changes, and hands-off Auto. Install it to enable the full workflow — or continue with standard SpecKit.',
            { modal: true },
            'Install SpecKit Companion',
            'Use SpecKit Instead',
        );
        if (choice === 'Install SpecKit Companion') {
            reportInstallPromptClicked('createSpec');
            this.installCompanion(root);
            return 'install';
        }
        if (choice === 'Use SpecKit Instead') {
            void this.context.globalState.update(
                ConfigKeys.globalState.companionDeclinedAtCreate, true);
            return 'continue';
        }
        return 'cancel';
    }

    /**
     * Non-blocking warning shown when Auto is requested but the spec-kit
     * extension is missing. Auto has no stock twin, so it is suppressed rather
     * than downgraded — the run does not start.
     */
    private warnAutoUnavailable(root: string | undefined): void {
        this.outputChannel.appendLine(
            '[SpecEditor] Companion auto unavailable — spec-kit extension not installed; Auto aborted.'
        );
        void vscode.window
            .showWarningMessage(
                'Auto needs the companion spec-kit extension, which is not installed — install it, then use Auto to build the whole spec hands-off.',
                'Install spec-kit Extension'
            )
            .then(choice => {
                if (choice === 'Install spec-kit Extension') {
                    this.installCompanion(root);
                }
            });
    }

    /**
     * Show the spec editor webview
     */
    public async show(prefill?: string, project?: string): Promise<void> {
        if (prefill) {
            this.offeredPrefill = prefill;
        }

        // If panel exists, just reveal it
        if (this.panel) {
            if (project) this.chooseProject(project);
            // A hidden panel has no live webview: it reloads on reveal and asks for init again.
            if (prefill && this.panel.visible) {
                this.postMessage({ type: 'prefill', content: prefill });
            } else if (prefill) {
                this.initPrefill = prefill;
            }
            this.panel.reveal();
            return;
        }

        this.initPrefill = prefill;
        this.chosenProject = project ?? getProjectRoot();

        // Create new session
        this.sessionId = generateSessionId();
        this.attachedImages.clear();
        this.outputChannel.appendLine(`[SpecEditor] Starting new session: ${this.sessionId}`);

        // Create webview panel
        this.panel = vscode.window.createWebviewPanel(
            'speckit.specEditor',
            'New spec',
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                enableFindWidget: true,
                retainContextWhenHidden: false,
                localResourceRoots: [
                    vscode.Uri.joinPath(this.context.extensionUri, 'apps', 'vscode', 'webview'),
                    vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview'),
                    this.context.globalStorageUri
                ]
            }
        );

        // Set HTML content
        this.panel.webview.html = this.getWebviewHtml(this.panel.webview);

        // Handle messages from webview
        this.panel.webview.onDidReceiveMessage(
            (message: SpecEditorToExtensionMessage) => this.handleMessage(message),
            undefined,
            this.context.subscriptions
        );

        // The builder can pick or build another workflow beside this form.
        const watchers = ['.specify/companion.yml', '.specify/extensions/companion/commands/*.md']
            .map(file => vscode.workspace.createFileSystemWatcher(`**/${file}`));
        for (const watcher of watchers) {
            watcher.onDidCreate(() => this.sendWorkflows());
            watcher.onDidChange(() => this.sendWorkflows());
            watcher.onDidDelete(() => this.sendWorkflows());
        }

        // Handle panel disposal
        this.panel.onDidDispose(() => {
            watchers.forEach(watcher => watcher.dispose());
            this.outputChannel.appendLine(`[SpecEditor] Panel disposed for session: ${this.sessionId}`);
            this.panel = undefined;
            this.sessionId = undefined;
            this.initPrefill = undefined;
            this.offeredPrefill = undefined;
            this.chosenProject = undefined;
        });
    }

    /**
     * Handle messages from the webview
     */
    private async handleMessage(message: SpecEditorToExtensionMessage): Promise<void> {
        this.outputChannel.appendLine(`[SpecEditor] Received message: ${message.type}`);

        switch (message.type) {
            case 'ready':
                await this.handleReady();
                break;

            case 'submit':
                await this.handleSubmit(message.content, message.images, message.workflow, message.chosenAs, message.project);
                break;

            case 'submitAuto':
                await this.handleSubmit(message.content, message.images, message.workflow, message.chosenAs, message.project, undefined, true);
                break;

            case 'submitCommand':
                await this.handleSubmit(message.content, message.images, message.workflow, message.chosenAs, message.project, message.command);
                break;

            case 'preview':
                await this.handlePreview();
                break;

            case 'attachImage':
                await this.handleAttachImage(message.name, message.size, message.dataUri);
                break;

            case 'removeImage':
                await this.handleRemoveImage(message.imageId);
                break;

            case 'cancel':
                await this.handleCancel(message.typed);
                break;

            case 'chooseProject':
                this.chooseProject(message.root);
                break;

            case 'confirmPrefill':
                await this.handleConfirmPrefill();
                break;

            case 'installSpecKitExtension':
                if (!this.isShown(message.project)) break;
                reportInstallPromptClicked(message.prompt?.kind === 'update' ? 'createSpecUpdate' : 'createSpec');
                this.installCompanion();
                break;

            case 'openReadme':
                void vscode.commands.executeCommand('speckit.companion.openReadme');
                break;

            case 'openWorkflowBuilder':
                void vscode.commands.executeCommand('speckit.companion.openPipelineBuilder', { projectRoot: this.project() });
                break;

            case 'dismissInstallBanner':
                await dismissInstallPrompt(this.context, message.prompt);
                break;
        }
    }

    /**
     * Handle webview ready - send initial data
     */
    private async handleReady(): Promise<void> {
        const prefill = this.initPrefill;
        this.initPrefill = undefined;
        if (getOpenProjects().length > 1 || this.project() !== getProjectRoot()) this.sendProjects();
        this.sendWorkflows(prefill);
        if (this.attachedImages.size > 0) {
            this.postMessage({
                type: 'restoreImages',
                images: Array.from(this.attachedImages.values(), image => ({
                    id: image.id, thumbnailUri: image.thumbnailDataUri, originalName: image.originalName,
                })),
            });
        }
    }

    private async handleConfirmPrefill(): Promise<void> {
        const content = this.offeredPrefill;
        if (!content) {
            return;
        }
        const choice = await vscode.window.showWarningMessage(
            'Replace the description you have typed with the idea?',
            { modal: true },
            'Replace'
        );
        if (choice === 'Replace') {
            this.postMessage({ type: 'prefill', content, replace: true });
        }
    }

    /** Whether the page still names the project in use; when it does not, it is brought up to date. */
    private isShown(shownProject: string | undefined): boolean {
        if (!shownProject || shownProject === this.project()) return true;
        this.sendProjects();
        this.sendWorkflows();
        this.postMessage({ type: 'error', message: 'The project you chose is no longer open. Check Project, then try again.' });
        return false;
    }

    /**
     * Handle spec submission
     */
    private async handleSubmit(content: string, imageIds: string[], workflowName: string, chosenAs: WorkflowChosenAs, shownProject: string | undefined, customCommand?: string, auto?: boolean): Promise<void> {
        if (!this.sessionId) {
            this.postMessage({ type: 'error', message: 'No active session' });
            return;
        }

        if (!content.trim()) {
            this.postMessage({ type: 'error', message: 'Spec content cannot be empty' });
            return;
        }

        // A not-installed Companion pick shows benefits + one-click install before any dispatch (Auto/custom opt out).
        if (!this.isShown(shownProject)) return;
        const root = this.project();
        const isOpen = () => root === getProjectRoot() || (root !== undefined && getOpenProjects().includes(root));
        if (!isOpen()) {
            this.postMessage({ type: 'error', message: `${this.shownName} has no Spec Kit files right now. Bring its .specify folder back, or choose another project.` });
            return;
        }
        const companionNeedsInstall =
            workflowName === COMPANION_WORKFLOW_NAME &&
            !auto &&
            !customCommand &&
            !(root ? isCompanionInstalled(root) : false);
        // The effective post-install-modal selection: what this spec actually runs,
        // seeded into its record and reported to telemetry (FR-009).
        let effectiveWorkflowName = workflowName;
        if (companionNeedsInstall) {
            const decision = await this.promptCompanionInstallFirst(root);
            // Nothing was posted yet, so the editor stays interactive on abort.
            if (decision === 'cancel') return;
            if (decision === 'install') {
                // Install kicked off (async); creating a stock spec now would silently run the wrong workflow. Abort — re-run once installed.
                void vscode.window.showInformationMessage('Installing SpecKit Companion — re-run New Spec once it finishes to use the Companion workflow.');
                return;
            }
            // decision === 'continue' → the user chose stock; proceed with the graceful downgrade.
            effectiveWorkflowName = SPECKIT_WORKFLOW_NAME;
        }

        try {
            this.postMessage({ type: 'submissionStarted' });
            this.outputChannel.appendLine(`[SpecEditor] Submitting spec with workflow: ${effectiveWorkflowName}, ${imageIds.length} images`);

            // Get selected workflow
            const workflow = this.workflows.get(effectiveWorkflowName) || this.workflows.get('speckit');
            if (!workflow) {
                throw new Error(`Workflow '${effectiveWorkflowName}' not found`);
            }

            // Get attached images
            const images = imageIds
                .map(id => this.attachedImages.get(id))
                .filter((img): img is AttachedImage => img !== undefined);

            const providerType = getConfiguredProviderType();

            // Warn if images attached but provider has limited support. OpenCode no
            // longer warns: its attached images are staged into a self-gitignored
            // workspace cache dir below so the sandboxed CLI can read them (#208).
            if (images.length > 0 && providerType === AIProviders.COPILOT) {
                vscode.window.showWarningMessage(
                    'GitHub Copilot CLI has limited image support. Images will be included as file references but may not be processed.'
                );
                this.outputChannel.appendLine('[SpecEditor] Warning: Copilot has limited image support');
            }

            const workspaceRoot = dispatchRoot(root);

            // Create temp file set
            const tempFileSet = await this.tempFileManager.createTempFileSet(
                this.sessionId,
                // An editor panel stays in the window's folder, so its prompt says where the spec goes.
                root === workspaceRoot ? content : `${content}\n\nCreate this spec in the project at ${root}, not in the folder this chat is open in.`,
                images
            );
            this.outputChannel.appendLine(`[SpecEditor] Created temp file set: ${tempFileSet.id}`);

            // OpenCode sandboxes reads to the project root and rejects the
            // globalStorage image paths the temp set references. Stage the images
            // into a self-gitignored workspace cache dir and rewrite the temp
            // markdown's image references to the in-workspace copies so the agent
            // reads an in-project path. Other providers read globalStorage fine, so
            // this is OpenCode-only; on no-workspace/failure it falls back to the
            // original references (the staging helper returns an empty map).
            if (images.length > 0 && providerType === AIProviders.OPENCODE) {
                const rewriteMap = await this.tempFileManager.stageImagesInWorkspace(
                    tempFileSet.id,
                    images,
                    tempFileSet.imageFilePaths,
                    root ? vscode.Uri.file(root) : undefined
                );
                if (Object.keys(rewriteMap).length > 0) {
                    await this.tempFileManager.rewriteImageRefsInFile(
                        tempFileSet.markdownFilePath,
                        rewriteMap
                    );
                    this.outputChannel.appendLine(
                        `[SpecEditor] Staged ${Object.keys(rewriteMap).length} image(s) in workspace for OpenCode`
                    );
                } else {
                    this.outputChannel.appendLine('[SpecEditor] OpenCode image staging skipped (no workspace or copy failed)');
                }
            }

            // Get AI provider and execute
            const provider = AIProviderFactory.getProvider(this.context, this.outputChannel);

            // Use custom command if provided, otherwise the workflow's specify command.
            // When the SpecKit Companion workflow is chosen, dispatch its specify
            // command — but guard the missing-extension case: downgrade to stock
            // speckit.specify (and warn) when the spec-kit extension is absent so a
            // Companion pick never dispatches an unresolvable /speckit.companion.*.
            let command = customCommand ? `/${customCommand}` : workflow.stepSpecify;
            if (auto) {
                // Auto has no stock twin, so a missing extension suppresses it (command: null) — warn and abort.
                const resolution = resolveDispatchForRoot(COMPANION_AUTO_COMMAND, workspaceRoot);
                if (!resolution.command) {
                    this.warnAutoUnavailable(workspaceRoot);
                    this.postMessage({ type: 'error', message: 'Auto needs the companion spec-kit extension, which is not installed.' });
                    return;
                }
                command = `/${formatCommandForProvider(resolution.command, undefined, workspaceRoot)}`;
            } else if (!customCommand && effectiveWorkflowName === COMPANION_WORKFLOW_NAME) {
                const resolution = resolveDispatchForRoot(COMPANION_SPECIFY_COMMAND, workspaceRoot);
                // specify always has a stock twin, so command is never suppressed (null) here.
                command = `/${formatCommandForProvider(resolution.command ?? 'speckit.specify', undefined, workspaceRoot)}`;
                if (resolution.fellBack) {
                    effectiveWorkflowName = SPECKIT_WORKFLOW_NAME;
                    this.warnFellBackToStock(workspaceRoot);
                }
            }

            // One id for the whole funnel: sent with spec.created/phase.dispatched
            // AND seeded into the new spec's record by the creation preamble, so
            // created → dispatched → completed join on the same id.
            const specInstanceId = crypto.randomUUID();

            // Seed the effective workflow name into `.spec-context.json` so
            // downstream step-resolution (getWorkflow) dispatches the right command
            // family for every step — the same value telemetry attributes, so the
            // on-disk record and the reported workflow can never diverge. The
            // minted id rides along so later events for this spec carry it too.
            const specContextInstruction = buildSpecifyCreationPreamble(effectiveWorkflowName, null, specInstanceId, workspaceRoot);
            if (specContextInstruction) {
                await this.tempFileManager.appendToMarkdownFile(
                    tempFileSet.markdownFilePath,
                    specContextInstruction
                );
            }

            const prompt = `${command} ${tempFileSet.markdownFilePath}`;
            this.outputChannel.appendLine(`[SpecEditor] Using command: ${command} (temp file: ${tempFileSet.markdownFilePath})`);

            if (!isOpen()) {
                throw new Error('the project you chose is no longer open.');
            }

            // Execute in terminal
            await provider.executeInTerminal(prompt, 'SpecKit - New Spec', { projectRoot: root });

            // Anonymous spec.created + phase.dispatched(specify), sharing the id
            // the preamble also seeds into the spec's record. Attribution is the
            // effective post-modal selection through the single shared coercer —
            // never sniffed from the dispatched command text (FR-009).
            reportSpecCreated({
                providerId: providerType,
                workflow: workflowTelemetryId(effectiveWorkflowName),
                specInstanceId,
                chosenAs,
                source: 'form',
            });
            // Specify is dispatched HERE (via Create Spec), not through the viewer rail
            // like plan/tasks/implement — so emit the same phase.dispatched event the
            // other three phases fire, or the funnel undercounts specify even though
            // every plan implies a prior specify.
            sendTelemetryEvent('phase.dispatched', {
                providerId: providerType,
                phase: WorkflowSteps.SPECIFY,
                specInstanceId,
            });

            // Mark as submitted
            await this.tempFileManager.markSubmitted(tempFileSet.id);

            // Clean up session images
            if (this.sessionId) {
                await this.tempFileManager.cleanupSession(this.sessionId);
            }

            this.postMessage({ type: 'submissionComplete' });

            // Close panel after short delay
            setTimeout(() => {
                this.panel?.dispose();
            }, 500);

        } catch (error) {
            this.outputChannel.appendLine(`[SpecEditor] Submit error: ${error}`);
            this.postMessage({
                type: 'error',
                message: `Failed to submit spec: ${error instanceof Error ? error.message : String(error)}`
            });
        }
    }

    /**
     * Handle preview request
     */
    private async handlePreview(): Promise<void> {
        // The preview is handled in the webview itself
        // This could be extended to generate server-side markdown rendering
        this.outputChannel.appendLine('[SpecEditor] Preview requested');
    }

    /**
     * Handle image attachment
     */
    private async handleAttachImage(
        name: string,
        size: number,
        dataUri: string
    ): Promise<void> {
        if (!this.sessionId) {
            this.postMessage({ type: 'error', message: 'No active session' });
            return;
        }

        try {
            const image = await this.tempFileManager.saveImage(
                this.sessionId,
                name,
                dataUri
            );

            this.attachedImages.set(image.id, image);
            this.outputChannel.appendLine(`[SpecEditor] Image saved: ${image.id} (${name})`);

            // Use data URI for thumbnail display (more reliable in webviews)
            this.postMessage({
                type: 'imageSaved',
                imageId: image.id,
                thumbnailUri: image.thumbnailDataUri,
                originalName: name
            });

        } catch (error) {
            this.outputChannel.appendLine(`[SpecEditor] Image attach error: ${error}`);
            this.postMessage({
                type: 'error',
                message: `Failed to attach image: ${error instanceof Error ? error.message : String(error)}`
            });
        }
    }

    /**
     * Handle image removal
     */
    private async handleRemoveImage(imageId: string): Promise<void> {
        const image = this.attachedImages.get(imageId);
        if (!image) {
            return;
        }

        try {
            await this.tempFileManager.deleteImage(image.filePath);
            this.attachedImages.delete(imageId);
            this.outputChannel.appendLine(`[SpecEditor] Image removed: ${imageId}`);

            this.postMessage({ type: 'imageRemoved', imageId });
        } catch (error) {
            this.outputChannel.appendLine(`[SpecEditor] Image remove error: ${error}`);
        }
    }

    /**
     * Handle cancel/close
     */
    private async handleCancel(typed?: boolean): Promise<void> {
        // A webview cannot show its own confirm dialog, so the question is asked here.
        if (typed) {
            const choice = await vscode.window.showWarningMessage(
                'Discard this spec? Your typed content will be lost.',
                { modal: true },
                'Discard'
            );
            if (choice !== 'Discard') return;
        }
        this.outputChannel.appendLine('[SpecEditor] Cancelled by user');
        this.panel?.dispose();
    }

    /**
     * Post a message to the webview
     */
    private postMessage(message: ExtensionToSpecEditorMessage): void {
        this.panel?.webview.postMessage(message);
    }

    /**
     * Generate HTML for the webview
     */
    private getWebviewHtml(webview: vscode.Webview): string {
        // Get URIs for webview resources
        const styleUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'spec-editor.css')
        );
        const scriptUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'spec-editor.js')
        );
        const codiconCssUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'codicons', 'codicon.css')
        );

        const nonce = generateNonce();

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy"
          content="default-src 'none';
                   style-src ${webview.cspSource} 'unsafe-inline';
                   script-src 'nonce-${nonce}';
                   img-src ${webview.cspSource} data: https:;
                   font-src ${webview.cspSource};">
    <link href="${styleUri}" rel="stylesheet">
    <link href="${codiconCssUri}" rel="stylesheet">
    <title>New spec</title>
</head>
<body>
    <div class="spec-editor" id="app" aria-busy="false">
        <main class="spec-editor-column">
            <header class="spec-editor-header">
                <h1>New spec</h1>
                <p>Describe your feature — or just paste a link — and the AI will generate the spec, plan, and tasks for it.</p>
            </header>

            <div class="spec-editor-content">
                <div id="installBannerSlot"></div>
                <div id="error-container" role="alert" aria-live="assertive"></div>

                <div class="workflow-row">
                    <div class="workflow-selector" id="projectSelector" style="display: none;">
                        <label class="workflow-selector-label" for="projectChoices">Project</label>
                        <select class="workflow-select" id="projectChoices"></select>
                    </div>
                    <div class="workflow-selector" id="workflowSelector" style="display: none;">
                        <label class="workflow-selector-label" id="workflowChoicesLabel" for="workflowChoices">Workflow</label>
                        <select class="workflow-select" id="workflowChoices"></select>
                    </div>
                </div>
                <div class="workflow-pitch" id="workflowPitch" hidden></div>

                <div class="editor-container">
                    <label class="editor-label" for="specContent">Describe the feature</label>
                    <p id="helperText" class="sr-only">Include the problem, who it affects, key requirements, and constraints. A Jira or GitHub link also works on its own.</p>
                    <textarea
                        class="spec-editor-textarea"
                        id="specContent"
                        aria-describedby="helperText charCount"
                        placeholder="Describe the problem, audience, and desired outcome — or paste a Jira/GitHub link."
                    ></textarea>
                    <div class="editor-footer-row">
                        <button class="attach-image-btn" id="attachImageBtn" aria-label="Attach image (or paste an image to attach)">
                            <span class="codicon codicon-file-media" aria-hidden="true"></span>
                            Attach image
                        </button>
                        <div class="char-count sr-only" id="charCount">0 / 50,000</div>
                    </div>
                    <div class="image-thumbnails" id="thumbnails"></div>
                    <div class="image-size-info" id="sizeInfo"></div>
                </div>
                <p class="process-note">Sends to <span id="assistantName">your assistant</span>.</p>
            </div>

            <footer class="spec-editor-actions">
                <div class="keyboard-hints" id="keyboardHints">
                    <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to submit • <kbd>Esc</kbd> to cancel
                </div>
                <div class="action-spacer"></div>
                <span id="commandButtons" style="display: none;"></span>
                <button class="btn-cancel" id="cancelBtn">Cancel</button>
                <button class="btn-secondary" id="autoBtn" title="Build the whole spec hands-off — specify → plan → tasks → implement → completed, no pauses" style="display: none;" disabled>Auto</button>
                <button class="btn-primary" id="submitBtn" disabled>Create spec</button>
            </footer>
        </main>

        <div class="sr-only" id="sr-status" role="status" aria-live="polite"></div>
    </div>

    <div class="loading-overlay" id="loadingOverlay" role="status" aria-live="polite" aria-hidden="true" style="display: none;">
        <div class="loading-spinner" aria-hidden="true"></div>
        <p class="loading-text">Creating your spec…</p>
    </div>

    <script nonce="${nonce}">
        const vscode = acquireVsCodeApi();
    </script>
    <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
    }
}
