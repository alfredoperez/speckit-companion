import type { RequirementsCheckEntry } from '../contract/specContext';

const CHECK_RAN = {
    worker: 'The run says a fresh worker did it.',
    session: 'The run says the session that wrote the code did it.',
    skipped: 'The run says it was skipped.',
};

/** Who checked the requirements, in the words every viewer uses. */
export function requirementsCheckLine(check: RequirementsCheckEntry): string {
    return CHECK_RAN[check.ran] + (check.worker_left ? ` A worker failed first and left: ${check.worker_left}` : '');
}
