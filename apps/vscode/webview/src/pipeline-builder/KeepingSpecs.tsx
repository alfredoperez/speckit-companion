// Project setup's last tab: the ways to keep specs, the one this project uses marked, each with the one step to it.
import { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { changeRuns, ignoreLines } from '../../../src/protocol/setup';
import type { ProjectSetup as Setup, SetupItem, SetupRequest, SpecKeeping } from '../../../src/protocol/setup';
import type { ProjectSetupProps } from './ProjectSetup';
import { again, changeLine } from './setupChanges';
import { useModal } from './useModal';

const DOCS = 'https://speckit-companion.dev/docs/steps/#starting-from-an-earlier-spec';
const RECONCILE = 'reconcile';

const untrack = (folders: string[]) => `git rm -r --cached ${folders.join(' ')}`;

function Card({ title, says, on, children }: { title: string; says: string; on?: boolean; children?: ComponentChildren }) {
    return (
        <li class={`pb-kp-card${on ? ' pb-kp-card--on' : ''}`} aria-current={on ? 'true' : undefined}>
            <div class="pb-kp-head">
                <h3 class="pb-su-title">{title}</h3>
                {on && <span class="pb-kp-mark">This project</span>}
            </div>
            <p class="pb-su-empty">{says}</p>
            {children}
        </li>
    );
}

/** A command to run by hand, with a button that copies it. */
function CopyCommand({ command }: { command: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <>
            <code class="pb-mono">{command}</code>
            <div class="pb-kp-actions">
                <button type="button" class="pb-pop-button" onClick={() => {
                    navigator.clipboard.writeText(command).then(() => setCopied(true), () => setCopied(false));
                }}>Copy command</button>
                <span class="pb-su-empty" role="status">{copied ? 'Copied' : ''}</span>
            </div>
        </>
    );
}

export function IgnoreDialog({ keeping, onRun, onCancel }: { keeping: SpecKeeping; onRun: () => void; onCancel: () => void }) {
    const box = useRef<HTMLDivElement>(null);
    useModal(box, onCancel);
    return (
        <div class="pb-modal-layer">
            <div class="pb-modal-scrim" aria-hidden="true" onClick={onCancel} />
            <div ref={box} class="pb-modal pb-su-ask" role="dialog" aria-modal="true"
                aria-labelledby="pb-kp-title" aria-describedby="pb-kp-body">
                <div class="pb-su-ask-body" id="pb-kp-body">
                    <h2 class="pb-modal-title" id="pb-kp-title">Keep specs out of git?</h2>
                    <ul class="pb-su-points">
                        <li>New specs stay on this machine, so nobody else gets them.</li>
                        <li>No spec is moved or deleted.</li>
                        {keeping.tracked.length > 0 && <li>Specs already committed stay in git until you untrack them. The tab shows the command after this.</li>}
                    </ul>
                    <div class="pb-su-runs">
                        <span class="pb-su-label">Adds to .gitignore</span>
                        <code class="pb-mono">{ignoreLines(keeping.kept)}</code>
                    </div>
                </div>
                <footer class="pb-modal-foot">
                    <button type="button" class="pb-action pb-modal-cancel" onClick={onCancel}>Cancel</button>
                    <button type="button" class="pb-action pb-action--primary" onClick={onRun}>Ignore</button>
                </footer>
            </div>
        </div>
    );
}

export function KeepingSpecs({ setup, ask, ...props }: ProjectSetupProps & {
    setup: Setup; ask: (request: SetupRequest, item: SetupItem) => void;
}) {
    const [asking, setAsking] = useState(false);
    const { keeping, change } = setup;
    const { way, kept, ignored, tracked, unread } = keeping;
    const installed = setup.installed.extension.find(item => item.id === RECONCILE);
    const catalog = setup.catalogs.extension;
    const reconcile = [...catalog.listed, ...catalog.available].find(item => item.id === RECONCILE);
    const adding = change?.kind === 'extension' && change.id === RECONCILE ? change : null;
    const waits = changeRuns(change) ? `Wait for ${change.name} to finish` : undefined;
    return (
        <>
            <ul class="pb-kp-cards">
                <Card title="Forward" on={way === 'forward'}
                    says="Each change gets its own spec. A finished spec stays as it was, and a later one builds on it.">
                    <a class="builder-link" href={DOCS}>The step that finds an earlier spec</a>
                </Card>
                <Card title="Back into the spec" on={way === 'back'}
                    says="When the code moves on, the community reconcile extension writes the change back into that spec.">
                    {adding && (
                        <>
                            <p class="pb-su-empty" role="status">{changeLine(adding)}</p>
                            <div class="pb-kp-actions">
                                {!changeRuns(adding) && (
                                    <button type="button" class="pb-pop-button" aria-label="Retry reconcile"
                                        onClick={() => props.onChange(again(adding))}>Retry</button>
                                )}
                                <button type="button" class="pb-pop-button" onClick={props.onShowTerminal}>Show terminal</button>
                                {(!changeRuns(adding) || (adding.state === 'slow' && adding.blind)) && (
                                    <button type="button" class="pb-pop-button" onClick={props.onClearChange}>
                                        {changeRuns(adding) ? 'Stop waiting' : 'Dismiss'}
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                    {installed ? (
                        <p class="pb-su-empty">
                            {installed.enabled ? 'Reconcile is installed.' : (
                                <>
                                    {'Reconcile is installed and turned off. '}
                                    <button type="button" class="builder-link" onClick={() => props.onTab('extension')}>Turn it on in Extensions</button>
                                </>
                            )}
                        </p>
                    )
                        : reconcile ? (
                            <div class="pb-kp-actions">
                                <button type="button" class="pb-pop-button" aria-label="Open repository of reconcile"
                                    onClick={() => props.onOpenLink('extension', RECONCILE)}>Open repository</button>
                                <button type="button" class="pb-pop-button" aria-disabled={waits ? 'true' : undefined} title={waits}
                                    aria-label={['Add from a URL: reconcile', waits].filter(Boolean).join('. ')}
                                    onClick={() => { if (!waits) { ask({ kind: 'extension', id: RECONCILE, verb: 'add', url: reconcile.archive ?? '' }, reconcile); } }}>
                                    Add from a URL…
                                </button>
                            </div>
                        ) : (
                            <p class="pb-su-empty">
                                {catalog.state === 'loading' ? "Reading Spec Kit's catalogs…" : "This project's catalogs don't list reconcile."}
                            </p>
                        )}
                </Card>
                <Card title="Constitution only" on={way === 'constitution'}
                    says="Specs stay on this machine. Git keeps the code and the constitution.">
                    {ignored.length > 0 && (
                        <p class="pb-su-empty">
                            {`Git ignores ${ignored.join(', ')}. To go back, delete ${ignored.length > 1 ? 'their lines' : 'its line'} from `}<span class="pb-mono">.gitignore</span>.
                        </p>
                    )}
                    {!keeping.git ? <p class="pb-su-empty">Git has no repository here, so it keeps no specs.</p>
                        : kept.length > 0 ? (
                            <div class="pb-kp-actions">
                                <button type="button" class="pb-pop-button" onClick={() => setAsking(true)}>
                                    {kept.length > 1 ? 'Ignore the specs folders' : 'Ignore the specs folder'}
                                </button>
                            </div>
                        ) : way === 'constitution' && tracked.length > 0 && (
                            <div class="pb-su-runs">
                                <span class="pb-su-empty">Some specs are already committed. To take them out of git and keep the files, run:</span>
                                <CopyCommand command={untrack(tracked)} />
                            </div>
                        )}
                    {keeping.git && unread.length > 0 && (
                        <p class="pb-su-empty">{`Git can't be asked about ${unread.join(', ')}. Add it to .gitignore yourself.`}</p>
                    )}
                </Card>
            </ul>
            <p class="pb-su-empty">Read from git and the extensions here. Companion never moves or deletes a spec from this tab.</p>
            {asking && <IgnoreDialog keeping={keeping} onCancel={() => setAsking(false)}
                onRun={() => { setAsking(false); props.onIgnoreSpecs(kept); }} />}
        </>
    );
}
