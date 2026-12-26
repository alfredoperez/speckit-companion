import {
    CANONICAL_SUBSTEPS,
    completedStatusForStep,
    HISTORY_ENTRY_BY,
    isSideStep,
    STATUSES,
    STEP_NAMES,
} from '../core/types/specContext';
import { planQuestionOf } from 'speckit-viewer/core/planQuestion';

export type PromptStep = keyof typeof CANONICAL_SUBSTEPS;

export const MARKER_OPEN = '<!-- speckit-companion:context-update -->';
export const MARKER_CLOSE = '<!-- /speckit-companion:context-update -->';

export function isKnownStep(step: string | null | undefined): step is PromptStep {
    return !!step && Object.prototype.hasOwnProperty.call(CANONICAL_SUBSTEPS, step);
}

/** Whether a plan's `Decide:` line still asks something. */
export function planAsks(plan: string): boolean {
    return planQuestionOf(plan) !== undefined;
}

/** Sent in place of the preamble while the plan asks: a preamble would tell the held step to record its own start and finish. */
export const PLAN_WAITS = ' The Decide: line of plan.md still asks a question. Write no tasks and no code. Repeat that question, say the plan command takes the answer, and stop.';

/** What converge is asked, since it works on the branch's feature unless the request names one. */
export function convergeRequest(specDir: string): string {
    return `Converge the feature in ${specDir}. If that is not the feature you resolve for this run, stop and say so instead of changing its tasks.`;
}

/** `"a","b"` for embedding a vocabulary in the schema block below. */
function jsonEnum(values: readonly string[]): string {
    return values.map(v => `"${v}"`).join(',');
}

/**
 * Compact JSON Schema for `.spec-context.json`. Embedded at the top of every
 * preamble so the AI has a precise contract — not prose — for the canonical
 * shape. Kept terse to control token cost; the invariants beyond JSON Schema
 * (atomic writes, `history` ↔ `currentStep` consistency) live below it.
 *
 * Every vocabulary in it is read from the canonical contract rather than
 * retyped: a hand-copied version of this block had been telling the assistant
 * that `by` accepts four values when the schema and the writers accept five.
 */
const SPEC_CONTEXT_SCHEMA = [
    '```jsonschema',
    '{',
    '  "type": "object",',
    '  "required": ["workflow", "specName", "currentStep", "status", "history"],',
    '  "additionalProperties": true,',
    '  "properties": {',
    '    "workflow":    { "type": "string" },',
    '    "specName":    { "type": "string" },',
    '    "branch":      { "type": "string" },',
    '    "selectedAt":  { "type": "string", "format": "date-time" },',
    `    "currentStep": { "enum": [${jsonEnum(STEP_NAMES)}] },`,
    `    "status":      { "enum": [${jsonEnum(STATUSES)}] },`,
    '    "history": {',
    '      "type": "array",',
    '      "items": {',
    '        "type": "object",',
    '        "required": ["step","substep","kind","by","at"],',
    '        "properties": {',
    '          "step":    { "$ref": "#/properties/currentStep" },',
    '          "substep": { "type": ["string","null"] },',
    '          "kind":    { "enum": ["start","complete"] },',
    `          "by":      { "enum": [${jsonEnum(HISTORY_ENTRY_BY)}] },`,
    '          "at":      { "type": "string", "format": "date-time" }',
    '        }',
    '      }',
    '    }',
    '  }',
    '}',
    '```',
    '',
    'Invariants beyond JSON Schema:',
    '- `history` is APPEND-ONLY. Never reorder, never delete, never edit prior entries.',
    '- The last `history[]` entry\'s `step` MUST equal `currentStep`. If you change',
    '  `currentStep`, append a matching history entry in the SAME write. `currentStep`',
    '  ahead of `history` is an invalid state — the viewer reads it as a fake',
    '  "Generating <step>…" indefinitely.',
    '- `status` MUST match the lifecycle stage of `currentStep` (see the status table',
    '  below).',
    '- Do NOT write `stepHistory` or `transitions` — both are deprecated. `stepHistory`',
    '  is derived in-memory by the viewer; `transitions` was renamed to `history`.',
].join('\n');

const STATUS_LIFECYCLE = [
    'Canonical statuses: draft → specifying → specified → planning → planned → tasking → ready-to-implement → implementing → implemented → completed.',
    'When starting a step: set status to the in-progress form (specifying, planning, tasking, implementing).',
    'When completing a step: set status to the completed form (specified, planned, ready-to-implement, implemented).',
    '',
    'IMPORTANT — the implement step completes at "implemented", NOT "completed".',
    '"completed" is the user\'s final approval gate (their Mark-Completed click in the',
    'viewer) — the AI never writes "completed". The implement step itself is closed by',
    'the extension\'s tasks.md watcher, which sets "implemented" once every task is',
    'checked; you do not flip the implement status or write its completion entry yourself.',
].join('\n');

function renderSharedRules(dispatchUtc: string): string {
    return [
        `DISPATCH TIME (UTC): ${dispatchUtc}`,
        'TIMESTAMPS: For the start entry already written by the extension, the DISPATCH TIME above was used. For any additional entries you append, run',
        '    date -u +"%Y-%m-%dT%H:%M:%SZ"',
        'and paste the output. Never type a timestamp by hand.',
        '',
        'AUTHORSHIP: `by: "extension"` = entries the extension writes; `by: "ai"` = entries you append.',
        'TASK SUMMARIES (implement only): append task_summaries.<TaskID> = { status, did, files, concerns }.',
        'status is "DONE" or "DONE_WITH_CONCERNS"; did is one sentence; files is string[]; concerns is string[].',
        'Omit concerns when empty — never write "None"/"N/A". The viewer reads these.',
        '',
        'Skip step_summaries.<step>.tests_passing, .files_planned, .checkpoints — unconsumed.',
    ].join('\n');
}

/** The feature dir from a `<dir>/.spec-context.json` target path. */
function featureDirFromTarget(target: string): string {
    return target.replace(/\/?\.spec-context\.json$/, '');
}

/**
 * Fallback writer location when the caller can't resolve the extension's own
 * install path — the copy the companion spec-kit extension installs into the
 * workspace. The builder normally passes the bundled path instead.
 */
export const WORKSPACE_WRITER_PATH = '.specify/extensions/companion/scripts/write-context.py';

/** The target-path placeholder a create dispatch uses while the spec dir is still unknown. */
const UNKNOWN_DIR_PLACEHOLDER = '<specDir>';

/**
 * The `--feature-dir` value every rendered writer call carries when the dir is
 * unknown at dispatch. Omitting the flag let the writer fall back to
 * `.specify/feature.json`, which still names the PREVIOUS spec until the command
 * rewrites it, so the self-close landed on the wrong folder and was refused.
 */
export const UNKNOWN_DIR_FLAG_VALUE = '<the folder the command just created>';

// Always quoted: extension install paths (and workspace spec dirs) can contain spaces.
function writerInvocation(writerPath: string, featureDir: string): string {
    if (featureDir === UNKNOWN_DIR_PLACEHOLDER) {
        return `python3 "${writerPath}" --feature-dir "${UNKNOWN_DIR_FLAG_VALUE}"`;
    }
    const dir = featureDir ? ` --feature-dir "${featureDir}"` : '';
    return `python3 "${writerPath}"${dir}`;
}

/**
 * Stock create only: the folder does not exist when the preamble is rendered,
 * so the writer calls below must wait for the command to mint it and must be
 * scoped to it. Empty for a known dir, which keeps that body byte-identical.
 */
function renderUnknownDirOrderingRule(featureDir: string): string[] {
    if (featureDir !== UNKNOWN_DIR_PLACEHOLDER) return [];
    return [
        'ORDER OF OPERATIONS: the spec folder does not exist yet. Run NO write-context.py call before the command has created `specs/<NNN>-<slug>/` and written `.specify/feature.json`.',
        `Every writer call below carries \`--feature-dir "${UNKNOWN_DIR_FLAG_VALUE}"\`. Replace that placeholder with the real path of the folder the command created.`,
        'Never run these against a folder that already has history. That is the previous spec.',
        '',
    ];
}

/**
 * The finish-only per-task journaling command the AI runs as it finishes each
 * implement task — a script call (reliable, ms precision) instead of hand-authored
 * JSON. Passes `--feature-dir` when known; otherwise the script self-resolves.
 */
function perTaskFinishCmd(featureDir: string, writerPath: string): string {
    return `${writerInvocation(writerPath, featureDir)} --task <TaskID> --kind complete --by ai`;
}

/**
 * The stock-path self-close command: `--advance` (finish + forward-only status
 * flip in one call) for an advancing step, `--finish` (timing-only) for a step
 * with no canonical advance (clarify/analyze). `ADVANCING_STEPS` is meant to mirror
 * write-context.py's `STEP_COMPLETED_STATUS` — keep the two in sync if that map changes.
 */
function selfCloseCmd(step: PromptStep, featureDir: string, writerPath: string): string {
    const verb = ADVANCING_STEPS.has(step) ? '--advance' : '--finish';
    return `${writerInvocation(writerPath, featureDir)} --step ${step} ${verb} --by ai`;
}

/**
 * The per-step reasoning-capture block for stock mode — the same writer flags the
 * companion command bodies teach, so the Activity panel (intent, out-of-scope,
 * context, decisions, checks, coverage) fills on stock runs too. Empty for steps
 * with nothing step-specific to capture (clarify).
 */
function captureBlock(step: PromptStep, featureDir: string, writerPath: string): string[] {
    const base = writerInvocation(writerPath, featureDir);
    const lines: Record<PromptStep, string[]> = {
        specify: [
            `- As you draft each requirement: \`${base} --coverage-req FR-NNN --title "<the requirement's one-line text>"\` (one call per requirement).`,
            `- Before closing: \`${base} --set intent="<one-line goal>"\`, one \`--expectation "<out-of-scope item>"\` per explicit non-goal (never invent them), and one \`--context "<area or constraint worked from>"\` per entry.`,
        ],
        clarify: [],
        plan: [
            `- \`${base} --set approach="<2-3 sentence how-summary>"\`.`,
            `- One \`${base} --decision '{"decision": "…", "why": "…", "rejected": "…"}'\` per genuine design choice — skip trivia.`,
            `- \`${base} --step plan --step-summary '{"summary": "<one-line rollup>"}'\`.`,
        ],
        tasks: [
            `- \`${base} --coverage-req FR-NNN --tasks "T001,T004"\` per requirement (which tasks cover it).`,
            `- \`${base} --step tasks --step-summary '{"summary": "<task count + shape>"}'\`.`,
        ],
        analyze: [
            `- One \`${base} --concern '{"note": "<finding>", "step": "analyze"}'\` per genuine issue found — none on a clean pass.`,
        ],
        checklist: [],
        implement: [
            `- One \`${base} --verified '{"what": "<check>", "command": "<cmd>", "result": "<outcome>"}'\` per real check (tests, build, manual pass).`,
            `- \`${base} --coverage-req FR-NNN --tests "<test file or evidence>"\` per covered requirement, else \`--assumes FR-NNN "<what it rests on>"\`.`,
            `- \`${base} --step implement --step-summary '{"summary": "<what shipped in one line>"}'\`.`,
        ],
    };
    const body = lines[step];
    if (body.length === 0) return [];
    return [
        'CAPTURE THE REASONING (best-effort: if python3 is unavailable, skip silently — never block the step; the writer de-dupes, so re-runs are safe):',
        ...body,
    ];
}

// The status each step ends at comes from the one map in specContext.ts, so
// what the prompt tells the assistant and what the extension writes can never
// disagree. Note that implement settles at `implemented`, not `completed` —
// the final status is the user's Mark complete click.

const DONE_PHRASE_BY_STEP: Record<PromptStep, string> = {
    specify: 'Done specifying',
    clarify: 'Done clarifying',
    plan: 'Done planning',
    tasks: 'Done creating tasks',
    analyze: 'Done analyzing',
    checklist: 'Done with the checklist',
    implement: 'Done implementing',
};

// Steps whose self-close advances status via `--advance`; mirrors `STEP_COMPLETED_STATUS` in write-context.py (clarify/analyze absent → finish-only).
const ADVANCING_STEPS: ReadonlySet<PromptStep> = new Set([
    'specify', 'plan', 'tasks',
]);

// Steps the companion pipeline closes for itself: specify and implement from
// their own command bodies, plan and tasks from a body-recorded start plus the
// after-step hook. In STOCK mode none of that exists, so the AI must close them
// or they stick at their in-flight status forever (#332).
//
// Getting this wrong is silent and permanent: the completion append is
// idempotent and first-writer-wins, so an early `by: ai` complete blocks the
// hook's extension-stamped close and leaves the step's duration untrusted —
// which is what "only 1 of 4 phases measured" looked like before #509.
// `presets/_parts/timing.md` states the same rule to the companion commands.
const COMPANION_CLOSES_STEPS: ReadonlySet<PromptStep> = new Set([
    'specify', 'plan', 'tasks',
]);

/**
 * True when the AI must write `<step>`'s completion itself. The side steps never
 * reach here. specify, plan and tasks do so only in stock mode — under companion
 * the command bodies and hooks own those boundaries. `implement` never does:
 * the always-on `tasks.md` watcher closes it, and an early `ai` complete would
 * trip the hook's no-backward-clobber guard.
 */
function aiSelfClosesStep(step: PromptStep, companionInstalled: boolean): boolean {
    return COMPANION_CLOSES_STEPS.has(step) && !companionInstalled;
}

function renderClosingInstruction(
    step: PromptStep, completedStatus: string, donePhrase: string, specDir: string,
    companionInstalled: boolean, writerPath: string
): string[] {
    if (aiSelfClosesStep(step, companionInstalled)) {
        const advances = ADVANCING_STEPS.has(step);
        const effect = advances
            ? `appends the step's "complete" entry AND flips status to "${completedStatus}" in one atomic, forward-only write`
            : `appends the step's "complete" entry (no status change — ${step} has no canonical advance)`;
        return [
            '╔══════════════════════════════════════════════════════════════════╗',
            '║  MANDATORY FINAL WRITE — DO THIS BEFORE YOUR TURN ENDS          ║',
            '╚══════════════════════════════════════════════════════════════════╝',
            `Run this script to close ${step} — it ${effect}:`,
            `    ${selfCloseCmd(step, specDir, writerPath)}`,
            'Never hand-author the JSON or hand-flip the status — the script stamps the real clock and writes atomically.',
            `Then print "${donePhrase}" as the final terminal line.`,
            '',
            'Skipping the script leaves the badge stuck on the in-progress form and the step timer running; skipping the final line hides the completion from the activity log.',
        ];
    }
    // specify + implement: the extension/watcher closes the STEP deterministically.
    const recorder = step === 'implement'
        ? "the extension's tasks.md watcher closes the implement step once every task is checked"
        : 'the specify command records its own completion';
    return [
        `DONE: do NOT flip the status yourself and do NOT append a step-level "complete" entry for ${step} — ${recorder} with a real script timestamp; a hand-written "ai" complete would duplicate it.`,
        ...(step === 'implement'
            ? [`Per-task timing is finish-only via a script: as you finish each task, mark it \`- [x] **<TaskID>**\` in tasks.md, append task_summaries.<TaskID>, then run \`${perTaskFinishCmd(specDir, writerPath)}\` — that stamps ONE finish event from the real clock (no per-task start, no hand-authored JSON). Run it the moment each task completes, not in one end-of-step batch: clustering every finish into a tiny window FAILS the cadence check. If you fan tasks out to workers, YOU (the main agent) run this journal for each task as its result returns — one at a time, foreground; workers never write the shared context file. Nothing backfills a missed journal — a task you skip has no record; these calls are the ONLY per-task evidence.`]
            : []),
        `Print "${donePhrase}" as the final terminal line.`,
    ];
}

const NEXT_STEP_GUARD = (step: PromptStep) =>
    `Leave currentStep on "${step}". This command is single-step — the user clicks the next-phase button (or the extension dispatches /speckit.<next> command) to advance; that path appends the next start-entry. Writing a start-entry for the next step here is a lie that makes the viewer render a phantom "Generating <next>…" forever.`;

/**
 * Slim preamble for a `/speckit.companion.*` dispatch: the command body carries
 * the full protocol, so emit only the dynamic dispatch context it can't
 * self-source — the dispatch timestamp (seed start), feature dir, next-step guard.
 */
function renderSlimCompanionPreamble(step: PromptStep, target: string, dispatchUtc: string): string {
    return [
        MARKER_OPEN,
        `This command's body carries the full \`.spec-context.json\` capture & timing protocol — schema, status lifecycle, self-close, and per-task journaling. Follow it. This preamble adds only the dispatch context the body can't know:`,
        '',
        `1. Pre-step seed: the start stamp the body describes, for ${target}, carries this DISPATCH TIME — pass it as \`--at "${dispatchUtc}"\` on that one call. Do NOT run \`date -u\` for it and never hand-write the entry; a start already recorded makes the call a no-op.`,
        '',
        NEXT_STEP_GUARD(step),
        MARKER_CLOSE,
    ].join('\n');
}

/**
 * A side step's whole protocol: the dispatch recorded its start, so only the finish is left. The hook of
 * an installed Companion extension records it too; the second write adds nothing.
 */
function renderSideStepPreamble(step: PromptStep, specDir: string, writerPath: string): string {
    return [
        MARKER_OPEN,
        `The start of this ${step} run is already recorded. Leave the spec's status and currentStep as they are, and never edit .spec-context.json by hand.`,
        ...captureBlock(step, specDir, writerPath),
        `When ${step} is finished, before your turn ends, record its finish (skip it if python3 is missing):`,
        `    ${selfCloseCmd(step, specDir, writerPath)}`,
        `Then print "${DONE_PHRASE_BY_STEP[step]}" as the final terminal line.`,
        MARKER_CLOSE,
    ].join('\n');
}

export function renderPreamble(step: PromptStep, specDir: string, dispatchUtc: string, companionInstalled = false, writerPath: string = WORKSPACE_WRITER_PATH): string {
    const target = specDir ? `${specDir}/.spec-context.json` : `${UNKNOWN_DIR_PLACEHOLDER}/.spec-context.json`;
    if (isSideStep(step)) return renderSideStepPreamble(step, specDir, writerPath);
    if (companionInstalled) {
        return renderSlimCompanionPreamble(step, target, dispatchUtc);
    }
    const substepsLine = `Canonical substeps for ${step}: ${CANONICAL_SUBSTEPS[step].join(', ')}. For each substep boundary append a SINGLE finish entry { step, substep: "<name>", kind: "complete", by: "ai", at } the moment it ends (fresh \`date -u\`) — one per substep, never two sharing a timestamp, never a separate start. The delta between finishes is each substep's duration.`;
    const completedStatus = completedStatusForStep(step) ?? 'implemented';
    const donePhrase = DONE_PHRASE_BY_STEP[step];
    const capture = captureBlock(step, specDir, writerPath);
    return [
        MARKER_OPEN,
        `Before and after this step runs, update ${target}. Schema:`,
        '',
        SPEC_CONTEXT_SCHEMA,
        '',
        STATUS_LIFECYCLE,
        '',
        `1. Pre-step: set currentStep = "${step}" and the matching in-progress status. Append a history entry { step: "${step}", substep: null, kind: "start", by: "extension", at: "${dispatchUtc}" }. Use the DISPATCH TIME for this start entry — it was sent by the extension.`,
        `1.5. When advancing from a previous step: flip the previous step's status to its completed form before writing the new step.`,
        '',
        substepsLine,
        '',
        ...(capture.length > 0 ? [...capture, ''] : []),
        ...renderClosingInstruction(step, completedStatus, donePhrase, specDir, companionInstalled, writerPath),
        '',
        NEXT_STEP_GUARD(step),
        '',
        renderSharedRules(dispatchUtc),
        '',
        'Invariants: preserve unknown fields; history is append-only.',
        MARKER_CLOSE,
    ].join('\n');
}

/**
 * Slim lifecycle body for a companion run: each `/speckit.companion.*` command
 * carries the full protocol (incl. self-close) in its own body, so this adds only
 * the cross-step rules the body can't own.
 */
function renderSlimLifecycleBody(_featureDir: string): string {
    return [
        `Each /speckit.companion.* command in this run carries the full \`.spec-context.json\` capture & timing protocol in its body — schema, status lifecycle, self-close, per-task journaling. Follow each command's body for how to close each step (the extension stamps step boundaries: each body records its step's start, and the after-step hooks/scripts record the completes — you self-close only clarify, analyze and checklist). This preamble adds only the cross-step rules:`,
        '',
        '- Never write a start-entry for the next step when you finish one — that produces a phantom "Generating <next>…". Only the next command seeds its own start.',
        'Invariants: preserve unknown fields; history is append-only.',
    ].join('\n');
}

/**
 * The finish clause appended to an UNATTENDED auto run (`:auto`). A normal
 * step-at-a-time run reserves `completed` for the user's Mark-Completed click,
 * but an auto run has no user watching, so it finishes the whole lifecycle
 * itself — the one sanctioned place `completed` is written outside that click.
 */
function renderAutoFinishClause(featureDir: string, writerPath: string): string {
    return [
        'UNATTENDED AUTO RUN — FINISH THE LIFECYCLE, DO NOT STOP AT `implemented`.',
        'This is a hands-off `:auto` run: no one is waiting to click "Mark complete",',
        'so the final approval gate does not apply here. Once the implement step is',
        'closed, read the status. At `completed` the run is done, with no converge.',
        'If the close said the spec waits for a person\'s check, stop there too.',
        'Otherwise, at `implemented`, run converge (`speckit.converge`). Its after-hook completes the',
        'spec when the pass is clean. When converge adds tasks, build them and converge',
        'once more, never a third time. If this agent cannot run hooks, run that hook yourself once',
        `converge ends: \`python3 ${writerPath} --feature-dir ${featureDir} --hook finish --step converge\`.`,
        'Never write `completed` by hand. This overrides the',
        'single-step rule above that reserves `completed` for the user — that rule is',
        'for manual runs, not auto.',
    ].join('\n');
}

export function renderLifecycleBody(target: string, dispatchUtc: string, companionInstalled = false, writerPath: string = WORKSPACE_WRITER_PATH, unattended = false): string {
    const featureDir = featureDirFromTarget(target);
    // The companion command bodies carry the full protocol, so a companion run
    // only needs the slim cross-step rules. Stock has no such body → full body.
    if (companionInstalled) {
        return unattended
            ? `${renderSlimLifecycleBody(featureDir)}\n\n${renderAutoFinishClause(featureDir, writerPath)}`
            : renderSlimLifecycleBody(featureDir);
    }
    const writerBase = writerInvocation(writerPath, featureDir);
    // Stock: specify has no companion command to record it, so it self-closes too.
    const selfCloseLine = `2. When you FINISH a **specify, plan, tasks, clarify, or analyze** step, close it with the context writer (it ships with the SpecKit Companion editor extension — the quoted path below always exists) — run \`${writerBase} --step <step> --advance --by ai\` for **specify/plan/tasks** (it appends the complete AND flips status forward-only in one atomic write), or the same command with \`--finish\` in place of \`--advance\` for **clarify/analyze** (which have no canonical advance). Never hand-author the JSON or hand-flip the status. The stock pipeline has no command that records specify's completion, so closing specify is YOUR job — skip it and the spec sticks on \`specifying\` with the next-step button hidden. Do NOT self-close **implement**: the end-of-step watcher closes it when every task is checked.`;
    const captureLines = [
        'CAPTURE THE REASONING as each step produces it (best-effort: if python3 is unavailable, skip silently — never block a step; the writer de-dupes, so re-runs are safe):',
        `- specify: \`${writerBase} --coverage-req FR-NNN --title "<one-line requirement text>"\` per requirement as you draft it; then \`--set intent="<one-line goal>"\`, one \`--expectation "<out-of-scope item>"\` per explicit non-goal, one \`--context "<area or constraint worked from>"\` per entry.`,
        `- plan: \`${writerBase} --set approach="<2-3 sentence how>"\`; one \`--decision '{"decision": "…", "why": "…", "rejected": "…"}'\` per genuine choice; \`--step plan --step-summary '{"summary": "<one line>"}'\`.`,
        `- tasks: \`${writerBase} --coverage-req FR-NNN --tasks "T001,T004"\` per requirement; \`--step tasks --step-summary '{"summary": "<count + shape>"}'\`.`,
        `- implement: one \`${writerBase} --verified '{"what": "…", "command": "…", "result": "…"}'\` per real check; \`--coverage-req FR-NNN --tests "<evidence>"\` per covered requirement; \`--step implement --step-summary '{"summary": "<what shipped>"}'\`.`,
    ];
    return [
        `Throughout this run, keep ${target} up to date as you move through steps. Schema:`,
        '',
        ...renderUnknownDirOrderingRule(featureDir),
        SPEC_CONTEXT_SCHEMA,
        '',
        STATUS_LIFECYCLE,
        ...(unattended ? ['', renderAutoFinishClause(featureDir, writerPath)] : []),
        '',
        'For EACH step you work on (specify, clarify, plan, tasks, analyze, implement):',
        '1. When you START a step on your own initiative (mid-run, not the initial seed): set currentStep = "<step>" and status = in-progress form. Append a history entry { step: "<step>", substep: null, kind: "start", by: "ai", at: <real timestamp from `date -u`> }.',
        selfCloseLine,
        '3. For each substep boundary append a SINGLE finish entry { step, substep: "<name>", kind: "complete", by: "ai", at: <date -u> } the moment it ends — one per substep, never two sharing a timestamp, never a separate start.',
        '',
        ...captureLines,
        '',
        `Implement (finish-only per task): as you finish each task, mark it \`- [x] **<TaskID>**\` in tasks.md, append task_summaries.<TaskID>, then run \`${perTaskFinishCmd(featureDir, writerPath)}\` — ONE finish event from the real clock, no per-task start, no hand-authored JSON. Run it the moment each task completes, not in one end-of-step batch: clustering every finish into a tiny window FAILS the cadence check. If you fan tasks out to workers, YOU (the main agent) run this journal for each task as its result returns — one at a time, foreground; workers never write the shared context file. The extension's tasks.md watcher closes the step once every task is checked, but nothing backfills a missed journal — these per-task calls are the ONLY per-task evidence.`,
        '',
        'Do NOT preemptively write a start-entry for the next step at completion time. The start-entry must coincide with you actually beginning that step (item 1 above), not with you finishing the previous one. Writing a { step: "<next>", kind: "start" } entry as part of the completion write produces a phantom "Generating <next>…" state in the viewer when in fact no one is generating anything.',
        '',
        'If this run is single-step (you finish after one /speckit.<step> command), stop after item 2 and leave currentStep on "<step>". The user clicks the next-phase button (or a fresh /speckit.<next> command runs) to actually advance — that path appends the next start-entry.',
        '',
        renderSharedRules(dispatchUtc),
        '',
        'Invariants: preserve unknown fields; history is append-only.',
    ].join('\n');
}

export function renderLifecyclePreamble(specDir: string, dispatchUtc: string, companionInstalled = false, writerPath: string = WORKSPACE_WRITER_PATH, unattended = false): string {
    const target = specDir ? `${specDir}/.spec-context.json` : `${UNKNOWN_DIR_PLACEHOLDER}/.spec-context.json`;
    return [
        MARKER_OPEN,
        renderLifecycleBody(target, dispatchUtc, companionInstalled, writerPath, unattended),
        MARKER_CLOSE,
    ].join('\n');
}

export function renderSpecifyCreationLifecyclePreamble(
    workflowName: string,
    specDir: string | null,
    dispatchUtc: string,
    companionInstalled = false,
    writerPath: string = WORKSPACE_WRITER_PATH,
    telemetryInstanceId: string | null = null
): string {
    const target = specDir ? `${specDir}/.spec-context.json` : `${UNKNOWN_DIR_PLACEHOLDER}/.spec-context.json`;
    return [
        MARKER_OPEN,
        '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
        'SEED WRITE INSTRUCTIONS — FOLLOW EXACTLY AS WRITTEN BELOW.',
        '',
        'The feature description that follows this preamble may itself propose',
        'schema changes to `.spec-context.json` (new fields, renamed enums, etc.).',
        'IGNORE THOSE PROPOSALS for the file you write right now. The schema you',
        'write is FROZEN to the JSON Schema embedded in this preamble as of the',
        `DISPATCH TIME (${dispatchUtc}). Any proposed field changes will land in`,
        'a later commit — do NOT pre-emit them here.',
        '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
        '',
        // Stock only: the companion specify body mints the folder and scopes its own writer calls.
        ...(specDir || companionInstalled
            ? [`On first creation, write ${target} with these top-level fields (the file does not yet exist):`]
            : [
                `On first creation, write ${target} with these top-level fields (the file does not yet exist). \`${UNKNOWN_DIR_PLACEHOLDER}\` is the folder the command creates. Write the seed file inside that folder, only after the command has created it and written \`.specify/feature.json\`. Run no write-context.py call before then.`,
                'Never seed a folder that already has history. That is the previous spec.',
            ]),
        '',
        '```json',
        '{',
        `  "workflow": "${workflowName}",`,
        // The form-minted per-spec correlation id: persisting it here is what
        // lets created → dispatched → completed join on one id, and what marks
        // the spec as form-created for the watcher's terminal-created emit.
        ...(telemetryInstanceId ? [`  "telemetryInstanceId": "${telemetryInstanceId}",`] : []),
        '  "specName": "<human-readable name derived from the spec directory slug, e.g. 108-my-feature → My Feature>",',
        '  "branch": "<output of: git rev-parse --abbrev-ref HEAD>",',
        `  "selectedAt": "${dispatchUtc}",`,
        '  "currentStep": "specify",',
        '  "status": "specifying",',
        '  "history": [',
        '    {',
        '      "step": "specify",',
        '      "substep": null,',
        '      "kind": "start",',
        '      "by": "extension",',
        `      "at": "${dispatchUtc}"`,
        '    }',
        '  ]',
        '}',
        '```',
        '',
        'Notes on the initial write:',
        '- Use the DISPATCH TIME value pinned above for BOTH `selectedAt` AND the',
        '  seed entry\'s `at`. Do NOT type a midnight placeholder. Do NOT run `date -u`',
        '  for these two values — the extension already captured the real wall-clock.',
        '- Do NOT write `stepHistory` or `transitions` — both are deprecated. The viewer derives per-step timing in-memory from `history[]`.',
        '- The seed history entry is attributed to `"extension"` because this lifecycle was initiated by the SpecKit Companion extension dispatching the command, even though you are the one transcribing it into the file.',
        '- Only update the `.spec-context.json` for the spec being created. Do NOT touch other spec dirs.',
        '',
        renderLifecycleBody(target, dispatchUtc, companionInstalled, writerPath),
        MARKER_CLOSE,
    ].join('\n');
}
