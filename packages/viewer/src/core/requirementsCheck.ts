import type { RequirementsCheckEntry } from '../contract/specContext';

const CHECK_RAN = {
    worker: 'Reported as done by a second assistant that did not write the code.',
    session: 'Reported as done by the assistant that wrote the code.',
    skipped: 'Reported as skipped.',
};

/** Who checked the requirements, in the words every viewer uses. */
export function requirementsCheckLine(check: RequirementsCheckEntry): string {
    return CHECK_RAN[check.ran] + (check.worker_left ? ` A second assistant tried first, failed and left: ${check.worker_left}` : '');
}
