import type { DocumentState } from 'speckit-viewer/core/statuses';

export type { DocumentState, DocumentStatus } from 'speckit-viewer/core/statuses';

/** Friendly Title Case for a document's rendered state. */
export function documentStateLabel(state: DocumentState): string {
    switch (state) {
        case 'complete':
            return 'Complete';
        case 'in-progress':
            return 'In Progress';
        case 'pending':
            return 'Not Started';
        default:
            return 'Not Created';
    }
}
