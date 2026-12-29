// Asks before a Project setup change: what it does, and the exact command.
import { useRef, useState } from 'preact/hooks';
import { SetupItem, SetupRequest, setupCommand } from '../../../src/protocol/setup';
import { useLeave } from './Leave';
import { useDraft } from './useDraft';
import { question, wordsOf } from './setupChanges';
import { useModal } from './useModal';

export function SetupDialog({ request: asked, item, active, onDraft, onRun, onCancel }: {
    /** A typed address is not used yet, or no longer waits. */
    onDraft?: (open: boolean) => void;
    /** With a `url`, even an empty one, the dialog asks for the address. */
    request: SetupRequest;
    item: SetupItem;
    /** The project's default assistant. */
    active?: SetupItem;
    onRun: (request: SetupRequest) => void;
    onCancel: () => void;
}) {
    const box = useRef<HTMLDivElement>(null);
    const [url, setUrl] = useState(asked.url);
    const { leave, leaveBar } = useLeave(url !== asked.url, onCancel);
    useDraft(url !== asked.url, onDraft);
    useModal(box, leave);
    const [keep, setKeep] = useState(false);
    const request: SetupRequest = { ...asked, ...(url !== undefined && { url: url.trim() }), ...(keep && { keep }) };
    const command = setupCommand(request, item, active?.id);
    const { does } = wordsOf(request.kind, request.verb);
    const { lead, points } = question(request, item, active);
    return (
        <div class="pb-modal-layer">
            <div class="pb-modal-scrim" aria-hidden="true" onClick={leave} />
            <div ref={box} class="pb-modal pb-su-ask" role="dialog" aria-modal="true"
                aria-labelledby="pb-su-ask-title" aria-describedby="pb-su-ask-body">
                <div class="pb-su-ask-body" id="pb-su-ask-body">
                    <h2 class="pb-modal-title" id="pb-su-ask-title">{request.verb === 'default' ? `Make ${item.name} the default?` : url === undefined ? `${does} ${item.name}?` : `Add ${item.name} from a URL?`}</h2>
                    <p class="pb-su-empty">{lead}</p>
                    {points.length > 0 && (
                        <ul class="pb-su-points">{points.map(point => <li key={point}>{point}</li>)}</ul>
                    )}
                    {url !== undefined && (
                        <label class="pb-su-runs">
                            <span class="pb-su-label">Address of its .zip</span>
                            <input class="pb-input pb-mono" type="url" value={url} placeholder="https://"
                                onInput={event => setUrl((event.target as HTMLInputElement).value)} />
                        </label>
                    )}
                    {request.kind === 'extension' && request.verb === 'remove' && (
                        <label class="pb-su-keep">
                            <input type="checkbox" checked={keep} onChange={() => setKeep(!keep)} />
                            <span>Keep its settings files. Without this, a copy goes to .specify/extensions/.backup.</span>
                        </label>
                    )}
                    <div class="pb-su-runs">
                        <span class="pb-su-label">Runs in the terminal</span>
                        {command ? <code class="pb-mono">{command}</code>
                            : <p class="pb-su-empty">Needs a full https address with no sign-in in it.</p>}
                    </div>
                </div>
                {leaveBar}
                <footer class="pb-modal-foot">
                    <button type="button" class="pb-action pb-modal-cancel" onClick={onCancel}>Cancel</button>
                    <button type="button" disabled={!command} onClick={() => command && onRun({ ...request, shown: command })}
                        class={`pb-action ${request.verb === 'remove' ? 'pb-su-danger' : 'pb-action--primary'}`}>{does}</button>
                </footer>
            </div>
        </div>
    );
}
