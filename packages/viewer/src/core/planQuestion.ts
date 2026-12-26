/** A question the plan stopped at, and the answers it offers. */
export interface PlanQuestion {
    question: string;
    /** Empty when the plan names no answers, so only the person's own words can settle it. */
    answers: string[];
}

/** The `Decide:` line while it still asks: the same rule as `open_plan_question` in the spec-kit extension's write-context.py. */
// The question may hold brackets of its own, such as `string[]`.
const OPEN_DECIDE = /\bDecide\W.*?\[NEEDS CLARIFICATION:?\s*((?:[^[\]]|\[[^[\]]*\])*)/i;
const RULE = /follow the rule or make an exception/i;
const LETTER = /(?:^|\s)([A-F])[.)]\s+/;

function parseQuestion(raw: string): PlanQuestion {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (RULE.test(text)) return { question: text, answers: ['Follow the rule', 'Make an exception'] };
    // Splitting on a captured letter gives [question, 'A', answer, 'B', answer, …].
    const parts = text.split(LETTER);
    const inOrder = parts.length >= 5 && parts.every((part, i) => i % 2 === 0 || part === String.fromCharCode(65 + (i - 1) / 2));
    if (!inOrder) return { question: text, answers: [] };
    return { question: parts[0]!.trim(), answers: parts.filter((_, i) => i > 0 && i % 2 === 0).map(a => a.replace(/[\s·;,.]+$/, '')) };
}

/** What a plan still waits for a person to answer, or undefined. */
export function planQuestionOf(plan: string): PlanQuestion | undefined {
    const open = OPEN_DECIDE.exec(plan);
    return open ? parseQuestion(open[1]!) : undefined;
}

/** Whether a spec stands at its plan, so an open question there holds it up; one past it, completed or archived waits for nobody. */
export function waitsAtPlan(ctx: { currentStep?: string; status?: string } | undefined): boolean {
    return ctx?.currentStep === 'plan' && ctx.status !== 'completed' && ctx.status !== 'archived';
}

/** The sentence that carries an answer to the plan command. */
export function planAnswerText(answer: string): string {
    return ` My answer to the question on the Decide: line of plan.md: ${JSON.stringify(answer.replace(/\s+/g, ' ').trim())}`;
}
