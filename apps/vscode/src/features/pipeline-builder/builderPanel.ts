/**
 * The Workflow Builder panel.
 *
 * Shows the pipeline a build would produce — steps, phases, nodes, hooks, the
 * decision and where its verdicts route — and what this project changed from the
 * shipped default. Building and previewing run the same commands the palette
 * does, so there is one build in the product and not two.
 *
 * Read-mostly by design: the configuration is a file a person edits and reviews
 * in a pull request, so the panel opens it rather than pretending to own it.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {
    BuildReport,
    BuilderToExtensionMessage,
    ExtensionToBuilderMessage,
    HookType,
    HookWhen,
    PipelineGraphResult,
    PipelineStatus,
    StockStepRow,
    isGraphError,
    routeReads,
} from '../../protocol/pipeline';
import { createDispatcher, DispatcherMap } from '../../core/utils/dispatcher';
import { PROJECT_SETUP_COMMAND } from '../../core/constants';
import { getConfiguredPatterns } from '../../core/specDirectoryResolver';
import { getOpenProjects, getProjectRoot, isInWindow, onDidChangeOpenProjects, projectName } from '../../core/projectRoot';
import { nodeFile, readableNode, withOpening, withoutOpening } from './readableNode';
import { projectKind } from './projectKind';
import { SETUP_KINDS, SETUP_TABS, SetupKind, SetupRequest, SetupTab, setupCommand } from '../../protocol/setup';
import { readCatalog } from './specCatalogs';
import { missingCommands, setupRunner } from './setupRunner';
import { followIntegration } from '../../speckit/integrationProvider';
import { inSequence, resetSpecifyVersion, specifyVersion } from '../../speckit/specKitUpgrade';
import { detectShell } from '../../core/utils/shellDetection';
import { startRun } from '../workflow-runs/runCommands';
import { ignoreSpecs, readKeeping } from './keepingSpecs';
import { changeCheck, notInstalled, readInstalled, setupFile, unreadCatalogs } from './projectSetup';
import { SpecKitDetector } from '../../speckit/detector';
import { stockRefusal } from './stockGuard';
import { makeOverride, removeOverride } from './stockOverride';
import { addUserHook, removeUserHook, setHookEnabled, updateUserHook } from './stockHooks';
import { readHookRuns } from './hookRuns';
import { latestRun, reportHolds } from './latestRun';
import {
    extraSteps, formatStockCommands, hookableSteps, installedExtensions, readStockWorkflow, stockFileToOpen,
} from './stockWorkflow';
import { dispatchRoot, formatCommandForProvider } from '../../ai-providers/aiProvider';
import { readPipelineBuildState, COMPANION_CONFIG_REL } from '../specs/pipelineBuild';
import {
    readPipelineGraph,
    HookDraft,
    createStep,
    createWorkflow,
    resolveConfigWriteScript,
    resolveConfigRepairScript,
    applyRepair,
    resolveGraphScript,
    restoreDecision,
    writeDecision,
    writeHook,
    moveHook,
    removeHook,
    writeNodeOrder,
    writePhases,
    writeTemplateSection,
    writeWorkflow,
} from '../specs/pipelineGraph';

const VIEW_TYPE = 'speckit.pipelineBuilder';
const BUILD_COMMAND = 'speckit.companion.buildPipeline';

/** Mirrors `PROJECT_NODES_REL` in `_command_parts.py` — a project's own nodes. */
const PROJECT_NODES_REL = path.join('.specify', 'companion', 'nodes');

/** Stock Spec Kit's own extension registry — the one file this board edits there. */
const EXTENSIONS_REL = path.join('.specify', 'extensions.yml');

/** Mirrors `WORKFLOWS_REL` / `SHIPPED_WORKFLOW` in build-pipeline.py. */
const WORKFLOWS_REL = path.join('.specify', 'companion', 'workflows');
const SHIPPED_WORKFLOW = 'shipped';

/** Whether this workspace has already read the line explaining what the board is. */
const FIRST_RUN_SEEN = 'speckit.pipelineBuilder.firstRunSeen';

/** A workflow named as the header names it, so a status reads like the switcher. */
function workflowLabel(name: string): string {
    if (name === '') { return 'This project'; }
    if (name === SHIPPED_WORKFLOW) { return 'Default'; }
    return name;
}

/** One file a write changed; null is a file that was not there. */
interface FileChange { file: string; before: string | null; after: string | null }

function textOf(file: string): string | null {
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function putBack({ file, before, after }: FileChange): void {
    if (before === after) { return; }
    if (textOf(file) !== after) { throw new Error(`${path.basename(file)} changed since`); }
    if (before === null) { fs.rmSync(file, { force: true }); }
    else { fs.writeFileSync(file, before, 'utf8'); }
}

/** What the form's one value means for each kind: a skill's note rides in `text`. */
function hookContent(type: HookType, value: string, note?: string):
Omit<HookDraft, 'when' | 'anchor' | 'editIndex'> {
    if (type === 'skill' || type === 'node') {
        return note ? { type, ref: value, text: note } : { type, ref: value };
    }
    return type === 'command' ? { type, run: value } : { type, text: value };
}

function read(file: string): string | null {
    try { return fs.readFileSync(file, 'utf8'); } catch { return null; }
}

function nonce(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let out = '';
    for (let i = 0; i < 32; i++) { out += chars.charAt(Math.floor(Math.random() * chars.length)); }
    return out;
}

export class PipelineBuilderPanel {
    private static current: PipelineBuilderPanel | undefined;

    private readonly disposables: vscode.Disposable[] = [];

    /** The way back from the last write, while the status line still offers it. */
    private pendingUndo: { token: string; run: () => Promise<void> } | null = null;

    /** Which installed stock workflow the board is drawing. */
    private drawing: string | undefined;

    private readonly runs = latestRun();

    /** Project setup has been open here, so a redraw reads what it lists again. */
    private setupRead = false;
    /** A write to `.gitignore` is under way. */
    private ignoring = false;
    /** Whether `specify` is on this machine, asked each time the window opens. */
    private hasCli = true;
    private cliVersion = '';
    private unsupported: SetupKind[] = [];

    private catalogs = unreadCatalogs();
    private get runner() { return setupRunner(this.workspaceRoot); }

    /** The report the panel shows now, so a redraw can tell whether it still holds. */
    private report: BuildReport | null = null;
    /** The last graph drawn, so a status line can name a node the way its card does. */
    private drawn: PipelineGraphResult | null = null;
    /** Names this board's page: the last one stays clickable until the new one loads. */
    private readonly page = nonce();
    private hasDraft = false;
    /** Replaced by another project's board, or closed: a write still running must not draw here. */
    private retired = false;
    /** The page has asked for its first data, so it hears what is posted. */
    private listening = false;

    private constructor(
        private readonly panel: vscode.WebviewPanel,
        private readonly context: vscode.ExtensionContext,
        private readonly outputChannel: vscode.OutputChannel,
        private readonly workspaceRoot: string,
        private readonly fromMenu = false,
        private setupWanted?: SetupTab,
    ) {
        this.panel.webview.html = this.html();
        this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
        // A handler that throws — a command that failed, a file that would not
        // open — must not become an unhandled rejection. It is one action that
        // did not work, and the panel stays usable for the next one.
        this.panel.webview.onDidReceiveMessage(
            message => this.route(message as BuilderToExtensionMessage).catch(
                (err: unknown) => this.outputChannel.appendLine(
                    `[PipelineBuilder] ${(message as { type: string }).type} failed: ${err}`)),
            null,
            this.disposables,
        );

        // Rebuilding elsewhere, or editing the configuration, should be visible
        // here without anyone remembering to refresh. Every input a build reads,
        // not only `companion.yml`: while a named workflow is in force the
        // panel's own writes go to its file instead, so watching the one file
        // left the board showing a configuration nobody was running.
        for (const pattern of [
            '.specify/companion.yml',
            '.specify/companion/nodes/**/*.md',
            '.specify/companion/workflows/**/*.yml',
            '.specify/companion/fragments/**/*.md',
            '.specify/templates/**/*.md',
            // The stock board's own inputs, and the directory whose arrival
            // turns a stock project into a Companion one.
            '.specify/extensions.yml',
            '.specify/workflows/**/*.{yml,yaml}',
            '.specify/presets/**/preset.yml',
            '.specify/presets/.registry',
            '.specify/extensions/.registry',
            '.specify/bundle-records.json',
            '.specify/integration.json',
            '.specify/integrations/*.json',
            '.gitignore',
            '.specify/workflows/workflow-registry.json',
            '.specify/extensions/companion/**',
        ]) {
            const watcher = vscode.workspace.createFileSystemWatcher(
                new vscode.RelativePattern(workspaceRoot, pattern),
            );
            watcher.onDidChange(() => void this.send(), null, this.disposables);
            watcher.onDidCreate(() => void this.send(), null, this.disposables);
            watcher.onDidDelete(() => void this.send(), null, this.disposables);
            this.disposables.push(watcher);
        }
        this.disposables.push(onDidChangeOpenProjects(() => this.followOpenProjects()));
    }

    static show(
        context: vscode.ExtensionContext, outputChannel: vscode.OutputChannel, project?: string, setup?: SetupTab,
    ): void {
        const workspaceRoot = project ?? getProjectRoot();
        if (!workspaceRoot) {
            void vscode.window.showWarningMessage(setup
                ? 'Open a project folder to set it up.' : 'Open a workspace folder to see its workflow.');
            return;
        }
        const shown = PipelineBuilderPanel.current;
        if (shown) {
            shown.panel.reveal();
            if (project && project !== shown.workspaceRoot) { void shown.choose(project, setup); return; }
            if (setup) { shown.openSetup(setup); }
            void shown.send();
            return;
        }
        const panel = vscode.window.createWebviewPanel(
            VIEW_TYPE,
            'Workflow Builder',
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                enableFindWidget: true,
                retainContextWhenHidden: true,
                localResourceRoots: ['dist', 'assets'].map(dir => vscode.Uri.file(path.join(context.extensionPath, dir))),
            },
        );
        PipelineBuilderPanel.current = new PipelineBuilderPanel(
            panel, context, outputChannel, workspaceRoot, false, setup);
    }

    private openSetup(tab: SetupTab): void {
        this.setupWanted = this.listening ? undefined : tab;
        if (this.listening) { void this.post({ type: 'openSetup', tab }); }
    }

    /** A new board on the same tab, so a write already queued still finishes in the project it was made for. */
    private switchTo(root: string, fromMenu = false, setup?: SetupTab): void {
        this.retire();
        PipelineBuilderPanel.current = new PipelineBuilderPanel(
            this.panel, this.context, this.outputChannel, root, fromMenu, setup);
    }

    /** The person asked for another project, so an unsaved edit is theirs to keep. */
    private async choose(root: string, setup?: SetupTab): Promise<void> {
        if (this.hasDraft) {
            const action = 'Discard and switch';
            const choice = await vscode.window.showWarningMessage(
                `Show ${projectName(root)} in the Workflow Builder?`,
                { modal: true, detail: 'What you are editing is not saved.' }, action);
            if (choice !== action || this.retired) { return; }
        }
        this.switchTo(root, true, setup);
    }

    private followOpenProjects(): void {
        const next = getProjectRoot();
        // An unsaved edit keeps the board of a folder that left, until it is saved or dropped.
        if (!next || this.hasDraft || isInWindow(this.workspaceRoot)) { this.sendProjects(); return; }
        this.switchTo(next);
        void vscode.window.showInformationMessage(
            `${path.basename(this.workspaceRoot)} is no longer open in this window. The Workflow Builder shows ${projectName(next)}.`);
    }

    private sendProjects(): void {
        const projects = [...new Set([...getOpenProjects(), this.workspaceRoot])].map(root => ({
            root, name: projectName(root),
            ...(projectKind(root) === 'stock' ? {} : { buildState: readPipelineBuildState(root).kind }),
        }));
        void this.post({ type: 'projects', projects, project: this.workspaceRoot });
    }

    private readonly handlers: DispatcherMap<BuilderToExtensionMessage, []> = {
        ready: async () => {
            this.listening = true;
            if (this.setupWanted) { this.openSetup(this.setupWanted); }
            await this.send();
        },
        readSetup: async () => {
            this.setupRead = true;
            this.runner.onChange = () => void this.sendSetup();
            this.hasCli = await SpecKitDetector.getInstance().checkCliInstalled();
            resetSpecifyVersion();
            const [version, unsupported] = await Promise.all([specifyVersion(), this.hasCli ? missingCommands() : []]);
            this.cliVersion = version?.cli ?? '';
            this.unsupported = unsupported;
            await this.sendSetup();
            await this.readCatalogs();
        },
        openSetupFile: async message => {
            const file = setupFile(this.workspaceRoot, message.kind, message.id);
            if (!file) { this.say('That is not installed in this project any more.'); return; }
            await vscode.window.showTextDocument(vscode.Uri.file(file));
        },
        upgradeSpecKit: async () => { await vscode.commands.executeCommand('speckit.upgradeCli'); },
        installSpecKit: async () => { await vscode.commands.executeCommand('speckit.installCli'); },
        selectProject: async message => {
            if (message.root !== this.workspaceRoot && getOpenProjects().includes(message.root)) {
                await this.choose(message.root);
            }
        },
        draft: message => {
            this.hasDraft = message.open;
            if (!message.open && !isInWindow(this.workspaceRoot)) { this.followOpenProjects(); }
        },
        readProjects: () => this.sendProjects(),
        readHookRuns: async () => {
            await this.post({ type: 'hookRuns', answer: await readHookRuns(this.workspaceRoot) });
        },
        changeSetup: message => this.changeSetup(message),
        showSetupTerminal: () => this.runner.showTerminal(),
        clearSetupChange: () => this.runner.clear(),
        runWorkflow: async ({ id, values }) => {
            const item = readInstalled(this.workspaceRoot).workflow.find(entry => entry.id === id);
            if (!item?.inputs || !item.enabled) { this.say('That workflow is not here to run any more.'); return; }
            try {
                await startRun(this.context, this.workspaceRoot, id, values);
            } catch (error) {
                void vscode.window.showWarningMessage(error instanceof Error ? error.message : String(error));
            }
        },
        ignoreSpecs: async ({ shown }) => {
            if (this.ignoring) { return; }
            this.ignoring = true;
            try {
                const { git, kept } = await this.keeping();
                if (git && kept.length && kept.join() === shown.join()) { ignoreSpecs(this.workspaceRoot, kept); }
                else { this.say('The specs folders changed since you were asked. Look at them again.'); }
            } catch (error) {
                this.say(`The specs folder could not be ignored: ${error instanceof Error ? error.message : String(error)}.`);
            } finally {
                this.ignoring = false;
            }
            await this.sendSetup();
        },
        readSetupCatalogs: () => this.readCatalogs(true),
        openSetupLink: async message => {
            const { available, listed } = this.catalogs[message.kind];
            const repository = [...available, ...listed].find(item => item.id === message.id)?.repository;
            if (repository) { await vscode.env.openExternal(vscode.Uri.parse(repository)); }
        },
        build: () => this.run(BUILD_COMMAND),
        preview: () => this.run('speckit.companion.previewPipelineBuild'),

        openConfig: async () => {
            const file = path.join(this.workspaceRoot, COMPANION_CONFIG_REL);
            if (!fs.existsSync(file)) {
                this.say('This project has no companion.yml yet, so it runs the default workflow.');
                return;
            }
            await vscode.window.showTextDocument(vscode.Uri.file(file));
        },

        openNode: async message => {
            const node = this.nodeSource(message.command, message.nodeId);
            if (node) {
                await vscode.window.showTextDocument(vscode.Uri.file(node));
                return;
            }
            await this.openInBuiltCommand(message.command, message.nodeId);
        },

        readNode: async message => {
            await this.sendBody(message.command, message.nodeId);
        },

        readFrame: async message => {
            await this.sendBody(message.command, '_frame');
        },

        /**
         * Save edited instructions, which is what makes the node yours.
         *
         * There is no separate "make it mine" step any more. Editing a shipped
         * node writes the project's own copy of it; the act and the consequence
         * are the same thing, rather than a button you had to press first and a
         * file you then had to find. The shipped sources are never touched.
         */
        saveNode: async message => {
            const source = this.nodeSource(message.command, message.nodeId);
            if (!source) {
                this.say(`Cannot find ${message.nodeId} to save over.`);
                return;
            }
            // The metadata is the build's — id, kind, reads, writes — so it is
            // carried across rather than left to the edit to reproduce.
            const text = fs.readFileSync(source, 'utf8');
            const { meta } = readableNode(text);
            const body = message.nodeId === '_frame'
                ? withoutOpening(message.body, this.opening(message.command), text) : message.body;
            const own = this.projectNodePath(message.command, message.nodeId);
            const before = textOf(own);
            const after = nodeFile(meta, body);
            const token = `save:${message.command}:${message.nodeId}`;
            fs.mkdirSync(path.dirname(own), { recursive: true });
            fs.writeFileSync(own, after, 'utf8');
            await this.send();
            await this.sendBody(message.command, message.nodeId);
            this.sayStatus({
                tone: 'done',
                text: before === null ? `${message.nodeId} is yours now` : `Your copy of ${message.nodeId} is saved`,
                detail: 'Build to apply',
                undo: { token },
            });
            this.offerUndo(token, async () => {
                putBack({ file: own, before, after });
                await this.send();
                await this.sendBody(message.command, message.nodeId);
            });
        },

        // One write, not two. The order says when a node runs and the phase says
        // where it sits, and each is validated against the other as it currently
        // stands — so whichever went first was refused for disagreeing with the
        // half that had not moved yet, and the whole gesture failed with the file
        // untouched. Sending both lets the writer check the pair it is given.
        addNode: async message => {
            await this.write(
                script => writePhases(
                    script, this.workspaceRoot, message.command, message.phases,
                    undefined, message.order),
                'Adding a node',
                {
                    tone: 'done',
                    text: `${message.nodeId} runs in ${message.command}`,
                    detail: 'Build to apply',
                });
        },

        useVariant: async message => {
            await this.write(
                script => writePhases(
                    script, this.workspaceRoot, message.command, message.phases,
                    // A node id is a hook anchor. Swapping the node renames it,
                    // and a hook left on the old id is warned about and skipped
                    // — so work attached to the block you replaced would quietly
                    // stop running. The carry a phase rename already does.
                    { from: message.replaces, to: message.variant },
                    message.order),
                'Replacing the block',
                {
                    tone: 'done',
                    text: `${message.command} runs ${message.variant} in place of ${message.replaces}`,
                    detail: 'Build to apply',
                });
        },

        setTemplateSection: async message => {
            await this.write(
                script => writeTemplateSection(
                    script, this.workspaceRoot, message.command,
                    message.heading, message.fragment),
                'Changing the template',
                {
                    tone: 'done',
                    text: message.fragment
                        ? `${message.heading} now uses ${message.fragment}`
                        : `${message.heading} is back to the default section`,
                    detail: 'Build to apply',
                });
        },

        replaceStep: async message => {
            const step = `${message.command}-ours`;
            const own = this.projectNodePath(message.command, step);
            // Whether this call is what created it, so a refusal can take back
            // exactly what it left. A seed written and then not referenced is a
            // file the project never asked for, and it goes on to appear in the
            // picker as a node of yours.
            const seeded = !fs.existsSync(own);
            if (seeded) {
                // Seeded from what the step says today, because "use theirs
                // instead" almost always means "adapt from ours".
                const seed = this.stepInstructions(message.command);
                fs.mkdirSync(path.dirname(own), { recursive: true });
                fs.writeFileSync(own, seed, 'utf8');
            }
            // The document stays on an undo: it opens in the editor, so it may hold typed text by then.
            const written = await this.writeUndoable(
                `replace:${message.command}`,
                script => writePhases(script, this.workspaceRoot, message.command,
                    [{ name: `our ${message.command}`, nodes: [step] }],
                    undefined, [step]),
                'Replacing the step',
                {
                    tone: 'done',
                    text: `${message.command} runs one document of yours`,
                    detail: 'Build to apply',
                });
            if (!written) {
                if (seeded) {
                    try { fs.rmSync(own); } catch { /* it was never ours to clean */ }
                    await this.send();
                }
                return;
            }
            await vscode.window.showTextDocument(vscode.Uri.file(own));
        },

        /**
         * Give a node back to the shipped one.
         *
         * Only meaningful when there IS a shipped one. Every node the project
         * wrote is marked `replaced`, which included the single document a step
         * was handed to — so the panel offered "use the shipped node" on a node
         * that exists nowhere else, deleted the only copy, and left the
         * configuration ordering a file that was gone. The pipeline then read as
         * broken, with no way back from inside the panel.
         */
        restoreNode: async message => {
            const own = this.projectNodePath(message.command, message.nodeId);
            if (!fs.existsSync(own)) { return; }
            if (!this.shippedNodePath(message.command, message.nodeId)) {
                this.say(`${message.nodeId} has no default version, so there is `
                    + 'nothing to give it back to. Use "Remove from the run" to stop '
                    + 'running it, which keeps the file.');
                return;
            }
            // The only copy, so it is held until the next write rather than lost.
            // The panel forgets it on close; the trash is where it survives that.
            const held = fs.readFileSync(own, 'utf8');
            const token = `restore:${message.command}:${message.nodeId}`;
            const ok = await this.write(
                async () => {
                    await vscode.workspace.fs.delete(
                        vscode.Uri.file(own), { useTrash: true });
                    return null;
                },
                'Giving a node back',
                {
                    tone: 'done',
                    text: `${this.named(message.command, message.nodeId)} runs the default node again`,
                    detail: 'Your copy went to the trash',
                    undo: { token },
                });
            if (!ok) { return; }
            this.offerUndo(token, async () => {
                fs.mkdirSync(path.dirname(own), { recursive: true });
                fs.writeFileSync(own, held, 'utf8');
            });
        },

        reorderNodes: async message => {
            await this.write(
                script => writeNodeOrder(
                    script, this.workspaceRoot, message.command, message.order),
                'Reordering',
                {
                    tone: 'done',
                    text: `${message.command} runs in a new order`,
                    detail: 'Build to apply',
                });
        },

        removeHook: async message => {
            await this.writeUndoable(
                `remove-hook:${message.command}:${message.when}:${message.anchor}:${message.index}`,
                script => removeHook(script, this.workspaceRoot, message.command,
                    message.when, message.anchor, message.index),
                'Removing a hook',
                {
                    tone: 'done',
                    text: `Hook removed ${message.when} ${this.named(message.command, message.anchor)}`,
                    detail: 'Build to apply',
                });
        },

        setPhases: async message => {
            await this.write(
                script => writePhases(
                    script, this.workspaceRoot, message.command, message.phases,
                    message.renamed),
                'Regrouping the phases',
                {
                    tone: 'done',
                    text: message.renamed
                        ? `${message.renamed.from} is now called ${message.renamed.to}`
                        : `${message.command} is grouped differently`,
                    detail: 'Build to apply',
                });
        },

        addHook: async message => {
            await this.write(script => writeHook(script, this.workspaceRoot, message.command, {
                ...hookContent(message.hookType, message.value, message.note),
                when: message.when, anchor: message.anchor, editIndex: message.editIndex,
            }), 'Attaching work',
            {
                tone: 'done',
                text: message.editIndex === undefined
                    ? `Hook added ${message.when} ${this.named(message.command, message.anchor)}`
                    : `Hook changed ${message.when} ${this.named(message.command, message.anchor)}`,
                detail: 'Build to apply',
            });
        },

        moveHook: async message => {
            const { from, to } = message;
            const along = from.when === to.when && from.anchor === to.anchor;
            await this.write(
                script => moveHook(script, this.workspaceRoot, message.command, from, to,
                    message.hook
                        ? hookContent(message.hook.hookType, message.hook.value, message.hook.note)
                        : undefined),
                'Moving a hook',
                {
                    tone: 'done',
                    text: along
                        ? `Hook moved ${(to.index ?? Infinity) < from.index ? 'up' : 'down'} `
                            + `${to.when} ${this.named(message.command, to.anchor)}`
                        : `Hook moved to ${to.when} ${this.named(message.command, to.anchor)}`,
                    detail: 'Build to apply',
                });
        },

        selectWorkflow: async message => {
            await this.write(
                script => writeWorkflow(script, this.workspaceRoot, message.name),
                'Switching workflows',
                {
                    tone: 'done',
                    text: `${workflowLabel(message.name)} is selected`,
                    detail: 'It runs after Build',
                });
        },

        repair: async message => {
            // Not routed through `write`: that resolves the writer, and a repair
            // runs its own script. The shape it reports back is the same.
            const script = resolveConfigRepairScript(
                this.workspaceRoot, this.context.extensionPath);
            if (!script) {
                this.say('Repairing needs the companion spec-kit extension.');
                return;
            }
            const refused = await applyRepair(script, this.workspaceRoot, message.repairId);
            await this.send();
            if (refused) { this.say(refused); return; }
            this.sayStatus({
                tone: 'done',
                text: 'The configuration reads again',
                detail: 'Build to apply',
            });
        },

        newStep: async message => {
            const made = await this.write(
                script => createStep(script, this.workspaceRoot, message.name,
                    message.label, message.after, message.writes),
                'Adding a step');
            if (!made) { return; }
            // Its one authoring node is the thing to edit, and it is seeded with
            // a placeholder — opening it is what makes the new step real rather
            // than a column saying nothing.
            await vscode.window.showTextDocument(vscode.Uri.file(path.join(
                this.workspaceRoot, PROJECT_NODES_REL, message.name,
                `${message.name}-work.md`)));
        },

        /**
         * Stop running a node, keeping the file.
         *
         * The order and the grouping move together, the way adding one does —
         * a node in the order with no phase is a pipeline that contradicts
         * itself. Nothing is deleted, so it stays on offer under "Add node".
         */
        removeNode: async message => {
            const before = await this.stepShape(message.command);
            const token = `remove:${message.command}:${message.nodeId}`;
            const ok = await this.write(
                script => writePhases(
                    script, this.workspaceRoot, message.command, message.phases,
                    undefined, message.order),
                'Removing a node',
                {
                    tone: 'done',
                    text: `${this.named(message.command, message.nodeId)} no longer runs in ${message.command}`,
                    detail: 'Build to apply',
                    // Promised only when there is a shape to put back.
                    undo: before ? { token } : undefined,
                });
            if (ok && before) {
                this.offerUndo(token, async () => {
                    await this.write(
                        script => writePhases(
                            script, this.workspaceRoot, message.command, before.phases,
                            undefined, before.order),
                        'Putting the node back');
                });
            }
        },

        /** Move a node without dragging it — the only route there was a mouse. */
        moveNode: async message => {
            await this.write(
                script => writePhases(
                    script, this.workspaceRoot, message.command, message.phases,
                    undefined, message.order),
                'Moving a node',
                {
                    tone: 'done',
                    text: message.phase
                        ? `${this.named(message.command, message.nodeId)} moved to ${message.phase} in ${message.command}`
                        : `${this.named(message.command, message.nodeId)} moved in ${message.command}`,
                    detail: 'Build to apply',
                });
        },

        /**
         * Switch one of stock Spec Kit's extension hooks on or off.
         *
         * The only edit this board makes on a stock project, because it is the
         * only switch stock Spec Kit itself offers in a file it owns.
         */
        setStockHook: async message => {
            const file = path.join(this.workspaceRoot, EXTENSIONS_REL);
            const text = read(file);
            if (text === null) {
                this.say('This project has no .specify/extensions.yml to change.');
                return;
            }
            const result = setHookEnabled(text, message);
            if ('error' in result) { this.say(result.error); return; }
            fs.writeFileSync(file, result.text, 'utf8');
            await this.send();
            this.sayStatus({
                tone: 'done',
                text: `${message.step} ${message.when} hook is `
                    + `${message.enabled ? 'on' : 'off'}`,
                detail: 'Saved to .specify/extensions.yml',
            });
        },

        /**
         * Attach, change or take away the person's own hook on a stock step.
         *
         * Only entries naming no installed extension: an extension rewrites
         * its own on every install, so an edit there would not last.
         */
        addStockHook: message => this.writeUserHook(
            message.step, true,
            (text, installed) => addUserHook(text, message.step, message.when, message.hook, installed),
            `${message.hook.command.trim()} runs ${message.when} ${message.step}`),
        updateStockHook: message => this.writeUserHook(
            message.step, false,
            (text, installed) => updateUserHook(text!, message, message.hook, installed),
            `${message.step} ${message.when} hook changed`),
        removeStockHook: message => this.writeUserHook(
            message.step, false,
            (text, installed) => removeUserHook(text!, message, installed),
            `${message.step} ${message.when} hook removed`,
            `remove-hook:${message.step}:${message.when}:${message.index}`),

        /**
         * Open one of the stock files the board drew, in an editor.
         *
         * A template is the project's to edit, and an editor is where that is
         * done — the panel reads nothing back and writes nothing here.
         */
        openStockFile: async message => {
            const file = stockFileToOpen(this.workspaceRoot, message.path, this.drawing);
            if (!file) {
                this.say('That file is not one this board drew.');
                return;
            }
            await vscode.window.showTextDocument(vscode.Uri.file(file));
        },

        viewStockFile: async message => {
            const file = stockFileToOpen(this.workspaceRoot, message.path, this.drawing);
            if (!file) {
                this.say('That file is not one this board drew.');
                return;
            }
            await vscode.window.showTextDocument(vscode.Uri.file(file));
            await vscode.commands.executeCommand('workbench.action.files.setActiveEditorReadonlyInSession');
        },

        overrideStockTemplate: async message => {
            const result = makeOverride(this.workspaceRoot, message.path, this.drawing);
            if ('error' in result) { this.say(result.error); return; }
            await this.send();
            await vscode.window.showTextDocument(vscode.Uri.file(result.file));
        },

        removeStockOverride: async message => {
            const result = await removeOverride(this.workspaceRoot, message.path, async relative => {
                const action = 'Remove override';
                const choice = await vscode.window.showWarningMessage(
                    `Remove ${relative}?`,
                    { modal: true, detail: 'Spec Kit goes back to the next layer down.' }, action);
                return choice === action;
            }, this.drawing);
            if (!result) { return; }
            if ('error' in result) { this.say(result.error); return; }
            await this.send();
        },

        /**
         * Draw another installed workflow.
         *
         * Which workflow a run takes is Spec Kit's to decide when the run
         * starts, and its registry records no active one — so this changes
         * which one the board is reading, and no file.
         */
        selectStockWorkflow: async message => {
            const known = readStockWorkflow(this.workspaceRoot)
                .workflows.some(choice => choice.id === message.id);
            if (!known) {
                this.say(`${message.id} is not installed in this project.`);
                return;
            }
            this.drawing = message.id;
            await this.send();
        },

        runStockCommand: async () => {
            await vscode.commands.executeCommand('speckit.constitution', this.workspaceRoot);
        },

        installCompanion: async () => {
            await vscode.commands.executeCommand('speckit.companion.installSpecKitExtension', this.workspaceRoot);
        },

        /**
         * Change where one verdict routes.
         *
         * Taken back the way a node removal is: the routing as it stands is
         * read before the write, and the undo writes that back. Which half of
         * a verdict a project had changed is not recoverable from the file
         * afterwards — an override and a declaration read identically once the
         * override is there — so it has to be held.
         */
        setDecision: async message => {
            const before = await this.verdictShape(
                message.command, message.node, message.verdict);
            const token = `decision:${message.command}:${message.node}:${message.verdict}`;
            const ok = await this.write(
                script => writeDecision(
                    script, this.workspaceRoot, message.command, message.node,
                    message.verdict, message.folds, message.warns),
                'Changing where a verdict routes',
                {
                    tone: 'done',
                    text: `${message.node} = ${message.verdict} ${routeReads(
                        message.folds, message.warns)}`,
                    detail: 'Build to apply',
                    undo: before ? { token } : undefined,
                });
            if (ok && before) { this.offerUndo(token, () => this.putVerdictBack(message, before)); }
        },

        restoreDecision: async message => {
            const before = await this.verdictShape(
                message.command, message.node, message.verdict);
            const token = `decision:${message.command}:${message.node}:${message.verdict}`;
            const ok = await this.write(
                script => restoreDecision(script, this.workspaceRoot, message.command,
                    message.node, message.verdict),
                'Giving a verdict back',
                {
                    tone: 'done',
                    text: `${message.node} = ${message.verdict} is back to its default routing`,
                    detail: 'Build to apply',
                    undo: before ? { token } : undefined,
                });
            if (ok && before) { this.offerUndo(token, () => this.putVerdictBack(message, before)); }
        },

        /** Read once. The panel does not say it again in this workspace. */
        dismissFirstRun: async () => {
            await this.context.workspaceState?.update(FIRST_RUN_SEEN, true);
            await this.send();
        },

        undo: async message => {
            const held = this.pendingUndo;
            if (!held || held.token !== message.token) {
                this.say('That change can no longer be taken back.');
                return;
            }
            try {
                await held.run();
            } catch (err) {
                // Kept, not cleared: this is the only copy of what was undone,
                // and dropping it on a failed restore loses the file for good.
                this.say(`Could not take that back: ${err instanceof Error ? err.message : err}`);
                return;
            }
            this.pendingUndo = null;
            await this.send();
            this.sayStatus(null);
        },

        newWorkflow: async message => {
            const made = await this.write(
                script => createWorkflow(script, this.workspaceRoot, message.name, message.from),
                'Creating a workflow',
                {
                    tone: 'done',
                    text: `${message.name} created from ${workflowLabel(message.from)}`,
                    detail: 'It is selected, and runs after Build',
                });
            if (!made) { return; }
            await vscode.window.showTextDocument(vscode.Uri.file(path.join(
                this.workspaceRoot, WORKFLOWS_REL, `${message.name}.yml`)));
        },
    };

    /**
     * Run one configuration write and redraw.
     *
     * Everything the panel changes goes through here so a refusal comes back to
     * the panel as a notice rather than a toast the panel cannot see — this view
     * is meant to run outside VS Code, where there is nothing to show a toast on.
     */
    private write(
        run: (script: string) => Promise<string | null>,
        what: string,
        status?: PipelineStatus,
    ): Promise<boolean> {
        // One at a time: each write reads the file the previous one left, so two quick moves cannot both read the old file.
        // Per project, since a board left and opened again is a new one.
        const before = PipelineBuilderPanel.writing.get(this.workspaceRoot) ?? Promise.resolve();
        const turn = before.then(() => this.writeNow(run, what, status));
        PipelineBuilderPanel.writing.set(this.workspaceRoot, turn.catch(() => undefined));
        return turn;
    }

    /** A configuration write whose undo puts the file's exact text back, comments and all. */
    private async writeUndoable(
        token: string,
        run: (script: string) => Promise<string | null>,
        what: string,
        status: PipelineStatus,
    ): Promise<boolean> {
        let change: FileChange | undefined;
        const ok = await this.write(async script => {
            const config = path.join(this.workspaceRoot, COMPANION_CONFIG_REL);
            const selection = textOf(config);
            const graphScript = resolveGraphScript(this.workspaceRoot, this.context.extensionPath);
            const graph = graphScript && await readPipelineGraph(graphScript, this.workspaceRoot);
            if (!graph || isGraphError(graph) || !graph.workflows || textOf(config) !== selection) { return run(script); }
            const name = graph.workflows.active;
            const file = name ? path.join(this.workspaceRoot, WORKFLOWS_REL, `${name}.yml`) : config;
            const before = name ? textOf(file) : selection;
            const refused = await run(script);
            if (!name || textOf(config) === selection) { change = { file, before, after: textOf(file) }; }
            return refused;
        }, what, { ...status, undo: { token } });
        const written = change;
        if (ok && written) {
            this.offerUndo(token, async () => {
                await PipelineBuilderPanel.writing.get(this.workspaceRoot);
                putBack(written);
            });
        } else if (ok) {
            this.sayStatus(status);
        }
        return ok;
    }

    /** A node's display name, a phase or step by its own name, or the id when the board has not drawn it. */
    private named(command: string, anchor: string): string {
        const graph = this.drawn;
        if (!graph || isGraphError(graph)) { return anchor; }
        const step = graph.steps.find(s => s.name === command);
        const node = step?.phases.flatMap(p => p.nodes).find(n => n.id === anchor);
        return node?.name || anchor;
    }

    private static readonly writing = new Map<string, Promise<unknown>>();

    private async writeNow(
        run: (script: string) => Promise<string | null>,
        what: string,
        status?: PipelineStatus,
    ): Promise<boolean> {
        const script = resolveConfigWriteScript(this.workspaceRoot, this.context.extensionPath);
        if (!script) {
            this.say(`${what} needs the companion spec-kit extension.`);
            return false;
        }
        const refused = await run(script);
        // The file is untouched on a refusal, so redrawing puts the panel back
        // to what is on disk — the drag or the form undoes itself.
        await this.send();
        if (refused) { this.say(refused); return false; }
        // Every write clears the last one's way back, not only a write that
        // brings its own. Otherwise an Undo offered for a removal stayed armed
        // through a reorder, and pressing it wrote back the shape from before
        // the removal — taking the reorder with it.
        this.sayStatus(status ?? null);
        return true;
    }

    /**
     * What the last write did, said in the panel.
     *
     * A write that can be taken back registers how, and the status carries the
     * token that finds it. One at a time: the next write replaces it, because an
     * undo of something two changes ago is not an undo any more.
     */
    private sayStatus(status: PipelineStatus | null): void {
        if (!status?.undo) { this.pendingUndo = null; }
        void this.post({ type: 'status', status });
    }

    /** Hold the way back from the last write, until the next one. */
    private offerUndo(token: string, run: () => Promise<void>): void {
        this.pendingUndo = { token, run };
    }

    /**
     * A step's order and grouping as they stand — what an undo puts back.
     *
     * Read before the write rather than reconstructed after it, because the
     * write is the only thing that knows what it changed.
     */
    private async stepShape(command: string): Promise<
        { order: string[]; phases: Array<{ name: string; nodes: string[] }> } | null
    > {
        const script = resolveGraphScript(this.workspaceRoot, this.context.extensionPath);
        if (!script) { return null; }
        const graph = await readPipelineGraph(script, this.workspaceRoot);
        if ('error' in graph) { return null; }
        const step = graph.steps.find(s => s.name === command);
        if (!step) { return null; }
        return {
            order: step.phases.flatMap(p => p.nodes.map(n => n.id)),
            phases: step.phases.map(p => ({ name: p.name, nodes: p.nodes.map(n => n.id) })),
        };
    }

    /**
     * One verdict's routing as it stands, and whether this project owns it.
     *
     * `changed` is what tells an undo which write to make: putting back a
     * routing the project had changed means writing it again, and putting back
     * one it had not means removing the override entirely.
     */
    private async verdictShape(command: string, node: string, verdict: string): Promise<
        { folds: string[]; warns: string; changed: boolean } | null
    > {
        const script = resolveGraphScript(this.workspaceRoot, this.context.extensionPath);
        if (!script) { return null; }
        const graph = await readPipelineGraph(script, this.workspaceRoot);
        if (isGraphError(graph)) { return null; }
        const step = graph.steps.find(s => s.name === command);
        const found = step?.decisions.find(d => d.node === node)
            ?.verdicts.find(v => v.name === verdict);
        if (!step || !found) { return null; }
        return {
            folds: found.folds,
            warns: found.warns,
            changed: step.changes.decisions.includes(`${node}.${verdict}`),
        };
    }

    /** Write one verdict's routing back as it was — or take the override away again. */
    private async putVerdictBack(
        at: { command: string; node: string; verdict: string },
        before: { folds: string[]; warns: string; changed: boolean },
    ): Promise<void> {
        await this.write(
            script => (before.changed
                ? writeDecision(script, this.workspaceRoot, at.command, at.node,
                    at.verdict, before.folds, before.warns)
                : restoreDecision(script, this.workspaceRoot, at.command, at.node,
                    at.verdict)),
            'Putting the routing back');
    }

    /** Send one node's instructions — what it says, and what an edit starts from. */
    private async sendBody(command: string, nodeId: string): Promise<void> {
        const file = this.nodeSource(command, nodeId);
        if (!file) { return; }
        const text = fs.readFileSync(file, 'utf8');
        const { body, parts, editable } = readableNode(
            nodeId === '_frame' ? withOpening(text, this.opening(command)) : text);
        await this.post({ type: 'nodeBody', command, nodeId, body, parts, editable });
    }

    /** The line the workflow in force opens this step with, when it sets one. */
    private opening(command: string): string | undefined {
        const graph = this.drawn;
        return graph && !isGraphError(graph)
            ? graph.steps.find(s => s.name === command)?.frame.opening : undefined;
    }

    /** Tell the panel, not the editor. */
    private say(text: string): void {
        if (this.retired && PipelineBuilderPanel.current) {
            void vscode.window.showWarningMessage(`${path.basename(this.workspaceRoot)}: ${text}`);
            return;
        }
        void this.post({ type: 'notice', text });
    }


    /**
     * Everything a step currently tells the assistant, as one document.
     *
     * The frame plus every node's instructions, with the frontmatter and the
     * shared-part fences taken out — what someone replacing the step would
     * otherwise have to assemble by hand from a dozen files.
     */
    private stepInstructions(command: string): string {
        const parts: string[] = [];
        const frame = this.nodeSource(command, '_frame');
        if (frame) {
            const { body } = readableNode(
                withOpening(fs.readFileSync(frame, 'utf8'), this.opening(command)));
            if (body) { parts.push(body); }
        }

        const dir = path.dirname(this.projectNodePath(command, 'x'));
        const shipped = path.join(
            this.context.extensionPath, 'apps', 'speckit-extension', 'nodes', command);
        const source = fs.existsSync(shipped) ? shipped : dir;
        if (fs.existsSync(source)) {
            for (const file of fs.readdirSync(source).sort()) {
                if (!file.endsWith('.md') || file.startsWith('_')) { continue; }
                const found = this.nodeSource(command, file.slice(0, -3));
                if (!found) { continue; }
                const { body } = readableNode(fs.readFileSync(found, 'utf8'));
                if (body) { parts.push(body); }
            }
        }

        return [
            '---',
            `id: ${command}-ours`,
            `name: ${command} — ours`,
            'kind: author',
            '---',
            '',
            `<!-- This is the whole ${command} step, yours to adapt or replace.`,
            '     What follows is what it says today. -->',
            '',
            parts.join('\n\n'),
            '',
        ].join('\n');
    }

    /** Where this project's own copy of a node lives, whether or not it exists. */
    private projectNodePath(command: string, nodeId: string): string {
        return path.join(this.workspaceRoot, PROJECT_NODES_REL, command, `${nodeId}.md`);
    }

    /**
     * The node file to open: the project's copy, then the installed extension's,
     * then the one bundled in this extension. All three are real places a node
     * can live, and only the first is editable without being overwritten.
     */
    private nodeSource(command: string, nodeId: string): string | undefined {
        const candidates = [
            this.projectNodePath(command, nodeId),
            path.join(this.workspaceRoot, '.specify', 'extensions', 'companion',
                'nodes', command, `${nodeId}.md`),
            path.join(this.context.extensionPath, 'apps', 'speckit-extension',
                'nodes', command, `${nodeId}.md`),
        ];
        return candidates.find(file => fs.existsSync(file));
    }

    /**
     * Where Companion's own copy of a node lives, if it ships one at all.
     *
     * The project's copy is deliberately not a candidate: this answers "is there
     * something to give this node back TO", and a node the project invented — a
     * step handed to one document, a node someone wrote — has no answer.
     */
    private shippedNodePath(command: string, nodeId: string): string | undefined {
        return [
            path.join(this.workspaceRoot, '.specify', 'extensions', 'companion',
                'nodes', command, `${nodeId}.md`),
            path.join(this.context.extensionPath, 'apps', 'speckit-extension',
                'nodes', command, `${nodeId}.md`),
        ].find(file => fs.existsSync(file));
    }

    /** Last resort: show the node's region of the body the assistant reads. */
    private async openInBuiltCommand(command: string, nodeId: string): Promise<void> {
        const built = path.join(
            this.workspaceRoot, '.specify', 'extensions', 'companion', 'commands',
            `speckit.companion.${command}.md`,
        );
        if (!fs.existsSync(built)) {
            void vscode.window.showInformationMessage(
                `Build the workflow to read ${nodeId}'s instructions as the assistant sees them.`,
            );
            return;
        }
        const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(built));
        const editor = await vscode.window.showTextDocument(doc);
        const marker = doc.getText().indexOf(`speckit-companion:node ${nodeId}`);
        if (marker >= 0) {
            const at = doc.positionAt(marker);
            editor.revealRange(new vscode.Range(at, at), vscode.TextEditorRevealType.AtTop);
            editor.selection = new vscode.Selection(at, at);
        }
    }

    /**
     * One write to the registry on the person's behalf. The step must be one
     * the board drew; a refusal leaves the file as it was.
     */
    private async writeUserHook(
        step: string, mayCreate: boolean,
        change: (text: string | null, installed: Set<string>) => { text: string } | { error: string },
        done: string,
        /** Names the undo, for a write that takes something away. */
        token?: string,
    ): Promise<void> {
        const steps = projectKind(this.workspaceRoot) === 'stock'
            ? hookableSteps(this.workspaceRoot, this.drawing)
            : this.extraSteps().map(row => row.id);
        if (!steps.includes(step)) {
            this.say(`${step} is not a step this project runs.`);
            return;
        }
        const file = path.join(this.workspaceRoot, EXTENSIONS_REL);
        const text = read(file);
        if (text === null && !mayCreate) {
            this.say('This project has no .specify/extensions.yml to change.');
            return;
        }
        const result = change(text, installedExtensions(this.workspaceRoot));
        if ('error' in result) { this.say(result.error); return; }
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, result.text, 'utf8');
        await this.send();
        this.sayStatus({
            tone: 'done',
            text: done,
            detail: text === null ? 'Created .specify/extensions.yml' : 'Saved to .specify/extensions.yml',
            ...(token && { undo: { token } }),
        });
        if (token) { this.offerUndo(token, async () => putBack({ file, before: text, after: result.text })); }
    }

    private readonly dispatch = createDispatcher(this.handlers, {
        onUnhandled: message => this.outputChannel.appendLine(
            `[PipelineBuilder] ignored message: ${(message as { type: string }).type}`),
    });

    /**
     * Every message passes the project kind first.
     *
     * One gate rather than a check in each writer: a stock project must not
     * gain a `companion.yml`, a `.specify/companion/` directory or a build, and
     * the way to make that impossible is to refuse before a handler runs.
     */
    private readonly route = async (message: BuilderToExtensionMessage & { page?: string }): Promise<void> => {
        if (message.page && message.page !== this.page) { return; }
        const refusal = stockRefusal(projectKind(this.workspaceRoot), message.type);
        if (refusal) { this.say(refusal); return; }
        await this.dispatch(message);
    };


    /**
     * Run the build, and say here what it did.
     *
     * The command reports what it built; the panel that asked is where a person
     * is looking, so that is where the answer goes. The output channel still
     * holds the whole log — it just no longer takes the screen to say "fine",
     * and `quiet` drops the toast that would otherwise say it a second time.
     */
    private async run(command: string): Promise<void> {
        const ticket = this.runs.start();
        await this.post({ type: 'busy', busy: true });
        let report: BuildReport | null = null;
        try {
            report = await vscode.commands.executeCommand<BuildReport | null>(
                command, { quiet: true, project: this.workspaceRoot }) ?? null;
        } finally {
            // A Build pressed while Review's preview was still running answers last.
            if (this.runs.isNewest(ticket)) { await this.answer(ticket, report); }
        }
    }

    private async answer(ticket: number, report: BuildReport | null): Promise<void> {
        await this.post({ type: 'busy', busy: false });
        // After the redraw, which is what clears the last one.
        await this.send();
        if (report && this.runs.isNewest(ticket)) {
            this.report = report;
            await this.post({ type: 'buildReport', report });
        }
    }

    private changeSetup({ kind, id, verb, url, keep, shown }: SetupRequest): void {
        const request = { kind, id, verb, ...(url !== undefined && { url }), ...(keep === true && { keep }), shown };
        const installed = readInstalled(this.workspaceRoot, this.catalogs, this.cliVersion);
        const item = installed[kind]?.find(entry => entry.id === id);
        const left = notInstalled(this.catalogs, installed)[kind];
        // Something only listed is added from an address the person confirmed, never by name.
        const offered = (url === undefined ? left?.available : left?.listed)?.find(entry => entry.id === id);
        const last = this.runner.change;
        // Adding again after a failed update gives back the priority it had.
        const priority = item?.priority ?? (last?.kind === kind && last.id === id ? last.priority : undefined);
        const command = setupCommand(request, { ...item, priority }, installed.assistant.find(entry => entry.isDefault)?.id);
        const target = verb === 'add' ? offered : item;
        if (!command || !target || target.byHand || (verb === 'update' && !item?.latest && !item?.stale)) {
            this.say(verb === 'add' ? 'Spec Kit does not add that one by name.' : 'Spec Kit has no such change to make here.');
            return;
        }
        if (shown !== command) {
            this.say(`${target.name} changed since you were asked. Look at it again.`);
            void this.sendSetup();
            return;
        }
        if (this.runner.busy) { this.say(`Wait for ${this.runner.change?.name} to finish.`); return; }
        void this.runner.run(
            request, target.name, inSequence(command.split('\n'), detectShell()), changeCheck(this.workspaceRoot, request, this.cliVersion), priority,
            verb === 'default' ? () => void followIntegration(id).catch(() => this.say("Companion's AI provider setting could not be changed.")) : undefined);
    }

    private async readCatalogs(again = false): Promise<void> {
        const cache = path.join(this.context.globalStorageUri.fsPath, 'spec-kit-catalogs');
        // Each kind shows as it arrives, so one slow catalog holds up only its own tab.
        await Promise.all(SETUP_KINDS.map(async kind => {
            const read = await readCatalog(this.workspaceRoot, kind, cache, again);
            this.catalogs = { ...this.catalogs, [kind]: read };
            await this.sendSetup();
        }));
    }

    private async send(): Promise<void> {
        if (this.retired) {
            PipelineBuilderPanel.current?.sendProjects();
            return;
        }
        this.sendProjects();
        try {
            await this.sendBoard();
        } finally {
            this.runner.settle();
            if (this.setupRead) { await this.sendSetup(); }
        }
    }

    private keeping() {
        const reconcile = readInstalled(this.workspaceRoot).extension.some(item => item.id === 'reconcile' && item.enabled);
        return readKeeping(this.workspaceRoot, getConfiguredPatterns(), reconcile);
    }

    private async sendSetup(): Promise<void> {
        // Asked first, so everything else in the message is as new as the message.
        const keeping = await this.keeping();
        const installed = readInstalled(this.workspaceRoot, this.catalogs, this.cliVersion);
        await this.post({
            type: 'projectSetup',
            setup: {
                cli: this.hasCli,
                unsupported: this.unsupported,
                installed,
                registry: fs.existsSync(path.join(this.workspaceRoot, EXTENSIONS_REL)),
                catalogs: notInstalled(this.catalogs, installed),
                change: this.runner.change,
                keeping,
            },
        });
    }

    /** The steps a Companion board draws under its run. */
    private extraSteps(): StockStepRow[] {
        const graph = this.drawn;
        return graph && !isGraphError(graph) ? extraSteps(this.workspaceRoot, graph.steps.map(step => step.name)) : [];
    }

    private async sendBoard(): Promise<void> {
        const spelled = (command: string) => formatCommandForProvider(command, undefined, dispatchRoot(this.workspaceRoot));
        // A stock project is drawn from its own files. The graph script would
        // otherwise fall back to the copy bundled here and draw Companion's
        // pipeline over a project that cannot run a single node of it.
        if (projectKind(this.workspaceRoot) === 'stock') {
            // The spelling a host registers is the editor's to know, so every
            // command the board draws is named the way a run of it is typed.
            const view = formatStockCommands(readStockWorkflow(this.workspaceRoot, this.drawing), spelled);
            await this.post({ type: 'stock', view });
            return;
        }
        const script = resolveGraphScript(this.workspaceRoot, this.context.extensionPath);
        const graph: PipelineGraphResult = script
            ? await readPipelineGraph(script, this.workspaceRoot)
            : { error: 'The Workflow Builder needs the companion spec-kit extension.' };
        // Whether the board still has to explain itself is a fact about this
        // workspace's reader, not about the pipeline, so the graph script has no
        // way to know it and the panel fills it in on the way out.
        if (!isGraphError(graph)) {
            graph.firstRun = !this.context.workspaceState?.get<boolean>(FIRST_RUN_SEEN);
        }
        this.drawn = graph;
        const buildState = readPipelineBuildState(this.workspaceRoot).kind;
        await this.post({ type: 'graph', graph, buildState });
        void this.post({
            type: 'extraSteps',
            steps: this.extraSteps().map(step => ({ ...step, command: spelled(step.command) })),
        });
        // A redraw means the pipeline moved — a panel write, an edit to
        // companion.yml, a node saved. "Built 14:02 · 5 commands written" is
        // then a claim about a pipeline that no longer exists, and it would sit
        // beside the amber line saying so, the two contradicting each other.
        if (reportHolds(this.report, buildState)) { return; }
        this.report = null;
        await this.post({ type: 'buildReport', report: null });
    }

    private post(message: ExtensionToBuilderMessage): Thenable<boolean> {
        return this.retired ? Promise.resolve(false) : this.panel.webview.postMessage(message);
    }

    private html(): string {
        const webview = this.panel.webview;
        const dist = vscode.Uri.file(path.join(this.context.extensionPath, 'dist', 'webview'));
        const script = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'pipeline-builder.js'));
        const styles = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'pipeline-builder.css'));
        const tokens = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'tokens.css'));
        const pictures = webview.asWebviewUri(
            vscode.Uri.file(path.join(this.context.extensionPath, 'assets', 'templates')));
        const logos = webview.asWebviewUri(
            vscode.Uri.file(path.join(this.context.extensionPath, 'assets', 'icons', 'providers')));
        const id = nonce();
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${id}'; font-src ${webview.cspSource}; img-src ${webview.cspSource};">
<link href="${tokens}" rel="stylesheet">
<link href="${styles}" rel="stylesheet">
<title>Workflow Builder</title>
</head>
<body data-page="${this.page}" data-pictures="${pictures}" data-logos="${logos}"${this.fromMenu ? ' data-from-menu' : ''}>
<div id="app-root"></div>
<script nonce="${id}" src="${script}"></script>
</body>
</html>`;
    }

    private dispose(): void {
        PipelineBuilderPanel.current = undefined;
        this.panel.dispose();
        this.retire();
    }

    private retire(): void {
        this.retired = true;
        while (this.disposables.length) {
            this.disposables.pop()?.dispose();
        }
    }
}

export function registerPipelineBuilderCommands(
    context: vscode.ExtensionContext,
    outputChannel: vscode.OutputChannel,
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.companion.openPipelineBuilder',
            (row?: { projectRoot?: string }) => PipelineBuilderPanel.show(context, outputChannel, row?.projectRoot)),
        vscode.commands.registerCommand(PROJECT_SETUP_COMMAND,
            (tab?: unknown, project?: unknown) => PipelineBuilderPanel.show(
                context, outputChannel, getOpenProjects().find(root => root === project), SETUP_TABS.find(name => name === tab) ?? 'extension')),
    );
}
