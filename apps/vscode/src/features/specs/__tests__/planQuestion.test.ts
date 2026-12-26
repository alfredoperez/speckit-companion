import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { openPlanQuestion } from '../planQuestion';

describe('whether a spec waits for an answer', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-waits-'));
    fs.writeFileSync(path.join(dir, 'plan.md'), '- **Decide:** [NEEDS CLARIFICATION: Follow the rule or make an exception?]');
    afterAll(() => fs.rmSync(dir, { recursive: true }));

    it.each([
        ['plan', 'planning', true],
        ['plan', 'archived', false],
        ['plan', 'completed', false],
        ['implement', 'implementing', false],
    ] as const)('at step %s with status %s: %s', (currentStep, status, waits) => {
        expect(openPlanQuestion(dir, { currentStep, status }) !== undefined).toBe(waits);
    });
});
