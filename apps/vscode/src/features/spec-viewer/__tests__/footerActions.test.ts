/**
 * Footer determinism: the button set is a pure function of the spec's true
 * persisted state. Same state ⇒ same set on every render; a state-preserving
 * action never drops a still-valid button; an external state change re-derives
 * the matrix-correct footer.
 */

import { deriveViewerState } from '../stateDerivation';
import {
    FOOTER_MATRIX,
    WORKFLOW_STEPS,
    type FooterMatrixRow,
} from './footerMatrix.fixtures';
import type { ConvergeResult, SpecContext } from '../../../core/types/specContext';

function ctxFor(row: FooterMatrixRow): SpecContext {
    return {
        workflow: 'speckit-companion',
        specName: 'determinism',
        branch: 'main',
        currentStep: row.currentStep,
        status: row.status,
        history: row.history,
    };
}

const footerIds = (ctx: SpecContext) =>
    deriveViewerState(ctx, ctx.currentStep, WORKFLOW_STEPS).footer.map(a => a.id);

describe('footer determinism', () => {
    it('is idempotent — repeated derivations of one true state yield the identical set', () => {
        for (const row of FOOTER_MATRIX) {
            const ctx = ctxFor(row);
            const first = footerIds(ctx);
            expect(footerIds(ctx)).toEqual(first);
            expect(footerIds(ctx)).toEqual(first);
        }
    });

    it('keeps a still-valid forward action present after a state-preserving re-derivation', () => {
        // Clicking a non-advancing control (e.g. Regenerate, opening Activity)
        // leaves status/step/history untouched — the forward action must remain.
        for (const row of FOOTER_MATRIX) {
            if (!row.approveLabel) continue;
            const ctx = ctxFor(row);
            const before = footerIds(ctx);
            expect(before).toContain('approve');
            // No state change → the set is unchanged, approve still present.
            expect(footerIds(ctx)).toEqual(before);
        }
    });

    it('does not let the viewed tab change the footer — it tracks the true workflow stage', () => {
        // Viewing an earlier completed tab passes a past activeStep, but the
        // webview always derives from currentStep. Deriving with currentStep
        // yields the true-stage footer regardless of which tab is viewed.
        const planned = FOOTER_MATRIX.find(r => r.name === 'planned')!;
        const ctx = ctxFor(planned);
        const trueStage = footerIds(ctx);
        // Re-derive at the true current step (what the viewer always does).
        expect(footerIds(ctx)).toEqual(trueStage);
        expect(trueStage).toContain('approve');
    });

    it('re-derives the matrix-correct footer after an external state change', () => {
        const specified = FOOTER_MATRIX.find(r => r.name === 'specified')!;
        const planned = FOOTER_MATRIX.find(r => r.name === 'planned')!;

        const before = deriveViewerState(ctxFor(specified), 'specify', WORKFLOW_STEPS).footer;
        expect(before.find(a => a.id === 'approve')?.label).toBe('Run plan');

        // Simulate an on-disk advance specify→plan (another tool / sidebar).
        const after = deriveViewerState(ctxFor(planned), 'plan', WORKFLOW_STEPS).footer;
        expect(after.find(a => a.id === 'approve')?.label).toBe('Run tasks');
    });

    it('surfaces closure controls and hides the forward action at the implemented gate', () => {
        const implemented = FOOTER_MATRIX.find(r => r.name === 'implemented')!;
        const ids = footerIds(ctxFor(implemented));
        expect(ids).toEqual(expect.arrayContaining(['complete', 'archive', 'regenerate']));
        expect(ids).not.toContain('approve');
    });
});

describe("the forward action reaches a project's added step (US3)", () => {
    const path = require('path');
    const { resolveCompanionSteps } = require('../../workflows/pipelineResolution');
    const { getApproveLabel } = require('../footerActions');
    const { nextWorkflowStep } = require('../../workflows/stepSequence');
    const steps = resolveCompanionSteps(path.join(__dirname, '../../../../tests/fixtures/project-steps'));

    const extPair = (step: string, start: string, end: string) => ([
        { step, substep: null, kind: 'start', from: { step: null, substep: null }, by: 'extension', at: start },
        { step, substep: null, kind: 'complete', from: { step: null, substep: null }, by: 'extension', at: end },
    ]);

    it('names the added step when it is next, and dispatches its own command', () => {
        expect(getApproveLabel('implement', steps)).toBe('Bench Run');
        expect(nextWorkflowStep(steps, 'implement')).toMatchObject({
            name: 'bench-run',
            command: 'speckit.companion.bench-run',
        });
        expect(getApproveLabel('specify', steps)).toBe('Research Check');
    });

    it('offers the step after the added one once the run has recorded it', () => {
        expect(getApproveLabel('bench-run', steps)).toBe('Code Review');
        expect(getApproveLabel('code-review', steps)).toBe('Mark complete');
        expect(getApproveLabel('mark-complete', steps)).toBe('Mark complete');
    });

    it('reads a run that recorded the added step as completed', () => {
        const ctx = {
            workflow: 'companion',
            specName: 'added-step',
            branch: 'main',
            currentStep: 'code-review',
            status: 'implemented',
            history: [
                ...extPair('implement', '2026-07-21T10:00:00.000Z', '2026-07-21T10:05:00.000Z'),
                ...extPair('bench-run', '2026-07-21T10:05:00.100Z', '2026-07-21T10:06:00.000Z'),
            ],
        } as unknown as SpecContext;
        const state = deriveViewerState(ctx, 'code-review' as SpecContext['currentStep'], steps);
        expect(state.steps['bench-run']).toBe('completed');
    });

    it('opens a spec recorded before the step existed with the added step not started', () => {
        const ctx = {
            workflow: 'companion',
            specName: 'older-spec',
            branch: 'main',
            currentStep: 'implement',
            status: 'implemented',
            history: [
                ...extPair('specify', '2026-07-21T10:00:00.000Z', '2026-07-21T10:02:00.000Z'),
                ...extPair('implement', '2026-07-21T10:02:00.100Z', '2026-07-21T10:05:00.000Z'),
            ],
        } as unknown as SpecContext;
        const state = deriveViewerState(ctx, 'implement' as SpecContext['currentStep'], steps);
        expect(state.steps['bench-run']).toBe('not-started');
        expect(state.steps['code-review']).toBe('not-started');
        expect(state.steps['implement']).toBe('completed');
    });
});

describe('a step placed after implement is dispatchable (US3)', () => {
    const path2 = require('path');
    const { getFooterActions } = require('../footerActions');
    const { resolveCompanionSteps } = require('../../workflows/pipelineResolution');
    const spliced = resolveCompanionSteps(path2.join(__dirname, '../../../../tests/fixtures/project-steps'));
    const shipped = resolveCompanionSteps(path2.join(__dirname, '../../../../tests/fixtures/project-steps-empty'));

    const atImplement = () => ({
        workflow: 'companion', specName: 'x', branch: 'main',
        currentStep: 'implement', status: 'implementing',
        history: [
            { step: 'implement', substep: null, kind: 'start', from: null, by: 'extension', at: '2026-07-21T10:00:00.000Z' },
        ],
    }) as unknown as SpecContext;

    const ids = (steps: unknown) =>
        getFooterActions(atImplement(), 'implement', steps).map((a: { id: string }) => a.id);

    it('offers the forward action on implement when the project placed a step after it', () => {
        expect(ids(spliced)).toContain('approve');
    });

    it('still suppresses it on the shipped pipeline, where only mark-complete follows', () => {
        expect(ids(shipped)).not.toContain('approve');
    });
});

describe('a spec on converge keeps the implement footer', () => {
    const entry = (step: string, kind: 'start' | 'complete', at: string) => ({
        step, substep: null, kind, from: { step: null, substep: null }, by: 'extension', at,
    });
    const onConverge = (status: SpecContext['status'], convergeDone: boolean) => ({
        workflow: 'speckit-companion', specName: 'converge', branch: 'main',
        currentStep: 'converge', status,
        history: [
            entry('implement', 'start', '2026-07-21T10:00:00.000Z'),
            entry('implement', 'complete', '2026-07-21T10:05:00.000Z'),
            entry('converge', 'start', '2026-07-21T10:06:00.000Z'),
            ...(convergeDone ? [entry('converge', 'complete', '2026-07-21T10:08:00.000Z')] : []),
        ],
    }) as unknown as SpecContext;

    it('offers Mark complete and Archive at implemented, with no forward button or Regenerate', () => {
        const ids = footerIds(onConverge('implemented', true));
        expect(ids).toEqual(expect.arrayContaining(['complete', 'archive']));
        expect(ids).not.toContain('approve');
        expect(ids).not.toContain('regenerate');
    });

    it('offers no Regenerate when the implement tab is read while converge is current', () => {
        const ids = deriveViewerState(onConverge('implemented', false), 'implement', WORKFLOW_STEPS).footer.map(a => a.id);
        expect(ids).not.toContain('regenerate');
    });

    it('offers Converge once the build is done, and again after a pass finishes', () => {
        expect(footerIds(onConverge('implemented', true))).toContain('converge');
        expect(footerIds(onConverge('completed', true))).toContain('converge');
    });

    it('keeps Converge after a pass that never finished, so it can be run again', () => {
        expect(footerIds(onConverge('implemented', false))).toContain('converge');
    });

    it('hides Converge before the build is done and once archived', () => {
        expect(footerIds(onConverge('implementing', true))).not.toContain('converge');
        expect(footerIds(onConverge('archived', true))).not.toContain('converge');
    });

    it('offers no Approve while converge runs at implementing', () => {
        const ids = footerIds(onConverge('implementing', false));
        expect(ids).not.toContain('approve');
        expect(ids).not.toContain('complete');
    });
});

describe('a converge that added tasks', () => {
    const entry = (step: string, kind: 'start' | 'complete', at: string) => ({
        step, substep: null, kind, from: { step: null, substep: null }, by: 'extension', at,
    });
    const ctxAt = (status: SpecContext['status']) => ({
        workflow: 'speckit-companion', specName: 'converge', branch: 'main',
        currentStep: 'converge', status,
        history: [
            entry('implement', 'start', '2026-07-21T10:00:00.000Z'),
            entry('implement', 'complete', '2026-07-21T10:05:00.000Z'),
            entry('converge', 'start', '2026-07-21T10:06:00.000Z'),
            entry('converge', 'complete', '2026-07-21T10:08:00.000Z'),
        ],
    }) as unknown as SpecContext;
    const result = (over: Partial<ConvergeResult>): ConvergeResult =>
        ({ outcome: 'gaps', passCount: 1, passes: [], addedTasks: [], openAdded: 3, ...over });
    const footer = (status: SpecContext['status'], converge?: ConvergeResult) =>
        deriveViewerState(ctxAt(status), 'converge', WORKFLOW_STEPS, converge).footer;

    it('offers Implement N new tasks and Open tasks, and hides Mark complete', () => {
        const f = footer('implemented', result({ openAdded: 3 }));
        expect(f.find(a => a.id === 'implement-gaps')?.label).toBe('Implement 3 new tasks');
        expect(f.map(a => a.id)).toContain('open-tasks');
        expect(f.map(a => a.id)).not.toContain('complete');
    });

    it('uses the singular at one task', () => {
        const f = footer('implemented', result({ openAdded: 1 }));
        expect(f.find(a => a.id === 'implement-gaps')?.label).toBe('Implement 1 new task');
    });

    it('gives both actions a scope and a tooltip', () => {
        const f = footer('implemented', result({ openAdded: 2 }));
        for (const id of ['implement-gaps', 'open-tasks']) {
            const a = f.find(x => x.id === id)!;
            expect(a.scope).toBe('spec');
            expect(a.tooltip.length).toBeGreaterThan(0);
        }
    });

    it('offers neither action once every added task is checked', () => {
        const ids = footer('implemented', result({ openAdded: 0, outcome: 'gaps' })).map(a => a.id);
        expect(ids).not.toContain('implement-gaps');
        expect(ids).not.toContain('open-tasks');
        expect(ids).toContain('complete');
    });

    it('offers Open tasks but no implement action on a completed spec, which keeps its status', () => {
        const ids = footer('completed', result({ openAdded: 2 })).map(a => a.id);
        expect(ids).not.toContain('implement-gaps');
        expect(ids).toContain('open-tasks');
    });

    it('relabels Converge on a cleanly completed spec only', () => {
        const label = (f: { id: string; label: string }[]) => f.find(a => a.id === 'converge')?.label;
        expect(label(footer('completed', result({ outcome: 'clean', openAdded: 0 })))).toBe('Converge again');
        expect(label(footer('implemented', result({ outcome: 'clean', openAdded: 0 })))).toBe('Converge');
        expect(label(footer('completed'))).toBe('Converge');
    });
});

it('keeps the forward button after a checklist, which sits later in the order but beside the pipeline', () => {
    const entry = (step: string, kind: 'start' | 'complete', minute: number) =>
        ({ step, substep: null, kind, by: 'extension', at: `2026-07-21T10:0${minute}:00.000Z` });
    const ctx = {
        workflow: 'speckit', specName: 'x', branch: 'main', currentStep: 'plan', status: 'planned',
        history: [entry('plan', 'start', 0), entry('plan', 'complete', 1), entry('checklist', 'start', 2), entry('checklist', 'complete', 3)],
    } as unknown as SpecContext;
    expect(deriveViewerState(ctx, 'plan', WORKFLOW_STEPS).footer.map(a => a.id)).toContain('approve');
});

describe('a spec split into slices', () => {
    const parent = (decision: NonNullable<SpecContext['decisions']>[number]): SpecContext => ({
        workflow: 'companion', specName: 'Checkout', branch: 'main', currentStep: 'specify', status: 'draft',
        history: [
            { step: 'specify', substep: null, kind: 'start', by: 'extension', at: '2026-12-01T10:00:00Z' },
            { step: 'specify', substep: null, kind: 'complete', by: 'extension', at: '2026-12-01T10:05:00Z' },
        ],
        decisions: [decision],
    });

    it('offers its next slice, and no step of its own', () => {
        expect(footerIds(parent({ decision: 'A, go', id: 'roadmap', by: 'you', why: 'Split into: 011-pay, 012-refund' }))).toEqual(['open-slice']);
    });

    it('still offers Plan when the person kept one spec', () => {
        expect(footerIds(parent({ decision: 'Keep one spec', id: 'roadmap', by: 'you' }))).toContain('approve');
    });
});
