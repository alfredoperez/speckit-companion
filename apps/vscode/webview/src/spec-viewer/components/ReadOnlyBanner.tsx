import { navState } from '../signals';

/** Why a spec from another worktree offers no actions, and where they are. */
export function ReadOnlyBanner() {
    const worktree = navState.value?.otherWorktree;
    if (!worktree) return null;

    return (
        <div class="stale-banner stale-banner--info" id="read-only-banner" role="status">
            <span class="codicon codicon-lock stale-banner__icon" aria-hidden="true" />
            <div class="stale-banner__body">
                <p class="stale-banner__title">Read-only: this spec belongs to another worktree</p>
                <p class="stale-banner__detail">To change it, open the <strong>{worktree}</strong> worktree in VS Code.</p>
            </div>
        </div>
    );
}
