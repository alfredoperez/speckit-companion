/** What a step's button can carry besides the step itself: a line of guidance, and for Implement one part of tasks.md. */
import { FooterActionIds, SpecStatuses } from '../../core/constants';
import { lifecycleStepFor, type SpecContext, type StepName } from '../../core/types/specContext';
import { proseLines, taskCheckboxMarker } from 'speckit-viewer/core/taskCheckboxes';
import type { SerializedFooterAction } from 'speckit-viewer/contract/viewerState';
import { deriveStepHistory } from '../specs/stepHistoryDerivation';
import type { WorkflowStepConfig } from '../workflows/types';
import { nextWorkflowStep } from '../workflows/stepSequence';

export interface TaskPart {
    /** The heading as tasks.md has it, which is how the assistant finds it. */
    heading: string;
    open: number;
}

/** The `##` sections of tasks.md that still have open tasks, in order. */
export function openParts(tasksMd: string): TaskPart[] {
    const parts: TaskPart[] = [];
    let heading = '';
    for (const line of proseLines(tasksMd)) {
        const title = line.match(/^##\s+(.+?)\s*$/)?.[1];
        if (title) heading = title;
        if (taskCheckboxMarker(line) !== ' ') continue;
        const last = parts[parts.length - 1];
        if (last?.heading === heading) last.open++;
        else parts.push({ heading, open: 1 });
    }
    return parts;
}

/** "Phase 3: User Story 1 - Pay by card (Priority: P1) 🎯 MVP" reads as "User Story 1 - Pay by card". */
function partLabel({ heading, open }: TaskPart): string {
    const name = heading.replace(/\s*\(Priority:.*$/i, '').replace(/^Phase \d+:\s*(?=User Story)/i, '');
    return `${name}, ${open} open`;
}

type Action = Pick<SerializedFooterAction, 'id' | 'label' | 'scope' | 'tooltip'>;

const TAKES_WORDS = new Set<string>([
    FooterActionIds.APPROVE, FooterActionIds.START, FooterActionIds.REGENERATE, FooterActionIds.IMPLEMENT_GAPS]);

/** The footer as it crosses to the viewer, with what each button can carry. */
export function sayMoreActions(
    actions: Action[],
    ctx: SpecContext,
    steps: WorkflowStepConfig[] | undefined,
    tasksMd: string,
    companion: boolean,
): SerializedFooterAction[] {
    const next = nextWorkflowStep(steps, ctx.currentStep);
    const all = openParts(tasksMd);
    // Only Companion's implement command knows how to end a build of one part.
    const inParts = companion && steps?.find(s => s.name === 'implement')?.command === 'speckit.companion.implement';
    const parts = inParts ? all : [];
    const open = all.reduce((sum, part) => sum + part.open, 0);
    const out = [...actions];

    // A build of one part ended, so the rest needs a button of its own.
    const paused = ctx.status === 'implementing'
        && Boolean(deriveStepHistory(ctx.history ?? [], ctx.currentStep, ctx.status).implement?.completedAt);
    if (paused && open > 0 && !out.some(a => a.id === FooterActionIds.IMPLEMENT_GAPS)) {
        out.push({
            id: FooterActionIds.IMPLEMENT_GAPS,
            label: `Implement ${open} open task${open === 1 ? '' : 's'}`,
            scope: 'spec',
            tooltip: 'Build the tasks that are still open in tasks.md',
        });
    }

    const said = out.map((action): SerializedFooterAction => {
        const forward = action.id === FooterActionIds.APPROVE || action.id === FooterActionIds.START;
        if (!TAKES_WORDS.has(action.id) || (forward && (!next || next.untimed))) return action;
        const runs = action.id === FooterActionIds.IMPLEMENT_GAPS ? 'implement' : forward ? next!.name : ctx.currentStep;
        return {
            ...action,
            words: 'optional',
            ...(lifecycleStepFor(runs as StepName) === 'implement' && parts.length > 1
                ? { parts: parts.map(part => ({ id: part.heading, label: partLabel(part) })) } : {}),
        };
    });

    if (companion && ctx.currentStep !== 'specify' && ctx.status !== SpecStatuses.ARCHIVED) {
        said.push({
            id: FooterActionIds.AMEND,
            label: 'Change this spec',
            scope: 'spec',
            tooltip: 'Edit the spec in place, and plan again only when a requirement changed',
            words: 'required',
        });
    }
    return said;
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The words that follow the spec folder on the command line, or undefined when the button was only pressed. */
export function wordsFor(guidance?: string, part?: string): string | undefined {
    const said = [
        part && `Build only this part of tasks.md, and leave the other tasks open: ${JSON.stringify(oneLine(part))}.`,
        guidance && oneLine(guidance),
    ].filter(Boolean).join(' ');
    return said ? ` ${said}` : undefined;
}
