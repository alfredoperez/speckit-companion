// Asks before a Project setup change: what it does, and the exact command.
import { useRef } from 'preact/hooks';
import { SetupItem, SetupRequest, setupCommand } from '../../../src/protocol/setup';
import { VERB, question } from './setupChanges';
import { useModal } from './useModal';

export function SetupDialog({ request, item, onRun, onCancel }: {
    request: SetupRequest;
    item: SetupItem;
    onRun: () => void;
    onCancel: () => void;
}) {
    const box = useRef<HTMLDivElement>(null);
    useModal(box, onCancel);
    const { does } = VERB[request.verb];
    const { lead, points } = question(request.kind, request.verb, item);
    return (
        <div class="pb-modal-layer">
            <div class="pb-modal-scrim" aria-hidden="true" onClick={onCancel} />
            <div ref={box} class="pb-modal pb-su-ask" role="dialog" aria-modal="true"
                aria-labelledby="pb-su-ask-title" aria-describedby="pb-su-ask-body">
                <div class="pb-su-ask-body" id="pb-su-ask-body">
                    <h2 class="pb-modal-title" id="pb-su-ask-title">{`${does} ${item.name}?`}</h2>
                    <p class="pb-su-empty">{lead}</p>
                    {points.length > 0 && (
                        <ul class="pb-su-points">{points.map(point => <li key={point}>{point}</li>)}</ul>
                    )}
                    <div class="pb-su-runs">
                        <span class="pb-su-label">Runs</span>
                        <code class="pb-mono">{setupCommand(request, item.priority)}</code>
                    </div>
                </div>
                <footer class="pb-modal-foot">
                    <button type="button" class="pb-action pb-modal-cancel" onClick={onCancel}>Cancel</button>
                    <button type="button" onClick={onRun}
                        class={`pb-action ${request.verb === 'remove' ? 'pb-su-danger' : 'pb-action--primary'}`}>{does}</button>
                </footer>
            </div>
        </div>
    );
}
