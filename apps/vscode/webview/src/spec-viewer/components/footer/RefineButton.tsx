import { isReadOnly } from '../../editor/readOnly';
import { submitAllRefinements } from '../../editor/refinements';
import { pendingRefinements } from '../../signals';

/** Sends the open document's pending comments. It stands before the main button, so that one keeps its place. */
export function RefineButton() {
    const count = pendingRefinements.value.length;
    if (count === 0 || isReadOnly()) return null;
    return <button id="refine-submit-btn" type="button" class="enhancement" onClick={submitAllRefinements}>✨ Refine ({count})</button>;
}
