/** Workflow step identifiers. */
export const WorkflowSteps = {
    SPECIFY: 'specify',
    PLAN: 'plan',
    TASKS: 'tasks',
    IMPLEMENT: 'implement',
    CONFIG_SPECIFY: 'step-specify',
    CONFIG_PLAN: 'step-plan',
    CONFIG_TASKS: 'step-tasks',
    CONFIG_IMPLEMENT: 'step-implement',
} as const;

/**
 * Spec lifecycle status values. `implemented` is the terminal status written when the pipeline
 * finishes implement autonomously; `completed` is reserved for the explicit Mark Completed action.
 */
export const SpecStatuses = {
    ACTIVE: 'active',
    TASKS_DONE: 'tasks-done',
    IMPLEMENTED: 'implemented',
    COMPLETED: 'completed',
    ARCHIVED: 'archived',
} as const;

/** What a document's file holds on disk. */
export type DocumentStatus = 'empty' | 'partial' | 'complete';

/** What a document row renders — one value drives both its icon and its tooltip. */
export type DocumentState = 'missing' | 'pending' | 'in-progress' | 'complete';

/** Statuses whose hyphen-split words are not the friendliest reading. */
const STATUS_LABEL_OVERRIDES = new Map([
    ['tasking', 'Creating Tasks'],
    ['ready-to-implement', 'Tasks Created'],
]);

/** What a spec says between its last task and the end of its build, on every surface. */
export const CHECKS_RUNNING = {
    label: 'Checks running',
    line: 'All tasks done. Checks and review still running',
} as const;

/** A recorded status as the viewer words it. */
export function formatStatusLabel(status: string): string {
    return STATUS_LABEL_OVERRIDES.get(status) ?? status
        .split('-')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
}
