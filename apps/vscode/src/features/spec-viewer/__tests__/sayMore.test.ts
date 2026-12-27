import { openParts, wordsFor } from 'speckit-viewer/core/sayMore';
import { sayMoreActions } from '../sayMore';
import type { SpecContext } from '../../../core/types/specContext';
import type { WorkflowStepConfig } from '../../workflows/types';

const TASKS = `# Tasks

## Phase 1: Setup
- [x] T001 Create the folder

## Phase 2: Foundational (Blocking Prerequisites)
- [ ] T002 Add the store

## Phase 3: User Story 1 - Pay by card (Priority: P1) 🎯 MVP
### Tests
- [ ] T003 [US1] Write the test
### Code
- [ ] T004 [US1] Build it
- [x] T005 [US1] Wire it
`;

const stepsOf = (family: string) =>
    ['specify', 'plan', 'tasks', 'implement'].map(name => ({ name, label: name, command: `${family}.${name}` })) as WorkflowStepConfig[];
const steps = stepsOf('speckit.companion');
const action = (id: string) => ({ id, label: id, scope: 'step' as const, tooltip: '' });
const spec = (currentStep: string, status: string, history: unknown[] = []) =>
    ({ currentStep, status, history }) as unknown as SpecContext;
const at = (kind: string, minute: number) =>
    ({ step: 'implement', substep: null, kind, by: 'ai', at: `2026-01-01T00:0${minute}:00Z` });

describe('what a step button can carry', () => {
    it('lists the parts of tasks.md that still have open tasks', () => {
        expect(openParts(TASKS)).toEqual([
            { heading: 'Phase 2: Foundational (Blocking Prerequisites)', open: 1 },
            { heading: 'Phase 3: User Story 1 - Pay by card (Priority: P1) 🎯 MVP', open: 2 },
        ]);
    });

    it('offers the parts on the button that runs Implement, and on no other', () => {
        const [implement] = sayMoreActions([action('approve')], spec('tasks', 'ready-to-implement'), steps, TASKS, true);
        expect(implement!.parts!.map(p => p.label)).toEqual([
            'Phase 2: Foundational (Blocking Prerequisites), 1 open', 'User Story 1 - Pay by card, 2 open']);
        const [tasks] = sayMoreActions([action('approve')], spec('plan', 'planned'), steps, TASKS, false);
        expect(tasks).toMatchObject({ words: 'optional' });
        expect(tasks!.parts).toBeUndefined();
        const [stock] = sayMoreActions([action('approve')], spec('tasks', 'ready-to-implement'), stepsOf('speckit'), TASKS, true);
        expect(stock!.parts).toBeUndefined();
    });

    it('offers the rest once a build of one part has ended, and not while it runs', () => {
        const ids = (history: unknown[]) =>
            sayMoreActions([], spec('implement', 'implementing', history), steps, TASKS, false).map(a => a.label);
        expect(ids([at('start', 1), at('complete', 2)])).toEqual(['Implement 3 open tasks']);
        expect(ids([at('start', 1), at('complete', 2), at('start', 3)])).toEqual([]);
    });

    it('offers Change this spec after the plan starts, only where the command is installed', () => {
        const has = (step: string, status: string, installed: boolean) =>
            sayMoreActions([], spec(step, status), steps, '', installed).some(a => a.id === 'amend');
        expect(has('plan', 'planned', true)).toBe(true);
        expect(has('plan', 'planned', false)).toBe(false);
        expect(has('specify', 'specified', true)).toBe(false);
        expect(has('implement', 'archived', true)).toBe(false);
    });

    it('adds nothing to the command when the button was only pressed', () => {
        expect(wordsFor()).toBeUndefined();
        expect(wordsFor('  ')).toBeUndefined();
        expect(wordsFor('use\nPostgres')).toBe(' use Postgres');
        expect(wordsFor('go slow', 'Phase 2: Foundational')).toBe(
            ' Build only this part of tasks.md, and leave the other tasks open: "Phase 2: Foundational". go slow');
    });
});
