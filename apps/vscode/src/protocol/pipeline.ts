/**
 * The pipeline structure the builder draws, and the messages it exchanges.
 *
 * Both sides compile this: the extension fills it from the spec-kit half, the
 * webview renders it. It lives beside the viewer's protocol for the same reason
 * that one does — a contract declared twice is a contract that drifts.
 *
 * Keep free of `vscode` imports.
 */

import type { ProjectSetup, SetupKind, SetupRequest, SetupTab } from './setup';

/** What a node does. Drawn as a chip beside its name. */
type NodeKind = 'investigate' | 'author' | 'gate' | 'control';

/** Where a hook attaches relative to its anchor. */
export type HookWhen = 'before' | 'after';

/** How a hook acts when it fires. Mirrors `HOOK_TYPES` in companion_config.py. */
export type HookType = 'command' | 'prompt' | 'node' | 'skill';

/**
 * A hook stock spec-kit's own extension registry attaches to a step.
 *
 * `.specify/extensions.yml` is spec-kit's, keyed by lifecycle step, and a
 * Companion run fires it alongside `companion.yml`. Drawing only Companion's
 * half told a project it had nine hooks when it had twenty-one.
 */
export interface StockHook {
    when: HookWhen;
    /** Which installed extension registered it. */
    extension: string;
    /** The command it dispatches. */
    command: string;
    description: string;
    /** Optional hooks prompt before running; mandatory ones just run. */
    optional: boolean;
    /** It has a condition, so Spec Kit's commands skip it. */
    conditional: boolean;
    /** Its place under the registry key, which addresses its switch. Absent from an older extension. */
    index?: number;
    /** Absent means on. */
    enabled?: boolean;
}

/** `other` is a kind this board has no card of its own for; its `runs` names it. */
export type StockStepKind = 'command' | 'prompt' | 'shell' | 'gate' | 'branch' | 'loop' | 'other';

/**
 * A project running stock Spec Kit, drawn by the same panel.
 *
 * None of the Companion graph applies there: there are no nodes, no phases and
 * no `companion.yml`, so the board is read from the project's own stock files
 * and the only thing it can change is what stock Spec Kit itself offers.
 */
export interface StockStepRow {
    id: string;
    /** The command it dispatches. Empty for every other kind. */
    command: string;
    label: string;
    kind: StockStepKind;
    /** What a step that is no command does: the prompt it sends, the line it runs, the test it makes. */
    runs?: string;
    /** On a gate: its answers, what a rejection does, and the file it shows. */
    gate?: { answers: string[]; onReject: string; file?: string };
    /** What one of the project's overlays did to it. */
    overlay?: { by: string; change: 'added' | 'changed' | 'removed' };
    /** What a branch, a loop or a fan-out holds, each way with the words that lead to it. */
    arms?: Array<{ label: string; steps: StockStepRow[] }>;
    /** The documents a run of it writes. */
    writes: string[];
    hooks: StockHookRow[];
    /** The lifecycle step its registry hooks key on, where a new one is added. Absent when it fires none. */
    hookStep?: string;
}

/** Every step, the ones inside branches and loops included, in the order they are drawn. */
export function everyStep(steps: StockStepRow[]): StockStepRow[] {
    return steps.flatMap(step => [step, ...(step.arms ?? []).flatMap(arm => everyStep(arm.steps))]);
}

/** One entry in `.specify/extensions.yml`, with the one switch stock Spec Kit owns. */
export interface StockHookRow {
    when: HookWhen;
    /** The lifecycle step it attaches to, which is half of its address. */
    step: string;
    /** Its place among that key's entries — the other half. */
    index: number;
    extension: string;
    command: string;
    description: string;
    enabled: boolean;
    optional: boolean;
    conditional: boolean;
    /**
     * The person's own entry: its extension is not installed here, so nothing
     * rewrites it and the board may edit and remove it. An installed
     * extension's hook stays switch-only, since a reinstall rewrites it.
     * The host always sets it; optional so boards drawn before it still type.
     */
    own?: boolean;
    /** What an optional hook asks before it runs. Empty for none. */
    prompt?: string;
}

/** A hook the person attaches to a stock step, or the new values of one they own. */
export interface StockHookDraft {
    /** The skill or command it runs, e.g. `house-note`. */
    command: string;
    description: string;
    /** Optional hooks ask first; required ones just run. */
    optional: boolean;
    /** What an optional hook asks. Empty or absent writes none. */
    prompt?: string;
}

/** Where a template comes from, in the order Spec Kit resolves it. */
export type StockTemplateLayerKind = 'override' | 'preset' | 'extension' | 'core';

/** One layer a template resolves through. */
export interface StockTemplateLayer {
    kind: StockTemplateLayerKind;
    /** The preset or extension id. Empty for an override and for core. */
    source: string;
    /** Workspace-relative. */
    path: string;
    /** How it combines with the layers under it. */
    strategy: 'replace' | 'prepend' | 'append' | 'wrap' | 'replace-section';
}

/** One template under `.specify/templates/`, and the step that fills it. */
export interface StockTemplate {
    /** Its file name, which is how Spec Kit refers to it. */
    file: string;
    /** Workspace-relative, so opening it names a path the panel can check. */
    path: string;
    label: string;
    /**
     * What the step uses it for, naming no command.
     *
     * A spelling belongs in `command`, where the panel can put the one this
     * project registers; written into the prose it was a second spelling on a
     * board that already showed the right one.
     */
    note: string;
    /** The command that fills it, in this project's spelling. Empty for none. */
    command: string;
    /** The layer a run uses: the top of `layers`. Always set by the host. */
    inForce?: StockTemplateLayerKind;
    /**
     * Every layer that composes the template, top first. The last is the base
     * the others prepend, append or wrap; a single entry replaces outright.
     */
    layers?: StockTemplateLayer[];
}

/** One workflow installed under `.specify/workflows/`. */
export interface StockWorkflowChoice {
    id: string;
    name: string;
    description: string;
    path: string;
    /** Whether this is the one the board is drawing. */
    drawn: boolean;
}

export interface StockWorkflowView {
    /** Whether the steps came from a workflow file or from the installed commands. */
    source: 'workflow' | 'commands';
    /** The workflow the steps were read from, when one is installed. */
    workflow: {
        id: string; name: string; description: string;
        /** Turned off, so Spec Kit refuses to run it. */
        off?: boolean;
        /** Why Spec Kit refuses an overlay on it; the steps are then the file's own. */
        problem?: string;
    } | null;
    /** Every installed workflow, so the board can draw another one. */
    workflows: StockWorkflowChoice[];
    steps: StockStepRow[];
    /** Installed steps outside the run that fire hooks, such as clarify and converge. */
    extra?: StockStepRow[];
    /** The document shapes this project writes from, each opening in an editor. */
    templates: StockTemplate[];
    /**
     * The constitution, which a command owns rather than a file.
     *
     * `command` is the spelling this project registers, so the row names what
     * the run will actually name.
     */
    constitution: { command: string; written: boolean; path?: string } | null;
    /** The extension registry, when this project has one. */
    registry: { path: string } | null;
    /** Why Build does nothing here, said once. */
    buildBlocked: string;
}

export interface PipelineHook {
    when: HookWhen;
    type: HookType;
    /** One line describing what it does — the chip's label. */
    summary: string;
    /** The node or phase it attaches to. Its address, with `when` and `index`. */
    anchor: string;
    /** Its place among the hooks at that anchor, so it can be edited or removed. */
    index: number;
    /** The extra line a skill hook may carry. */
    note: string;
    /** Written by this project and not running, because `shipped` is in force. */
    parked?: boolean;
    /**
     * Why a skill hook will do nothing in a run, in words the panel shows as is:
     * the skill is missing, its plugin is off, or it refuses model calls. Empty
     * when it can run. The build prints the same sentence as a warning.
     * Optional: a graph from an older install omits it.
     */
    problem?: string;
}

/**
 * One hook's outcome in a run, as the assistant recorded it (`by: ai`): its own
 * word, not proof. A board hook with no run under its `key` was "not seen".
 */
export interface HookRun {
    /** `${step}/${when}/${anchor}/${index}`, the address a board hook is matched by. */
    key: string;
    step: string;
    when: HookWhen;
    anchor: string;
    index: number;
    type: HookType;
    /** The skill or node name; empty for a command or prompt hook. A mismatch means the hook changed since. */
    ref: string;
    outcome: 'ran' | 'skipped';
    /** Why it was skipped, one line, when the assistant gave one. */
    reason?: string;
    /** When it was recorded, ISO-8601 UTC. */
    at: string;
}

/** The last run's hook outcomes: the newest spec in the project and its last record per hook. */
export interface HookRunsAnswer {
    /** `null` when the project has no spec run to read. */
    spec: { name: string; path: string } | null;
    /** The spec's newest activity, ISO-8601 UTC. */
    runAt: string | null;
    runs: HookRun[];
}

/** One skill a hook can name, and where it comes from. */
export interface SkillChoice {
    /** What a hook writes in `ref`: `house-check`, or `plugin:skill` for a plugin's. */
    id: string;
    /** The skill's own name, without a plugin prefix. */
    name: string;
    /** `project` is shared with the repository; `user` is only this developer's. */
    source: 'project' | 'user' | 'plugin';
    /** The folder (`.claude/skills`, `~/.claude/skills`) or, for a plugin, its name. */
    where: string;
    /** The skill's own description, one line, up to 200 characters. Empty when it has none. */
    description: string;
    /** False when its frontmatter sets `disable-model-invocation: true`: a hook cannot call it. */
    callable: boolean;
    /** False only for a plugin turned off in Claude Code settings. */
    enabled: boolean;
}

/** An alternative for one node's slot: same place in the run, different words. */
interface PipelineVariant {
    id: string;
    name: string;
    summary: string;
}

export interface PipelineNode {
    /** The handle the configuration uses. */
    id: string;
    /** Alternatives that stand in for this node. Empty when nothing does. */
    variants: PipelineVariant[];
    /** What a person reads. Falls back to the id when a node has no name. */
    name: string;
    kind: NodeKind;
    /** Nodes this one needs to have run. */
    reads: string[];
    /** Files this node is declared to produce. */
    writes: string[];
    /**
     * Files it produces only sometimes — the size budget can fold them away.
     *
     * `plan` counted four artifacts while `side-files`, which writes three of
     * them, showed none: the card only ever rendered `writes`.
     */
    mayWrite: string[];
    hooks: PipelineHook[];
    /** Why this node cannot be dragged, or empty when it can. */
    pinned: string;
    /** The file these instructions were read from — what opening the node opens. */
    source: string;
    /** Whether that file is the project's own copy rather than the shipped one. */
    replaced: boolean;
    /**
     * Whether Companion ships a version of this node at all.
     *
     * Every node the project wrote is `replaced`, including one it INVENTED —
     * the single document a step was handed to, or a node someone added. "Use
     * the shipped node" on one of those deleted the only copy and left the
     * configuration ordering a file that was gone, which read as a broken
     * pipeline with no way back from inside the panel.
     */
    shipped: boolean;
}

/** The middle block: a named group of nodes, and a place a hook can attach. */
export interface PipelinePhase {
    name: string;
    nodes: PipelineNode[];
    hooks: PipelineHook[];
}

interface PipelineVerdict {
    name: string;
    /** Steps this verdict skips. Empty means it runs everything. */
    folds: string[];
    /** A notice printed before continuing. */
    warns: string;
}

export interface PipelineDecision {
    /** The node whose verdict decides the route. */
    node: string;
    verdicts: PipelineVerdict[];
}

/**
 * What a verdict does, in one clause.
 *
 * Both sides say this: the board draws it under the step, and the status line
 * says it after a write. Written twice it drifted — the panel said "skips plan"
 * where the status line said "folds plan", which is the configuration's word
 * for it and not a word anyone reading the board had met.
 */
export function routeReads(folds: string[], warns: string): string {
    if (folds.length) { return `skips ${folds.join(', ')}`; }
    return warns ? 'warns, then runs everything' : 'runs everything';
}

/** How a step differs from the pipeline as shipped. */
export interface PipelineChanges {
    added: string[];
    removed: string[];
    reordered: boolean;
    hooks: number;
    decisions: string[];
    /** Nodes this project replaced with its own instructions. */
    replaced: string[];
    /** Phases this project named itself. */
    phases: string[];
}

interface PipelineTemplate {
    file: string;
    /** Sections this project replaced. */
    sections: string[];
    /**
     * Every `##` section the template has — what a project *could* replace.
     *
     * Reported for a step whose template exists even when nothing was changed,
     * so the panel can offer a row per section rather than only showing the
     * ones already swapped. Its presence therefore says nothing about whether
     * the project customised anything; `sections` is what says that.
     */
    sectionsAvailable: string[];
    /** Which fragment each replaced section is using, by heading. */
    chosenBy: Record<string, string>;
}

/** A shipped alternative for one template section. */
export interface PipelineFragment {
    name: string;
    /** The `## heading` it is written to replace. */
    section: string;
    /** The step it belongs to. */
    for: string;
    summary: string;
}

/** A step's own preamble — the text every node in it sits under. */
interface PipelineFrame {
    source: string;
    /** Whether the project replaced it with its own. */
    replaced: boolean;
    /** The workflow's own lead-in for the step, when it sets one. */
    opening?: string;
}

export interface PipelineStep {
    name: string;
    /** Nodes this step could run and is not — the only ones that can be added. */
    dropped: string[];
    /**
     * Which of `dropped` are shipped add-ons rather than nodes the recipe took out.
     *
     * Both can be put in a phase and the picker offers both, but one is "put it
     * back" and the other is "this step can also do this" — as bare ids they read
     * identically, so the list gave no clue which was which.
     */
    addOns: string[];
    /**
     * What each offerable node is, keyed by id — its name and one line saying
     * what it does.
     *
     * The picker listed bare ids under one repeated sentence about the category
     * ("specify ships this and does not run it"), which is the same for every
     * row and never says what picking one gets you.
     */
    offers: Record<string, { name: string; summary: string }>;
    /** The step's own instructions, which nothing could reach before. */
    frame: PipelineFrame;
    /** Hooks stock spec-kit extensions attach to this step. Not ours, and not editable here. */
    stockHooks: StockHook[];
    /**
     * Whether this step takes a turn in the run.
     *
     * `auto` runs the others rather than sitting among them, so drawing it as a
     * peer reads like a fifth step. Steps arrive in run order, not alphabetical.
     */
    inSequence: boolean;
    /** Whether this step is the project's own rather than one Companion ships. */
    own: boolean;
    /** For a step the project added, the step it runs behind. Empty means by hand. */
    after: string;
    phases: PipelinePhase[];
    /** Hooks on the step itself — outside every phase, at its two edges. */
    hooks: PipelineHook[];
    decisions: PipelineDecision[];
    /** What a run of this step is expected to produce. */
    artifacts: string[];
    template: PipelineTemplate | null;
    changes: PipelineChanges;
}

/** The named configurations this project can switch between. */
interface PipelineWorkflows {
    /**
     * Every workflow this project can run. `""` is its own `companion.yml`,
     * offered whenever that file exists so a switch to `shipped` can be undone;
     * `shipped` is always offered and has no file.
     */
    available: string[];
    /** Which one `companion.yml` selects. Empty means companion.yml itself. */
    active: string;
    /**
     * The configuration `shipped` is bypassing. Absent when nothing is parked.
     *
     * No count of what is drawn: the webview derives that from the board, and a
     * second number from a second source is how the header came to say one
     * thing while the tally beside it said another. What only the resolver
     * knows is what could not be placed at all, and what it warned about.
     */
    parked?: { file: string; unplaceable: number; warnings: string[] } | null;
}

/** A whole configuration Companion ships as a starting point for a new workflow. */
export interface PipelinePreset {
    /** The filename, which is what seeding names. */
    name: string;
    /** How it reads in the picker. */
    label: string;
    summary: string;
    // The rest is absent when the installed extension is older than the picker.
    /** How long a run is beside the shipped workflow; empty when about the same. */
    size?: string;
    /** Steps that never run, because their document lands in the spec. */
    folds?: string[];
    /** Documents beyond the three every run writes. */
    alsoWrites?: string[];
    /** The names of the pieces it runs that the shipped workflow does not. */
    adds?: string[];
}

/** What a hook in this project can be pointed at, so a name is picked not typed. */
/**
 * One thing that can go in a hook of a given kind.
 *
 * `id` is what gets written into the configuration; everything else exists so
 * the person choosing does not have to already know the name.
 */
export interface OfferedEntry {
    id: string;
    label: string;
    /** What it does, in the words the registry that declared it used. */
    note?: string;
    /** Where it normally attaches. Absent rather than guessed, and absent when the registry places it in several. */
    usually?: string;
    /** Which extension registered it, so two similar names stay distinguishable. */
    from?: string;
}

export interface PipelineChoices {
    skills: string[];
    /**
     * Every skill a hook can name, with its source, description and whether a
     * hook can call it. Project skills first, then the developer's own, then
     * installed plugins'. Optional: a graph from an older install omits it.
     */
    skillCatalog?: SkillChoice[];
    /**
     * Whether Claude Code's plugin list could be read. False means plugin skills
     * are missing from `skillCatalog` because they could not be checked.
     */
    pluginsRead?: boolean;
    nodes: string[];
    /**
     * Hook commands this project's registries carry, so attaching one is a choice.
     *
     * Optional because the emitter is the project's installed spec-kit extension,
     * versioned separately from this one: a graph from an older install arrives
     * without it, and a reader that assumed otherwise would crash on exactly the
     * version skew this repository has been bitten by before.
     */
    commands?: OfferedEntry[];
    /** Shipped alternatives a template section can be pointed at. */
    fragments: PipelineFragment[];
    /** Shipped configurations a new workflow can start from. */
    presets: PipelinePreset[];
}

export interface PipelineGraph {
    steps: PipelineStep[];
    workflows: PipelineWorkflows;
    choices: PipelineChoices;
    /** Whether the project has a companion.yml at all. */
    configured: boolean;
    /** Whether anything differs from the shipped pipeline. */
    customised: boolean;
    /**
     * Whether this workspace has yet to read the line saying what the board is.
     *
     * The panel, not the graph script, answers this — it is a fact about the
     * person rather than about the pipeline — so it is filled in on the way out.
     */
    firstRun?: boolean;
    warnings: string[];
    counts: {
        steps: number; phases: number; nodes: number;
        /** Hooks this project declared in companion.yml. */
        hooks: number;
        /** Hooks stock spec-kit extensions contribute. */
        stockHooks: number;
    };
}

/**
 * One way out of a broken configuration, offered as an action rather than advice.
 *
 * Each is a named retreat toward what ships, and `detail` says what it costs —
 * a recovery that quietly discarded an afternoon's work would be worse than the
 * breakage it fixes.
 */
export interface PipelineRepair {
    id: string;
    label: string;
    detail: string;
    /** The broadest retreat — discards work across every step, so it reads as one. */
    destructive?: boolean;
}

/**
 * A configuration the builder could not resolve.
 *
 * It arrives as data rather than a thrown error because a broken configuration
 * is exactly when someone opens the builder, and a panel that renders nothing
 * is no help in fixing it.
 */
interface PipelineGraphError {
    error: string;
    /** Absent when the configuration is too broken to even diagnose. */
    repairs?: PipelineRepair[];
}

export type PipelineGraphResult = PipelineGraph | PipelineGraphError;

export function isGraphError(result: PipelineGraphResult): result is PipelineGraphError {
    return typeof (result as PipelineGraphError).error === 'string';
}

/** Whether the built pipeline still matches the configuration behind it. */
export type PipelineBuildKind = 'unconfigured' | 'never-built' | 'stale' | 'current';

/** An open project; one without a build state runs stock Spec Kit. */
export interface BuilderProject {
    root: string;
    name: string;
    buildState?: PipelineBuildKind;
}

/**
 * Whether there is a build to run. Lives beside the union rather than with the
 * build state itself, because that module reads the file system and the webview
 * cannot import it — and one predicate written twice is one that drifts.
 */
export function needsBuild(kind: PipelineBuildKind): boolean {
    return kind === 'stale' || kind === 'never-built';
}

/**
 * What just happened, said once, where the change was made.
 *
 * Every write redrew the board and only refusals spoke, so a hook added at the
 * foot of a lane that is scrolled away changed nothing a person could see. A
 * write says what it did; a write that can be taken back says so too, and the
 * token is how the extension finds the undo it is holding.
 */
export interface PipelineStatus {
    tone: 'done' | 'warning' | 'info';
    /** What happened: "Hook added before Draft the spec". */
    text: string;
    /** What it means next: "Build to apply", "5 commands written". */
    detail?: string;
    undo?: { token: string; label?: string };
}

/** What a build or a preview did, reported in the panel that asked for it. */
export interface BuildReport {
    ok: boolean;
    /** When it finished, as the panel shows it. */
    at: string;
    commands: number;
    /** The commands whose text would change, or did. */
    changed: string[];
    /** A preview writes nothing. */
    dryRun: boolean;
    /** The full log, which the output channel also holds. */
    output: string;
    /**
     * What the build warned about without refusing, such as a skill hook whose
     * skill is missing: `specify: skill hook before draft-spec: No skill named …`.
     * Always filled by the extension; optional so older report literals still type.
     */
    warnings?: string[];
}

// ============================================
// Messages
// ============================================

export type BuilderToExtensionMessage =
    | { type: 'ready' }
    | { type: 'build' }
    | { type: 'preview' }
    | { type: 'openConfig' }
    | { type: 'repair'; repairId: string }
    | { type: 'saveNode'; command: string; nodeId: string; body: string }
    | { type: 'openNode'; command: string; nodeId: string }
    /** Give it back: drop the project's copy and return to the shipped node. */
    | { type: 'restoreNode'; command: string; nodeId: string }
    /**
     * Run a different block in one node's place.
     *
     * A variant is a shipped node of its own, so this is the recipe write the
     * panel already makes — the order and the grouping with one id swapped —
     * rather than a new kind of edit. It stays editable afterwards like any node.
     */
    | {
        type: 'useVariant';
        command: string;
        /**
         * The node being replaced.
         *
         * A node id is a hook anchor, so a swap renames one — and hooks left
         * pointing at the old id are warned about and skipped, which detaches
         * work silently. The same carry a phase rename already does.
         */
        replaces: string;
        /** The variant taking its place. */
        variant: string;
        /** The whole step, with the variant's id in the old node's place. */
        order: string[];
        phases: Array<{ name: string; nodes: string[] }>;
    }
    /**
     * Point one template section at a fragment, or back at what ships.
     *
     * `fragment` empty restores the shipped section: an absent entry means the
     * template's own words, so there is nothing to write for "as shipped".
     */
    | { type: 'setTemplateSection'; command: string; heading: string; fragment: string }
    /** Save a step's node order after a drag. `order` is the whole step, in order. */
    | { type: 'reorderNodes'; command: string; order: string[] }
    /**
     * Save a step's whole phase grouping — names and membership together.
     *
     * Whole rather than a patch: the grouping is small, and half of one leaves
     * the reader guessing which nodes are where.
     */
    | {
        type: 'setPhases';
        command: string;
        phases: Array<{ name: string; nodes: string[] }>;
        /** A phase this write renames, so the hooks anchored to it follow. */
        renamed?: { from: string; to: string };
    }
    /**
     * Attach work at a boundary. The panel collects all of it — a native
     * dialog covered the thing you were pointing at.
     */
    | {
        type: 'addHook';
        command: string;
        anchor: string;
        when: HookWhen;
        hookType: HookType;
        /** The skill name, node ref, shell line or instruction text. */
        value: string;
        /** An optional extra line, used by a skill hook. */
        note?: string;
        /** Set to replace the hook already at this index rather than add one. */
        editIndex?: number;
    }
    /** Move a hook in one write; `to.index` absent puts it last, `hook` carries an edit made in the same save. */
    | {
        type: 'moveHook';
        command: string;
        from: { when: HookWhen; anchor: string; index: number };
        to: { when: HookWhen; anchor: string; index?: number; boundary: 'node' | 'phase' };
        hook?: { hookType: HookType; value: string; note?: string };
    }
    /** Take a hook out. A hook could only ever be added before this. */
    | { type: 'removeHook'; command: string; anchor: string; when: HookWhen; index: number }
    /** Read a node's instructions to show them here rather than in the editor. */
    | { type: 'readNode'; command: string; nodeId: string }
    /** Read a step's own preamble. `_frame` is a node id like any other. */
    | { type: 'readFrame'; command: string }
    /**
     * Hand a whole step to one document of your own.
     *
     * Rewriting each shipped node in place is the wrong shape for "use their
     * plan instead of ours": you want one file to paste into and adapt. The
     * step's current instructions seed it, so adapting starts from what it does.
     */
    | { type: 'replaceStep'; command: string }
    /**
     * Put a node the recipe dropped back, in one phase.
     *
     * Order and grouping move together: a node in the order with no phase, or in
     * a phase but not the order, is a pipeline that contradicts itself.
     */
    | {
        type: 'addNode';
        command: string;
        nodeId: string;
        phase: string;
        order: string[];
        phases: Array<{ name: string; nodes: string[] }>;
    }
    /**
     * Add a step of the project's own, seeded runnable.
     *
     * The pipeline's steps were a fixed set: "review the change before it counts
     * as done" had to hide inside implement or not exist. A step is a directory
     * of nodes, so adding one writes that directory and the build finds it.
     */
    | {
        type: 'newStep';
        name: string;
        label: string;
        /** The step it runs behind. Empty means it is launched by hand. */
        after: string;
        /** The file it produces. Empty means it writes none. */
        writes: string;
    }
    /** Switch the whole configuration. `shipped` is Companion with nothing changed. */
    | { type: 'selectWorkflow'; name: string }
    /** Start a new workflow, optionally seeded from the active one. */
    | { type: 'newWorkflow'; from: string; name: string }
    /** Take back the last write, by the token the status line was given. */
    | { type: 'undo'; token: string }
    /**
     * Stop running a node, without deleting anything.
     *
     * It leaves the order and the grouping and stays on offer under "Add node",
     * so this is the same whole-step write a drag makes. There was no way to do
     * it from the panel at all: a refusal even named an action only the file
     * could perform.
     */
    | {
        type: 'removeNode';
        command: string;
        nodeId: string;
        order: string[];
        phases: Array<{ name: string; nodes: string[] }>;
    }
    /** Move a node without dragging it — the only route there was a mouse. */
    | {
        type: 'moveNode';
        command: string;
        nodeId: string;
        /** Set when the move was into another phase, so the status line can name it. */
        phase?: string;
        order: string[];
        phases: Array<{ name: string; nodes: string[] }>;
    }
    /**
     * Change where one verdict routes.
     *
     * The decision itself is declared with the node that makes it; what a
     * project owns is this — which steps a verdict skips, and what it says
     * before continuing. Both halves travel together, because an override is
     * folded over the declaration key by key and half of one is half true.
     */
    | {
        type: 'setDecision';
        command: string;
        /** The node whose verdict this is. */
        node: string;
        verdict: string;
        /** Steps the verdict skips. Empty runs everything. */
        folds: string[];
        /** The notice it prints first. Empty prints none. */
        warns: string;
    }
    /** Give one verdict back to the routing Companion declares for it. */
    | { type: 'restoreDecision'; command: string; node: string; verdict: string }
    /** The first-run line is read once; this is the person saying so. */
    | { type: 'dismissFirstRun' }
    /** Project setup opened, so read what it lists. */
    | { type: 'readSetup' }
    /** Open the manifest of something it lists. */
    | { type: 'openSetupFile'; kind: SetupKind; id: string }
    | { type: 'installSpecKit' }
    /** Switch one `.specify/extensions.yml` hook on or off. */
    | {
        type: 'setStockHook';
        step: string;
        when: HookWhen;
        index: number;
        enabled: boolean;
    }
    /** Attach the person's own hook to a step Spec Kit runs. */
    | { type: 'addStockHook'; step: string; when: HookWhen; hook: StockHookDraft }
    /** Change a hook the person added, addressed as `setStockHook` addresses one. */
    | {
        type: 'updateStockHook';
        step: string;
        when: HookWhen;
        index: number;
        hook: StockHookDraft;
    }
    /** Take away a hook the person added. */
    | { type: 'removeStockHook'; step: string; when: HookWhen; index: number }
    /**
     * Open one of the files the stock board drew from, in an editor.
     *
     * A workspace-relative path under `.specify/`, which the panel checks
     * before opening: this is the board saying which of the paths it was given
     * was clicked, not a free choice of file.
     */
    | { type: 'openStockFile'; path: string }
    /** Open a file the board drew, read-only. */
    | { type: 'viewStockFile'; path: string }
    /** Copy the file in use for a template, named by its top layer's path, into `templates/overrides/`, and open the copy. */
    | { type: 'overrideStockTemplate'; path: string }
    /** Delete the project's override of a template, after the host asks. */
    | { type: 'removeStockOverride'; path: string }
    /** Draw another installed workflow. Reads a second file; writes nothing. */
    | { type: 'selectStockWorkflow'; id: string }
    /** Show another open project's board. */
    | { type: 'selectProject'; root: string }
    /** Typed text is waiting to be saved, or no longer is. */
    | { type: 'draft'; open: boolean }
    /** The project menu opened, so each project's build state is read again. */
    | { type: 'readProjects' }
    /** Run a stock Spec Kit command that owns what a row is about. */
    | { type: 'runStockCommand'; command: 'constitution' }
    /** Add the Companion Spec Kit extension, the way every other install surface does. */
    | { type: 'installCompanion' }
    /** Run one change from Project setup, after its dialog said yes. */
    | ({ type: 'changeSetup' } & SetupRequest)
    /** Run Spec Kit's own upgrade in a terminal. */
    | { type: 'upgradeSpecKit' }
    /** Bring the terminal that runs it to the front. */
    | { type: 'showSetupTerminal' }
    /** Stop waiting for a change, or put away one that failed. */
    | { type: 'clearSetupChange' }
    /** Read the catalogs again, past the copy kept. */
    | { type: 'readSetupCatalogs' }
    /** Open the repository of something a catalog lists. */
    | { type: 'openSetupLink'; kind: SetupKind; id: string }
    /** Start an installed workflow with what its form holds. */
    | { type: 'runWorkflow'; id: string; values: Record<string, string> }
    /** Add the spec folders to the project's `.gitignore`, after its dialog said yes. */
    | { type: 'ignoreSpecs'; shown: string[] }
    /** Ask for the last run's outcome per hook; answered with `hookRuns`. Reads only. */
    | { type: 'readHookRuns' };

/** One command, template or script a Spec Kit preset provides. */
export interface SpecPresetItem {
    type: 'command' | 'template' | 'script';
    name: string;
    /** What it stands in for; the item's own name when the manifest says nothing. */
    replaces: string;
    strategy: 'replace' | 'prepend' | 'append' | 'wrap' | 'replace-section';
    file: string;
}

/** A Spec Kit preset installed under `.specify/presets/<id>/`. Not a Companion workflow preset. */
export interface SpecPreset {
    id: string;
    name: string;
    version: string;
    description: string;
    /** `local`, or the catalog it came from. */
    source: string;
    enabled: boolean;
    /** Lower wins. */
    priority: number;
    /** Spec Kit can add it again by name, which is what an update does after removing it. */
    byName: boolean;
    items: SpecPresetItem[];
    /** Commands or templates Companion relies on that this preset replaces or wraps. */
    clashes: string[];
    /** Set when the manifest could not be read; the preset is listed by its folder name. */
    problem?: string;
}

export type ExtensionToBuilderMessage =
    | { type: 'graph'; graph: PipelineGraphResult; buildState: PipelineBuildKind }
    /** This project runs stock Spec Kit, so the board draws that instead. */
    | { type: 'stock'; view: StockWorkflowView }
    /** A Companion project's steps that Spec Kit runs on its own, with their hooks. Sent after `graph`. */
    | { type: 'extraSteps'; steps: StockStepRow[] }
    /** What Project setup lists, sent when it opens and again after a change. */
    | { type: 'projectSetup'; setup: ProjectSetup }
    /** Open Project setup, asked for from outside the board. */
    | { type: 'openSetup'; tab: SetupTab }
    | { type: 'busy'; busy: boolean }
    /** The projects open in the window, the board's own included. */
    | { type: 'projects'; projects: BuilderProject[]; project: string }
    /** A node's instructions, with the frontmatter and shared-part fences taken out. */
    | {
        type: 'nodeBody'; command: string; nodeId: string; body: string; parts: string[];
        /** The stored text, fences intact — what an edit starts from. */
        editable: string;
    }
    /**
     * Something to tell the person, shown in the panel.
     *
     * Not a toast: this view is meant to run outside VS Code too, and a message
     * the panel cannot draw is a message that does not exist there.
     */
    | { type: 'notice'; text: string }
    /** What the last write did. `null` clears the line. */
    | { type: 'status'; status: PipelineStatus | null }
    /**
     * What a build or a preview did, for the header to report. `null` clears
     * it: the moment the configuration changes again, a timestamp saying what
     * was built has stopped being true.
     */
    | { type: 'buildReport'; report: BuildReport | null }
    /** The answer to `readHookRuns`. */
    | { type: 'hookRuns'; answer: HookRunsAnswer };
