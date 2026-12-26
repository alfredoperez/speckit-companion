import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { SpecContext } from '../../contract/specContext';
import { deriveViewerState } from '../../core/stateDerivation';
import { withFacts } from '../../core/specFacts';
import { recordReview } from '../documentReviews';
import { factsOf } from '../specFacts';

const TREE = 'a1b2c3d4e5f6a1b2c3d4';
const git = async (args: string[]) => ({ 'write-tree': 'ffffeeee0000\n', 'diff-tree': 'src/a.ts\0src/b.ts\0' })[args[0]!] ?? '\n';
const base = { workflow: 'companion', specName: 'x', branch: 'main', history: [] };

describe('what a host reads for the viewer', () => {
    let dir: string;
    beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'spec-facts-')); });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it('gives the converge result, the checks out of date and the document changed since its review', async () => {
        writeFileSync(join(dir, 'plan.md'), '# Plan, edited\n');
        writeFileSync(join(dir, 'spec.md'), '# Spec\n');
        writeFileSync(join(dir, 'tasks.md'), '- [x] **T001** One\n- [ ] **T002** Added\n');
        let record = {
            ...base, currentStep: 'implement', status: 'implemented',
            convergePasses: [{ startedAt: '2026-12-20T10:00:00Z', finishedAt: '2026-12-20T10:01:00Z', added: ['T002'] }],
            verified: [{ what: 'Tests', command: 'npm test', exitCode: 0, tree: TREE, at: '2026-12-20T09:00:00Z', source: 'derived' }],
        } as unknown as SpecContext;
        record = recordReview(record, 'plan', '# Plan\n', 'whole', new Date('2026-12-19T10:00:00Z'));
        record = recordReview(record, 'spec', '# Spec\n', 'whole');

        const facts = await factsOf(dir, dir, record, { git });

        expect(facts).toMatchObject({ converge: { outcome: 'gaps', openAdded: 1 }, changedSinceCheck: { [TREE]: 2 }, reviewChanges: { plan: { reviewedAt: '2026-12-19T10:00:00.000Z' } } });
        expect(facts.reviewChanges).not.toHaveProperty('spec');
        const state = withFacts(deriveViewerState(record), JSON.parse(JSON.stringify(facts)));
        expect(state.verified?.[0]).toMatchObject({ changedSince: 2 });
        expect(state.converge?.addedTasks).toEqual([{ id: 'T002', title: 'Added', checked: false }]);
    });

    it('gives the question only while the spec stands at its plan, and survives missing files', async () => {
        const waiting = { ...base, currentStep: 'plan', status: 'planning' } as unknown as SpecContext;
        expect(await factsOf(dir, dir, waiting, { git })).toEqual({ converge: undefined, changedSinceCheck: {}, reviewChanges: {}, planQuestion: undefined });
        writeFileSync(join(dir, 'plan.md'), '- **Decide:** [NEEDS CLARIFICATION: Which store?]\n');
        expect((await factsOf(dir, dir, waiting, { git })).planQuestion?.question).toBe('Which store?');
        expect((await factsOf(dir, dir, { ...waiting, currentStep: 'tasks' } as SpecContext, { git })).planQuestion).toBeUndefined();
    });
});
