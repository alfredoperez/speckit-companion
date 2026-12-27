import type { HistoryEntry } from '../../contract/specContext';
import { checksStillRunning, deriveStepHistory } from '../stepHistoryDerivation';
import { inFlightStepFor, isConvergeInFlight, isSettledStatus, isStepInFlight } from '../stepInFlight';

describe('checksStillRunning', () => {
    const START: HistoryEntry = { step: 'implement', substep: null, kind: 'start', by: 'extension', at: '2026-12-26T02:40:00Z' };
    const LAST_TASK: HistoryEntry = { step: 'implement', substep: null, task: 'T001', kind: 'complete', by: 'ai', at: '2026-12-26T02:48:57Z' };
    const END: HistoryEntry = { step: 'implement', substep: null, kind: 'complete', by: 'ai', at: '2026-12-26T03:00:00Z' };
    const SOON = Date.parse('2026-12-26T02:49:04Z');
    const reads = (history: HistoryEntry[], now = SOON, status = 'implemented') => checksStillRunning({ status, history }, now);

    it('holds from the last task until the step closes', () => {
        expect(reads([START, LAST_TASK])).toBe(true);
        expect(reads([START, LAST_TASK, END])).toBe(false);
        expect(reads([START, LAST_TASK], SOON, 'implementing')).toBe(false);
        expect(reads([START, LAST_TASK], SOON, 'completed')).toBe(false);
    });

    it('ends when converge starts, or after an hour without a close', () => {
        expect(reads([START, LAST_TASK, { ...START, step: 'converge', at: '2026-12-26T02:49:00Z' }])).toBe(false);
        expect(reads([START, LAST_TASK], Date.parse('2026-12-26T03:49:00Z'))).toBe(false);
    });

    it('times a run nobody closed up to its last task', () => {
        expect(deriveStepHistory([START, LAST_TASK], 'implement', 'implemented').implement!.completedAt).toBe(LAST_TASK.at);
    });
});

describe('isConvergeInFlight', () => {
    const started = { startedAt: '2026-10-01T10:00:00Z', completedAt: null };
    const finished = { startedAt: '2026-10-01T10:00:00Z', completedAt: '2026-10-01T10:02:00Z' };

    it('reads a converge start with no finish as running while the spec sits at implemented', () => {
        expect(isConvergeInFlight({ status: 'implemented', currentStep: 'converge', stepHistory: { converge: started } })).toBe(true);
    });

    it('reads a finished converge as not running', () => {
        expect(isConvergeInFlight({ status: 'implemented', currentStep: 'converge', stepHistory: { converge: finished } })).toBe(false);
    });

    it('reads converge as not running once the spec is completed or archived', () => {
        for (const status of ['completed', 'archived']) {
            expect(isConvergeInFlight({ status, currentStep: 'converge', stepHistory: { converge: started } })).toBe(false);
        }
    });

    it('reads converge as not running once its badge says completed', () => {
        expect(isConvergeInFlight({
            status: 'implemented',
            stepBadges: { converge: 'completed' },
            stepHistory: { converge: started },
        })).toBe(false);
    });

    it('reads a run that never started converge as not running', () => {
        expect(isConvergeInFlight({ status: 'implemented', currentStep: 'implement', stepHistory: { implement: finished } })).toBe(false);
    });
});

describe('inFlightStepFor', () => {
    it('names the running step for each in-flight status', () => {
        expect(inFlightStepFor('specifying')).toBe('specify');
        expect(inFlightStepFor('planning')).toBe('plan');
        expect(inFlightStepFor('tasking')).toBe('tasks');
        expect(inFlightStepFor('implementing')).toBe('implement');
    });

    it('names no step for a settled, unknown, or missing status', () => {
        expect(inFlightStepFor('completed')).toBeUndefined();
        expect(inFlightStepFor('draft')).toBeUndefined();
        expect(inFlightStepFor(undefined)).toBeUndefined();
    });

    it('names no step for a status that collides with an Object prototype key', () => {
        expect(inFlightStepFor('constructor')).toBeUndefined();
        expect(inFlightStepFor('toString')).toBeUndefined();
    });
});

describe('isSettledStatus', () => {
    it('settles every terminal and step-complete status', () => {
        for (const status of ['specified', 'planned', 'ready-to-implement', 'implemented', 'completed', 'archived']) {
            expect(isSettledStatus(status)).toBe(true);
        }
        expect(isSettledStatus('implementing')).toBe(false);
        expect(isSettledStatus('draft')).toBe(false);
    });
});

describe('isStepInFlight', () => {
    it('runs only the step the in-flight status names', () => {
        const run = { status: 'implementing', currentStep: 'implement', taskCompletionPercent: 40 };
        expect(isStepInFlight('implement', run)).toBe(true);
        expect(isStepInFlight('tasks', run)).toBe(false);
        expect(isStepInFlight('plan', run)).toBe(false);
    });

    it('ignores a stale activeStep while the status names a different step', () => {
        expect(isStepInFlight('plan', { status: 'implementing', activeStep: 'plan' })).toBe(false);
    });

    it('runs no step on a settled status, whatever the percent says', () => {
        const run = { status: 'completed', currentStep: 'implement', taskCompletionPercent: 95 };
        expect(isStepInFlight('implement', run)).toBe(false);
        expect(isStepInFlight('tasks', run)).toBe(false);
    });

    it('falls back to local signals when the status gives no guidance', () => {
        expect(isStepInFlight('plan', { status: 'draft', activeStep: 'plan' })).toBe(true);
        expect(isStepInFlight('implement', { currentStep: 'implement', taskCompletionPercent: 60 })).toBe(true);
        expect(isStepInFlight('implement', { currentStep: 'implement', taskCompletionPercent: 100 })).toBe(false);
    });

    it('settles a step whose completion is recorded, even without status guidance', () => {
        expect(isStepInFlight('plan', {
            activeStep: 'plan',
            stepHistory: { plan: { startedAt: '2026-07-10T10:00:00Z', completedAt: '2026-07-10T10:05:00Z' } },
        })).toBe(false);
        expect(isStepInFlight('implement', {
            currentStep: 'implement',
            taskCompletionPercent: 60,
            stepBadges: { implement: 'completed' },
        })).toBe(false);
    });

    // #491: the tasks step finished (its completion is in history / its badge is
    // `completed`) but the top-level status still lags at `tasking`. A recorded
    // completion must win, so the panel settles instead of staying locked.
    it('settles the current step from history even when the status still names it running', () => {
        const fromBadge = {
            status: 'tasking',
            currentStep: 'tasks',
            activeStep: 'tasks',
            stepBadges: { tasks: 'completed' as const },
        };
        expect(isStepInFlight('tasks', fromBadge)).toBe(false);

        const fromHistory = {
            status: 'tasking',
            currentStep: 'tasks',
            activeStep: 'tasks',
            stepHistory: { tasks: { startedAt: '2026-07-10T10:00:00Z', completedAt: '2026-07-10T10:05:00Z' } },
        };
        expect(isStepInFlight('tasks', fromHistory)).toBe(false);
    });

    it('keeps a genuinely-running tasks step in flight when no completion is recorded', () => {
        const run = {
            status: 'tasking',
            currentStep: 'tasks',
            activeStep: 'tasks',
            stepHistory: { tasks: { startedAt: '2026-07-10T10:00:00Z', completedAt: null } },
        };
        expect(isStepInFlight('tasks', run)).toBe(true);
    });
});
