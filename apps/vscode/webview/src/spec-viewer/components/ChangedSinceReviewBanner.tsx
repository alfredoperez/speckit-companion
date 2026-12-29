import { formatAbsolute } from 'speckit-viewer/core/relativeTime';
import type { VSCodeApi } from '../types';
import { navState, showingOverview } from '../signals';
import { Button } from '../../shared/components/Button';

declare const vscode: VSCodeApi;

/** The open spec or plan is not the text a person last reviewed. */
export function ChangedSinceReviewBanner() {
    const ns = navState.value;
    const change = ns?.reviewChanges?.[ns.currentDoc];
    if (!change || showingOverview.value) return null;

    return (
        <div class="stale-banner" id="changed-since-review-banner" role="status">
            <span class="codicon codicon-warning stale-banner__icon" aria-hidden="true" />
            <div class="stale-banner__body">
                <p class="stale-banner__title">Changed since review</p>
                <p class="stale-banner__detail">
                    Last reviewed {formatAbsolute(change.reviewedAt)}.
                </p>
            </div>
            <Button
                label="Mark reviewed"
                variant="secondary"
                class="stale-regen-btn"
                onClick={() => vscode.postMessage({ type: 'markReviewed' })}
            />
        </div>
    );
}
