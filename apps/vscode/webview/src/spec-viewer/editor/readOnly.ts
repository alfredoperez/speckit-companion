import { isReadOnlyPage } from 'speckit-viewer/view/docReview';

export { isReadOnlyPage };

/** An archived spec, or a read-only page, shows its comments but offers no way to change them. */
export function isReadOnly(): boolean {
    return isReadOnlyPage() || document.body.dataset.specStatus === 'archived';
}
