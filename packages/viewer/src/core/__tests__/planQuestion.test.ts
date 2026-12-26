import { isStepInFlight } from '../stepInFlight';
import { planQuestionOf } from '../planQuestion';

const decide = (text: string) => `# Plan\n\n- **Decide:** ${text}\n`;

describe('the question a plan stopped at', () => {
    it('offers both answers to a question about a project rule', () => {
        expect(planQuestionOf(decide('[NEEDS CLARIFICATION: "No new dependency." Follow the rule or make an exception?] No code before the answer.'))).toEqual({
            question: '"No new dependency." Follow the rule or make an exception?',
            answers: ['Follow the rule', 'Make an exception'],
        });
    });

    it('offers the lettered answers in order', () => {
        expect(planQuestionOf(decide('[NEEDS CLARIFICATION: Where does it live? A. In the URL (recommended) · B. In local storage]'))).toEqual({
            question: 'Where does it live?',
            answers: ['In the URL (recommended)', 'In local storage'],
        });
    });

    it('keeps brackets inside the question', () => {
        expect(planQuestionOf(decide('[NEEDS CLARIFICATION: Which type? A. string[] · B. Set] No code yet.'))?.answers).toEqual(['string[]', 'Set']);
    });

    it('keeps a question whose letters are not a list whole', () => {
        const asked = planQuestionOf(decide('[NEEDS CLARIFICATION: Is vitamin C. enough?]'));
        expect(asked).toEqual({ question: 'Is vitamin C. enough?', answers: [] });
    });

    it('is absent once the line holds an answer, or when another line asks', () => {
        expect(planQuestionOf(decide('Follow the rule.') + 'Size: [NEEDS CLARIFICATION: how many?]')).toBeUndefined();
    });

    it('leaves the plan step open but not running', () => {
        const run = { status: 'planning', stepHistory: { plan: { startedAt: 't', completedAt: null } } };
        expect(isStepInFlight('plan', run)).toBe(true);
        expect(isStepInFlight('plan', { ...run, planWaits: true })).toBe(false);
    });
});
