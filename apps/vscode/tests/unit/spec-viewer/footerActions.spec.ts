import {
    getFooterActions,
    getApproveLabel,
    withScopeSuffix,
    FOOTER_ACTIONS,
} from '../../../src/features/spec-viewer/footerActions';
import {
    SpecContext,
    StepHistoryEntry,
} from '../../../src/core/types/specContext';
import type { WorkflowStepConfig } from '../../../src/features/workflows/types';
import {
    SpecStatuses,
    Workflows,
    FooterActionIds,
    WorkflowSteps,
} from '../../../src/core/constants';

const WORKFLOW_STEPS: WorkflowStepConfig[] = [
    { name: 'specify', label: 'Specification', command: 'myflow:specify', file: 'spec.md' },
    { name: 'plan', label: 'Plan', command: 'myflow:plan', file: 'plan.md' },
    { name: 'tasks', label: 'Tasks', command: 'myflow:tasks', file: 'tasks.md' },
    { name: 'implement', label: 'Implement', command: 'myflow:implement', actionOnly: true },
];

type SH = Record<string, StepHistoryEntry>;

function baseCtx(overrides: Partial<SpecContext> = {}): SpecContext {
    return {
        workflow: Workflows.SPECKIT_COMPANION,
        specName: 't',
        branch: 'main',
        currentStep: WorkflowSteps.SPECIFY,
        status: 'draft',
        history: [],
        ...overrides,
    };
}

describe('getFooterActions (US6 — scope + visibility)', () => {
    it('all actions carry scope metadata and tooltip states scope', () => {
        for (const a of FOOTER_ACTIONS) {
            expect(a.scope === 'spec' || a.scope === 'step').toBe(true);
            const t = withScopeSuffix(a);
            expect(t).toMatch(/Affects whole spec|Affects this step/);
        }
    });

    it('Start is no longer part of the footer catalog', () => {
        const ids = FOOTER_ACTIONS.map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.START);
    });

    it('Regenerate hidden when step has no startedAt (acceptance 4)', () => {
        const ctx = baseCtx();
        const actions = getFooterActions(ctx, WorkflowSteps.PLAN);
        expect(actions.find(a => a.id === FooterActionIds.REGENERATE)).toBeUndefined();
    });

    it('Regenerate visible once step has been started', () => {
        const ctx = baseCtx();
        const sh: SH = { plan: { startedAt: 'a', completedAt: null } };
        const actions = getFooterActions(ctx, WorkflowSteps.PLAN, undefined, sh);
        expect(actions.find(a => a.id === FooterActionIds.REGENERATE)).toBeDefined();
    });

    it('tooltip suffix naming is correct for spec vs step scope', () => {
        const archive = FOOTER_ACTIONS.find(a => a.id === FooterActionIds.ARCHIVE)!;
        const regen = FOOTER_ACTIONS.find(a => a.id === FooterActionIds.REGENERATE)!;
        expect(withScopeSuffix(archive)).toMatch(/whole spec/);
        expect(withScopeSuffix(regen)).toMatch(/this step/);
    });

    it('step-scoped actions hidden when spec is completed', () => {
        const ctx = baseCtx({
            status: SpecStatuses.COMPLETED,
            currentStep: WorkflowSteps.TASKS,
        });
        const sh: SH = {
            specify: { startedAt: 'a', completedAt: 'b' },
            plan: { startedAt: 'a', completedAt: 'b' },
            tasks: { startedAt: 'a', completedAt: null },
        };
        const actions = getFooterActions(ctx, WorkflowSteps.TASKS, undefined, sh);
        const ids = actions.map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.REGENERATE);
        expect(ids).not.toContain(FooterActionIds.APPROVE);
        // Spec-scoped actions still apply for terminal-state lifecycle.
        expect(ids).toContain(FooterActionIds.REACTIVATE);
    });

    it('step-scoped actions hidden when spec is archived', () => {
        const ctx = baseCtx({
            status: SpecStatuses.ARCHIVED,
            currentStep: WorkflowSteps.TASKS,
        });
        const sh: SH = { tasks: { startedAt: 'a', completedAt: null } };
        const actions = getFooterActions(ctx, WorkflowSteps.TASKS, undefined, sh);
        const ids = actions.map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.REGENERATE);
        expect(ids).not.toContain(FooterActionIds.APPROVE);
        expect(ids).toContain(FooterActionIds.REACTIVATE);
    });
});

describe('isSpecDone gate — Archive / Mark complete visibility', () => {
    const NOT_DONE_STATUSES: SpecContext['status'][] = [
        'draft',
        'specifying',
        'specified',
        'planning',
        'planned',
        'tasking',
        'ready-to-implement',
        'implementing',
    ];

    for (const status of NOT_DONE_STATUSES) {
        it(`hides Archive and Mark complete when status='${status}'`, () => {
            const ctx = baseCtx({
                workflow: 'my-workflow',
                status,
                currentStep: WorkflowSteps.SPECIFY,
            });
            const ids = getFooterActions(ctx, WorkflowSteps.SPECIFY).map(a => a.id);
            expect(ids).not.toContain(FooterActionIds.ARCHIVE);
            expect(ids).not.toContain(FooterActionIds.COMPLETE);
        });
    }

    it("shows Archive and Mark complete when status='implemented' (final approval gate)", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'implemented',
            currentStep: WorkflowSteps.IMPLEMENT,
        });
        const sh: SH = { implement: { startedAt: 'a', completedAt: 'b' } };
        const ids = getFooterActions(ctx, WorkflowSteps.IMPLEMENT, undefined, sh).map(a => a.id);
        expect(ids).toContain(FooterActionIds.ARCHIVE);
        expect(ids).toContain(FooterActionIds.COMPLETE);
    });

    it("shows Archive, Mark complete, and Regenerate when status='implemented'", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'implemented',
            currentStep: WorkflowSteps.IMPLEMENT,
        });
        const sh: SH = { implement: { startedAt: 'a', completedAt: 'b' } };
        const ids = getFooterActions(ctx, WorkflowSteps.IMPLEMENT, undefined, sh).map(a => a.id);
        expect(ids).toContain(FooterActionIds.ARCHIVE);
        expect(ids).toContain(FooterActionIds.COMPLETE);
        expect(ids).toContain(FooterActionIds.REGENERATE);
        expect(ids).not.toContain(FooterActionIds.APPROVE);
    });

    it("shows Archive but hides Mark complete when status='completed' (terminal)", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: SpecStatuses.COMPLETED,
            currentStep: WorkflowSteps.IMPLEMENT,
        });
        const ids = getFooterActions(ctx, WorkflowSteps.IMPLEMENT).map(a => a.id);
        expect(ids).toContain(FooterActionIds.ARCHIVE);
        expect(ids).not.toContain(FooterActionIds.COMPLETE);
    });

    it('keeps Archive hidden when archived (already in terminal-archived)', () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: SpecStatuses.ARCHIVED,
            currentStep: WorkflowSteps.IMPLEMENT,
        });
        const ids = getFooterActions(ctx, WorkflowSteps.IMPLEMENT).map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.ARCHIVE);
    });
});

describe('Approve advance button across the lifecycle', () => {
    it("stays visible at status='specified' so user can click Plan", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'specified',
            currentStep: WorkflowSteps.SPECIFY,
        });
        const sh: SH = { specify: { startedAt: 'a', completedAt: 'b' } };
        const actions = getFooterActions(ctx, WorkflowSteps.SPECIFY, WORKFLOW_STEPS, sh);
        const approve = actions.find(a => a.id === FooterActionIds.APPROVE);
        expect(approve).toBeDefined();
        expect(approve!.label).toBe('Run plan');
    });

    it("stays visible at status='planned' so user can click Tasks", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'planned',
            currentStep: WorkflowSteps.PLAN,
        });
        const sh: SH = {
            specify: { startedAt: 'a', completedAt: 'b' },
            plan: { startedAt: 'c', completedAt: 'd' },
        };
        const actions = getFooterActions(ctx, WorkflowSteps.PLAN, WORKFLOW_STEPS, sh);
        const approve = actions.find(a => a.id === FooterActionIds.APPROVE);
        expect(approve).toBeDefined();
        expect(approve!.label).toBe('Run tasks');
    });

    it("stays visible at status='ready-to-implement' so user can click Implement", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'ready-to-implement',
            currentStep: WorkflowSteps.TASKS,
        });
        const sh: SH = {
            specify: { startedAt: 'a', completedAt: 'b' },
            plan: { startedAt: 'c', completedAt: 'd' },
            tasks: { startedAt: 'e', completedAt: 'f' },
        };
        const actions = getFooterActions(ctx, WorkflowSteps.TASKS, WORKFLOW_STEPS, sh);
        const approve = actions.find(a => a.id === FooterActionIds.APPROVE);
        expect(approve).toBeDefined();
        expect(approve!.label).toBe('Run implement');
    });

    it("hides at status='implemented' (last step done, no later step exists)", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'implemented',
            currentStep: WorkflowSteps.IMPLEMENT,
        });
        const sh: SH = { implement: { startedAt: 'a', completedAt: 'b' } };
        const ids = getFooterActions(ctx, WorkflowSteps.IMPLEMENT, WORKFLOW_STEPS, sh).map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.APPROVE);
    });

    it('hides on the specify tab once a later step has started', () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'planning',
            currentStep: WorkflowSteps.PLAN,
        });
        const sh: SH = {
            specify: { startedAt: 'a', completedAt: 'b' },
            plan: { startedAt: 'c', completedAt: null },
        };
        const ids = getFooterActions(ctx, WorkflowSteps.SPECIFY, WORKFLOW_STEPS, sh).map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.APPROVE);
    });

    // F5 regression: the implement step never shows an Approve action. The
    // closure surface for implement is `Mark complete` (status === 'implemented'
    // or 'completed'). Letting Approve also surface produced a phantom
    // "Complete" button the moment Copilot ticked all task checkboxes — before
    // status had actually flipped to `implemented`.
    it("never shows Approve on the implement step, even while in-flight", () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'implementing',
            currentStep: WorkflowSteps.IMPLEMENT,
        });
        const sh: SH = { implement: { startedAt: 'a', completedAt: null } };
        const ids = getFooterActions(ctx, WorkflowSteps.IMPLEMENT, WORKFLOW_STEPS, sh).map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.APPROVE);
    });
});

describe('In-flight footer (the screenshot scenario)', () => {
    it('reproduces the user-reported screenshot: only Regenerate + dynamic Approve', () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'specifying',
            currentStep: WorkflowSteps.SPECIFY,
        });
        const sh: SH = { specify: { startedAt: 'a', completedAt: null } };
        const ids = getFooterActions(ctx, WorkflowSteps.SPECIFY, WORKFLOW_STEPS, sh).map(a => a.id);
        expect(ids).not.toContain(FooterActionIds.ARCHIVE);
        expect(ids).not.toContain(FooterActionIds.COMPLETE);
        expect(ids).not.toContain(FooterActionIds.START);
        expect(ids).toContain(FooterActionIds.REGENERATE);
        expect(ids).toContain(FooterActionIds.APPROVE);
    });

    it('on plan tab while planning: Regenerate + Approve labelled "Tasks"', () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'planning',
            currentStep: WorkflowSteps.PLAN,
        });
        const sh: SH = {
            specify: { startedAt: 'a', completedAt: 'b' },
            plan: { startedAt: 'c', completedAt: null },
        };
        const actions = getFooterActions(ctx, WorkflowSteps.PLAN, WORKFLOW_STEPS, sh);
        const approve = actions.find(a => a.id === FooterActionIds.APPROVE);
        expect(approve!.label).toBe('Run tasks');
        expect(actions.map(a => a.id)).not.toContain(FooterActionIds.ARCHIVE);
    });

    it('pure draft (no startedAt) renders no buttons at all', () => {
        const ctx = baseCtx({ workflow: 'my-workflow', status: 'draft' });
        const ids = getFooterActions(ctx, WorkflowSteps.SPECIFY).map(a => a.id);
        expect(ids).toEqual([]);
    });
});

describe('getApproveLabel', () => {
    it('returns next step label when one exists', () => {
        expect(getApproveLabel('specify', WORKFLOW_STEPS)).toBe('Run plan');
        expect(getApproveLabel('plan', WORKFLOW_STEPS)).toBe('Run tasks');
        expect(getApproveLabel('tasks', WORKFLOW_STEPS)).toBe('Run implement');
    });

    it('returns "Mark complete" for the final step', () => {
        expect(getApproveLabel('implement', WORKFLOW_STEPS)).toBe('Mark complete');
    });

    it('falls back to "Approve" when no workflow steps provided', () => {
        expect(getApproveLabel('specify', undefined)).toBe('Approve');
        expect(getApproveLabel('specify', [])).toBe('Approve');
    });

    it('falls back to "Approve" when current step is not in workflow', () => {
        expect(getApproveLabel('clarify', WORKFLOW_STEPS)).toBe('Approve');
    });

    it('uses capitalized step name when label is missing', () => {
        const stepsNoLabel: WorkflowStepConfig[] = [
            { name: 'specify', command: 'x' },
            { name: 'plan', command: 'y' },
        ];
        expect(getApproveLabel('specify', stepsNoLabel)).toBe('Run plan');
    });
});

describe('getFooterActions Approve label is dynamic', () => {
    it('relabels Approve to next step name when workflow steps are passed', () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'specifying',
            currentStep: WorkflowSteps.SPECIFY,
        });
        const sh: SH = { specify: { startedAt: 'a', completedAt: null } };
        const actions = getFooterActions(ctx, WorkflowSteps.SPECIFY, WORKFLOW_STEPS, sh);
        const approve = actions.find(a => a.id === FooterActionIds.APPROVE);
        expect(approve).toBeDefined();
        expect(approve!.label).toBe('Run plan');
    });

    it('keeps default "Approve" label when no workflow steps are passed', () => {
        const ctx = baseCtx({
            workflow: 'my-workflow',
            status: 'specifying',
            currentStep: WorkflowSteps.SPECIFY,
        });
        const sh: SH = { specify: { startedAt: 'a', completedAt: null } };
        const actions = getFooterActions(ctx, WorkflowSteps.SPECIFY, undefined, sh);
        const approve = actions.find(a => a.id === FooterActionIds.APPROVE);
        expect(approve!.label).toBe('Approve');
    });
});
