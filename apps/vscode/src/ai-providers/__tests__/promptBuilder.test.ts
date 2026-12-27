import { itPosix } from '../../core/__tests__/helpers/posix';
import * as vscode from 'vscode';
import {
    buildPrompt,
    buildLifecyclePrompt,
    buildSpecifyCreationPreamble,
    rewriteImageRefsToStaged,
} from '../promptBuilder';
import { HISTORY_ENTRY_BY } from '../../core/types/specContext';

describe('rewriteImageRefsToStaged (#208)', () => {
    it('swaps each markdown image target from its source path to the staged path', () => {
        const src = '/gs/spec-editor/t1/images/a.png';
        const staged = '/Users/x/project/.speckit-companion/spec-editor/s1/images/a.png';
        const body = `intro\n\n![alt](${src})\n\nmore`;

        expect(rewriteImageRefsToStaged(body, { [src]: staged }))
            .toBe(`intro\n\n![alt](${staged})\n\nmore`);
    });

    it('rewrites every occurrence of a repeated source path', () => {
        const src = '/gs/i.png';
        const staged = '/ws/.speckit-companion/i.png';
        const body = `![a](${src}) and ![b](${src})`;

        expect(rewriteImageRefsToStaged(body, { [src]: staged }))
            .toBe(`![a](${staged}) and ![b](${staged})`);
    });

    it('leaves a body without the source link untouched', () => {
        const body = 'no images here';
        expect(rewriteImageRefsToStaged(body, { '/gs/x.png': '/ws/x.png' })).toBe(body);
    });

    it('is a no-op for an empty mapping', () => {
        const body = '![a](/gs/x.png)';
        expect(rewriteImageRefsToStaged(body, {})).toBe(body);
    });

    it('does not rewrite a bare path occurrence outside a markdown link target', () => {
        const src = '/gs/x.png';
        const staged = '/ws/x.png';
        // The path appears in prose, not as `](path)`. Left alone.
        const body = `the file at ${src} is attached`;
        expect(rewriteImageRefsToStaged(body, { [src]: staged })).toBe(body);
    });
});

describe('buildPrompt', () => {
    const originalGetConfig = vscode.workspace.getConfiguration;

    function mockConfig(enabled: boolean): void {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = jest
            .fn()
            .mockReturnValue({ get: jest.fn().mockReturnValue(enabled) });
    }

    afterEach(() => {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = originalGetConfig;
    });

    describe('when aiContextInstructions is enabled (default)', () => {
        beforeEach(() => mockConfig(true));

        it('wraps command with preamble for each known step', () => {
            for (const step of ['specify', 'plan', 'tasks', 'implement'] as const) {
                const out = buildPrompt({
                    command: '/speckit.' + step + ' specs/001-demo',
                    step,
                    specDir: 'specs/001-demo',
                });
                expect(out).toContain('<!-- speckit-companion:context-update -->');
                expect(out).toContain('<!-- /speckit-companion:context-update -->');
                expect(out).toContain(`currentStep = "${step}"`);
                expect(out.endsWith('/speckit.' + step + ' specs/001-demo')).toBe(true);
            }
        });

        it('closes analyze finish-only via the script — no status advance (clarify/analyze have no canonical advance)', () => {
            const out = buildPrompt({
                command: '/speckit.analyze specs/001-demo',
                step: 'analyze',
                specDir: 'specs/001-demo',
            });
            expect(out).toContain('--step analyze --finish --by ai');
            expect(out).not.toContain('--step analyze --advance');
            expect(out).toContain('Done analyzing');
        });

        it('closes clarify finish-only via the script — no status advance', () => {
            const out = buildPrompt({
                command: '/speckit.clarify specs/001-demo',
                step: 'clarify',
                specDir: 'specs/001-demo',
            });
            expect(out).toContain('--step clarify --finish --by ai');
            expect(out).not.toContain('--step clarify --advance');
            expect(out).toContain('Done clarifying');
        });

        it.each(['clarify', 'analyze', 'checklist'] as const)('asks %s for its finish only, and to leave the status and current step alone', (step) => {
            const out = buildPrompt({ command: 'x', step, specDir: 'specs/001-demo' });
            expect(out).toContain(`--step ${step} --finish --by ai`);
            expect(out).toContain("Leave the spec's status and currentStep as they are");
            expect(out).not.toContain('currentStep = ');
        });

        it('warns against writing the deprecated stepHistory/transitions fields, and requires real timestamps', () => {
            const out = buildPrompt({ command: 'x', step: 'plan', specDir: 'specs/001-demo' });
            expect(out).toContain('Do NOT write `stepHistory` or `transitions`');
            expect(out).toContain('date -u +"%Y-%m-%dT%H:%M:%SZ"');
        });

        it('lists canonical substeps for the given step', () => {
            const out = buildPrompt({ command: '/speckit.plan x', step: 'plan', specDir: 'specs/001-demo' });
            expect(out).toContain('Canonical substeps for plan: research, design');
        });

        it('documents the task_summaries field shapes (spec 095)', () => {
            const out = buildPrompt({
                command: '/speckit.implement x',
                step: 'implement',
                specDir: 'specs/001-demo',
            });
            // status vocabulary is explicit
            expect(out).toContain('"DONE" or "DONE_WITH_CONCERNS"');
            // concerns + files must be string[]
            expect(out).toContain('concerns is string[]');
            expect(out).toContain('files is string[]');
            // empty concerns must be omitted, never a sentinel string
            expect(out).toContain('Omit concerns when empty');
            expect(out).toContain('never write "None"/"N/A"');
        });

        it('tells implement to journal each task finish via a script (finish-only)', () => {
            const out = buildPrompt({
                command: '/speckit.implement x',
                step: 'implement',
                specDir: 'specs/001-demo',
            });
            // Finish-only: one script-stamped finish per task (reliable + honest deltas),
            // no per-task start, no hand-authored JSON.
            expect(out).toContain('finish-only');
            expect(out).toContain('--task <TaskID> --kind complete --by ai');
            expect(out).toContain('--feature-dir "specs/001-demo"');
            expect(out).toContain('task_summaries');
            // implement still does not self-close the STEP — the hook closes it.
            expect(out).not.toContain('Flip status to "implemented"');
            expect(out).toContain('do NOT append a step-level "complete" entry for implement');
        });

        it('records each substep as a single finish (no start, no shared timestamp)', () => {
            const out = buildPrompt({ command: 'x', step: 'plan', specDir: 'specs/001-demo' });
            expect(out).toContain('SINGLE finish entry');
            expect(out).toContain('never two sharing a timestamp');
        });

        it('the multi-step lifecycle prompt journals per-task finishes via the script', () => {
            const out = buildLifecyclePrompt('/sdd:auto x', 'specs/001-demo');
            expect(out).toContain('--task <TaskID> --kind complete --by ai');
            expect(out).toContain('--feature-dir "specs/001-demo"');
        });

        it('companion specify gets a slim preamble — no protocol prose, body records completion', () => {
            const out = buildPrompt({ command: '/speckit.companion.specify x', step: 'specify', specDir: 'specs/001-demo' });
            // Slim: the companion command body owns the schema/status/self-close protocol.
            expect(out).not.toContain('"required": ["workflow"');
            expect(out).not.toContain('--step specify --advance');
            expect(out).toContain("This command's body carries the full");
        });

        it('stock specify SELF-closes via --advance — no companion command to record it', () => {
            const out = buildPrompt({ command: '/speckit.specify x', step: 'specify', specDir: 'specs/001-demo' });
            expect(out).toContain('--step specify --advance --by ai');
        });

        it.each(['specify', 'plan', 'tasks', 'implement'] as const)(
            'a stock %s step is never told its command body carries the protocol',
            step => {
                const out = buildPrompt({ command: `/speckit.${step}`, step, specDir: 'specs/001-demo' });
                expect(out).not.toContain("command's body carries the full");
                expect(out).toContain('"required": ["workflow"');
                expect(out).toContain('Writing a start-entry for the next step here is a lie');
            }
        );

        it('classifies by the command VERB, not its args — a stock command with "companion" in the path stays stock (full preamble)', () => {
            const out = buildPrompt({ command: '/speckit.plan specs/123-companion-feature', step: 'plan', specDir: 'specs/123-companion-feature' });
            // Stock → full preamble (the only capture source); must NOT be slimmed.
            expect(out).toContain("required");
            expect(out).not.toContain("This command's body carries the full");
            expect(out).toContain('--step plan --advance --by ai');
        });

        it('returns raw command when step is unknown', () => {
            const out = buildPrompt({
                command: '/speckit.unknown',
                step: 'unknown',
                specDir: 'specs/001-demo',
            });
            expect(out).toBe('/speckit.unknown');
        });

        it('returns raw command when step is omitted', () => {
            const out = buildPrompt({ command: '/speckit.constitution' });
            expect(out).toBe('/speckit.constitution');
        });

        it('only embeds the workspace-relative specDir, not absolute paths', () => {
            const out = buildPrompt({
                command: '/speckit.plan specs/001-demo',
                step: 'plan',
                specDir: 'specs/001-demo',
            });
            expect(out).not.toMatch(/\/Users\//);
            expect(out).not.toMatch(/\/home\//);
            expect(out).toContain('specs/001-demo/.spec-context.json');
        });
    });

    describe('when aiContextInstructions is disabled', () => {
        beforeEach(() => mockConfig(false));

        it('returns raw command byte-identical to input', () => {
            const cmd = '/speckit.plan specs/001-demo';
            const out = buildPrompt({ command: cmd, step: 'plan', specDir: 'specs/001-demo' });
            expect(out).toBe(cmd);
        });
    });

    it('preamble stays under ~6500 chars per step (schema-inclusive budget)', () => {
        // After embedding the JSON Schema contract + authorship/dispatch-time rules
        // (round 3, F10/F14), preambles run ~6k chars. Bound kept generous-but-finite
        // to catch unintentional bloat.
        mockConfig(true);
        for (const step of ['specify', 'clarify', 'plan', 'tasks', 'analyze', 'implement'] as const) {
            const out = buildPrompt({ command: 'x', step, specDir: 'specs/001-demo' });
            expect(out.length).toBeLessThan(6500);
        }
    });

    it('embeds a JSON Schema for .spec-context.json', () => {
        mockConfig(true);
        const out = buildPrompt({ command: 'x', step: 'plan', specDir: 'specs/001-demo' });
        expect(out).toContain('```jsonschema');
        expect(out).toContain('"required": ["workflow", "specName", "currentStep", "status", "history"]');
        expect(out).toContain('`history` is APPEND-ONLY');
        expect(out).toContain('last `history[]` entry');
        // workflow is now an open string type, no longer an enum of speckit/sdd.
        expect(out).toContain('"workflow":    { "type": "string" }');
        expect(out).not.toContain('"enum": ["speckit", "sdd"]');
        // The `by` enum is rendered from the canonical author list rather than
        // retyped here — a hardcoded copy in this test is how the block came to
        // omit `derive` while still passing.
        expect(out).toContain(`"by":      { "enum": [${HISTORY_ENTRY_BY.map(a => `"${a}"`).join(',')}] }`);
        expect(out).not.toContain('sdd-skill');
    });

    it('preamble includes canonical status lifecycle', () => {
        mockConfig(true);
        const out = buildPrompt({ command: 'x', step: 'specify', specDir: 'specs/001-demo' });
        expect(out).toContain('Canonical statuses:');
        expect(out).toContain('ready-to-implement');
    });

    it('instructs the model to LEAVE currentStep on the current step (per-step commands do not advance)', () => {
        // Per-step preambles (one call to /speckit.<step>) finish when the
        // step is done. The AI must NOT preemptively advance currentStep or
        // append a start-entry for the next step — that's the user's click
        // (or the extension's startStep) to make. Doing so creates the
        // phantom "Generating <next>…" state the schema cleanup exists to
        // prevent.
        mockConfig(true);
        for (const step of ['specify', 'plan', 'tasks', 'implement'] as const) {
            const out = buildPrompt({ command: 'x', step, specDir: 'specs/001-demo' });
            expect(out).toContain(`Leave currentStep on "${step}"`);
            expect(out).not.toContain('ATOMICALLY (in the same write');
            expect(out).not.toContain('append a start history entry');
        }
    });

    // F8 regression: the implement step finishes at status="implemented",
    // NOT "completed". The user owns the final closure click. The preamble
    // must not instruct Copilot to write "completed" (the previous
    // misconfiguration that bypassed the Mark-Completed gate).
    it('keeps the implement step at "implemented", never "completed" (F8), and lets the hook close it', () => {
        mockConfig(true);
        const out = buildPrompt({ command: 'x', step: 'implement', specDir: 'specs/001-demo' });
        // The AI no longer flips implement status — the end-of-step hook does.
        expect(out).not.toContain('Flip status to "implemented"');
        expect(out).not.toContain('Flip status to "completed"');
        // The implemented-vs-completed distinction stays in the status lifecycle.
        expect(out).toContain('the implement step completes at "implemented"');
        expect(out).toContain("user's final approval gate");
    });
});

describe('buildLifecyclePrompt', () => {
    const originalGetConfig = vscode.workspace.getConfiguration;

    function mockConfig(enabled: boolean): void {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = jest
            .fn()
            .mockReturnValue({ get: jest.fn().mockReturnValue(enabled) });
    }

    afterEach(() => {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = originalGetConfig;
    });

    it('wraps command with lifecycle preamble', () => {
        mockConfig(true);
        const out = buildLifecyclePrompt('/speckit.implement "specs/001"', 'specs/001');
        expect(out).toContain('<!-- speckit-companion:context-update -->');
        expect(out).toContain('keep');
        expect(out).toContain('specs/001/.spec-context.json');
        expect(out).toContain('Canonical statuses:');
        expect(out).toContain('/speckit.implement "specs/001"');
    });

    it('returns raw command when disabled', () => {
        mockConfig(false);
        const cmd = '/speckit.implement "specs/001"';
        expect(buildLifecyclePrompt(cmd, 'specs/001')).toBe(cmd);
    });

    it('does NOT instruct preemptive advance — start-entry coincides with the AI actually starting that step', () => {
        // The old (item 4) rule told the AI to atomically append the next
        // step's start-entry at the *completion* of the previous step. That
        // produces a phantom "Generating <next>…" state when the AI doesn't
        // actually continue (e.g. spec-editor "Create" dispatch is one-shot).
        // The new rule: the start-entry must coincide with the AI actually
        // beginning that step (item 1), not with finishing the previous one.
        mockConfig(true);
        const out = buildLifecyclePrompt('/speckit.implement "specs/001"', 'specs/001');
        expect(out).not.toContain('ATOMICALLY (same write as the completion entry)');
        expect(out).not.toContain('set currentStep to the next step in the canonical sequence');
        // And it explicitly warns against the phantom state.
        expect(out).toContain('Do NOT preemptively write a start-entry for the next step');
        expect(out).toContain('phantom "Generating <next>…" state');
    });
});

describe('buildSpecifyCreationPreamble', () => {
    const originalGetConfig = vscode.workspace.getConfiguration;

    function mockConfig(enabled: boolean): void {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = jest
            .fn()
            .mockReturnValue({ get: jest.fn().mockReturnValue(enabled) });
    }

    afterEach(() => {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = originalGetConfig;
    });

    it('emits the marker block when enabled', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', null);
        expect(out).toContain('<!-- speckit-companion:context-update -->');
        expect(out).toContain('<!-- /speckit-companion:context-update -->');
    });

    it('includes the workflow name passed in', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('custom-flow', null);
        expect(out).toContain('"workflow": "custom-flow"');
    });

    it('seeds a history entry attributed to "extension"', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', null);
        expect(out).toContain('"step": "specify"');
        expect(out).toContain('"by": "extension"');
        // The writer no longer emits `from` — the seed entry must not carry it.
        expect(out).not.toContain('"from"');
        // The seed must go into `history`, not the deprecated `transitions` field.
        expect(out).toContain('"history": [');
        expect(out).not.toContain('"transitions": [');
    });

    it('includes lifecycle framing so chat history carries rules forward', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', null);
        expect(out).toContain('For EACH step you work on');
        expect(out).toContain('specify, clarify, plan, tasks, analyze, implement');
    });

    it('does NOT carry an atomic-advance rule (start-entry coincides with the AI starting the next step)', () => {
        // Regression: previously this preamble told the AI to atomically
        // append the next step's start-entry on completion of the current
        // step. For the spec-editor's "Create" dispatch — which is
        // single-step — that produced a phantom plan-start entry the
        // moment specify finished. The lifecycle body must instead tie
        // start-entries to actually-starting the next step.
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', null);
        expect(out).not.toContain('ATOMICALLY (same write as the completion entry)');
        expect(out).not.toContain('set currentStep to the next step in the canonical sequence');
        expect(out).toContain('Do NOT preemptively write a start-entry for the next step');
    });

    it('includes the date -u timestamp rule from SHARED_RULES', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', null);
        expect(out).toContain('date -u +"%Y-%m-%dT%H:%M:%SZ"');
    });

    it('warns against writing deprecated stepHistory/transitions and seeds only history', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', null);
        expect(out).toContain('Do NOT write `stepHistory` or `transitions`');
        expect(out).not.toContain('"stepHistory": {}');
        expect(out).not.toContain('"transitions": [');
    });

    it('uses <specDir> placeholder when dir is unknown', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', null);
        expect(out).toContain('<specDir>/.spec-context.json');
        // The folder is minted by the command: no writer call may run before it
        // exists, and every rendered call is scoped to it rather than to the
        // pointer that still names the previous spec.
        expect(out).toContain('Run NO write-context.py call before the command has created `specs/<NNN>-<slug>/` and written `.specify/feature.json`.');
        expect(out).toContain('--feature-dir "<the folder the command just created>"');
        expect(out).toMatch(/--feature-dir "<the folder the command just created>" --step <step> --advance --by ai/);
        expect(out).toContain('Never run these against a folder that already has history. That is the previous spec.');
    });

    it('substitutes the real spec dir when provided', () => {
        mockConfig(true);
        const out = buildSpecifyCreationPreamble('speckit', 'specs/108-demo');
        expect(out).toContain('specs/108-demo/.spec-context.json');
        expect(out).not.toContain('<specDir>/.spec-context.json');
    });

    it('returns empty string when disabled', () => {
        mockConfig(false);
        expect(buildSpecifyCreationPreamble('speckit', null)).toBe('');
    });

    it('never pins a profile in the seed JSON (the profile axis is retired)', () => {
        mockConfig(true);
        expect(buildSpecifyCreationPreamble('speckit', null)).not.toContain('"profile"');
        expect(buildSpecifyCreationPreamble('companion', null)).not.toContain('"profile"');
    });

    it('seeds the chosen workflow name verbatim', () => {
        mockConfig(true);
        expect(buildSpecifyCreationPreamble('companion', null)).toContain('"workflow": "companion"');
        expect(buildSpecifyCreationPreamble('speckit', null)).toContain('"workflow": "speckit"');
    });
});

describe('bundled writer path in stock preambles (#408)', () => {
    const originalGetConfig = vscode.workspace.getConfiguration;
    const originalGetExtension = vscode.extensions.getExtension;

    function mockConfig(enabled: boolean): void {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = jest
            .fn()
            .mockReturnValue({ get: jest.fn().mockReturnValue(enabled) });
    }

    function mockExtensionPath(p: string | undefined): void {
        (vscode.extensions as unknown as { getExtension: unknown }).getExtension = jest
            .fn()
            .mockReturnValue(p ? { extensionPath: p } : undefined);
    }

    beforeEach(() => mockConfig(true));
    afterEach(() => {
        (vscode.workspace as unknown as { getConfiguration: unknown }).getConfiguration = originalGetConfig;
        (vscode.extensions as unknown as { getExtension: unknown }).getExtension = originalGetExtension;
    });

    itPosix('references the quoted bundled writer, never the bare workspace path (spaces in install dir survive)', () => {
        mockExtensionPath('/Users/dev/.vscode/extensions/alfredoperez.speckit-companion-1.0.0');
        const out = buildPrompt({ command: '/speckit.plan specs/001-demo', step: 'plan', specDir: 'specs/001-demo' });
        expect(out).toContain('python3 "/Users/dev/.vscode/extensions/alfredoperez.speckit-companion-1.0.0/apps/speckit-extension/scripts/write-context.py"');
        expect(out).not.toContain('python3 .specify/extensions/companion/scripts/write-context.py');
    });

    it('falls back to the workspace-relative path when the extension cannot resolve itself', () => {
        mockExtensionPath(undefined);
        const out = buildPrompt({ command: '/speckit.plan specs/001-demo', step: 'plan', specDir: 'specs/001-demo' });
        expect(out).toContain('python3 ".specify/extensions/companion/scripts/write-context.py"');
    });

    it('stock specify instructs the ICE capture: intent, expectations, context, requirement titles', () => {
        mockExtensionPath('/ext/home');
        const out = buildPrompt({ command: '/speckit.specify specs/001-demo', step: 'specify', specDir: 'specs/001-demo' });
        expect(out).toContain('--set intent=');
        expect(out).toContain('--expectation');
        expect(out).toContain('--context');
        expect(out).toContain('--coverage-req FR-NNN --title');
        expect(out).toContain('CAPTURE THE REASONING');
        expect(out).toContain('skip silently');
    });

    it('stock plan/tasks/implement instruct their capture blocks', () => {
        mockExtensionPath('/ext/home');
        const plan = buildPrompt({ command: '/speckit.plan specs/001-demo', step: 'plan', specDir: 'specs/001-demo' });
        expect(plan).toContain('--set approach=');
        expect(plan).toContain('--decision');
        expect(plan).toContain('--step plan --step-summary');

        const tasks = buildPrompt({ command: '/speckit.tasks specs/001-demo', step: 'tasks', specDir: 'specs/001-demo' });
        expect(tasks).toContain('--coverage-req FR-NNN --tasks');

        const impl = buildPrompt({ command: '/speckit.implement specs/001-demo', step: 'implement', specDir: 'specs/001-demo' });
        expect(impl).toContain('--verified');
        expect(impl).toContain('--coverage-req FR-NNN --tests');
        expect(impl).toContain('--step implement --step-summary');
    });

    it('the lifecycle preamble carries the per-step capture map and the corrected prose', () => {
        mockExtensionPath('/ext/home');
        const out = buildLifecyclePrompt('/speckit.implement "specs/001"', 'specs/001');
        expect(out).toContain('CAPTURE THE REASONING');
        expect(out).toContain('- specify: ');
        expect(out).toContain('- implement: ');
        expect(out).toContain('it ships with the SpecKit Companion editor extension');
        expect(out).not.toContain('There is no companion extension here');
    });

    it('companion slim preambles are unchanged: no capture block, no writer path', () => {
        mockExtensionPath('/ext/home');
        const slim = buildPrompt({ command: '/speckit.companion.plan specs/001-demo', step: 'plan', specDir: 'specs/001-demo' });
        expect(slim).toContain("This command's body carries the full");
        expect(slim).not.toContain('CAPTURE THE REASONING');
        expect(slim).not.toContain('write-context.py');

        const slimLifecycle = buildLifecyclePrompt('/speckit.companion.implement "specs/001"', 'specs/001');
        expect(slimLifecycle).toContain('carries the full `.spec-context.json` capture & timing protocol in its body');
        expect(slimLifecycle).not.toContain('CAPTURE THE REASONING');
    });

    it('clarify keeps no capture block (nothing step-specific to record)', () => {
        mockExtensionPath('/ext/home');
        const out = buildPrompt({ command: '/speckit.clarify specs/001-demo', step: 'clarify', specDir: 'specs/001-demo' });
        expect(out).not.toContain('CAPTURE THE REASONING');
    });
});
