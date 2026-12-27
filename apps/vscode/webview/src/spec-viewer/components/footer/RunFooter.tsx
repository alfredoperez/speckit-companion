import type { WorkflowRunView } from 'speckit-viewer/contract';
import { Button } from '../../../shared/components/Button';
import { RefineButton } from './RefineButton';
import { Toast } from '../../../shared/components/Toast';
import type { VSCodeApi } from '../../types';

declare const vscode: VSCodeApi;

const NO = /^(reject|abort)$/i;

const spoken = (choice: string) => choice.charAt(0).toUpperCase() + choice.slice(1);

function line({ workflow, state, step, message, rejected, elsewhere }: WorkflowRunView): string {
    if (state === 'failed') { return `${workflow} failed at ${step}${message ? `: ${message}` : ''}`; }
    if (elsewhere) { return `${workflow} waits at ${step}. Answer it in the terminal it runs in. If that terminal is closed, the run is over.`; }
    if (rejected) { return `You turned ${step} down. Change the document, then answer again.`; }
    return message || `${workflow} waits at ${step}.`;
}

/** The footer while the spec's workflow run waits for a person: the review's own answers, or Resume after a failure. */
export function RunFooter({ run }: { run: WorkflowRunView }) {
    const { runId, step, stamp, state, choices, elsewhere } = run;
    const send = (more: { choice?: string; leave?: boolean }) => () =>
        vscode.postMessage({ type: 'workflowRunAction', runId, step, stamp, ...more });
    const text = line(run);
    // The answer that goes on sits last, where every footer has it.
    const ordered = [...choices.filter(choice => NO.test(choice)), ...choices.filter(choice => !NO.test(choice)).reverse()];
    const yes = choices.find(choice => !NO.test(choice));
    return (
        <footer class="actions run-footer">
            <Toast id="action-toast" />
            <span class="footer-context" title={text} role="status">{text}</span>
            <div class="actions-left">
                <Button label="Leave this run" variant="secondary" onClick={send({ leave: true })}
                    title="Go on by hand. The run stays where it is." />
            </div>
            <div class="actions-right">
                <RefineButton />
                {state === 'failed'
                    ? <Button label="Resume" variant="primary" onClick={send({})} title={`Run ${step} again and go on`} />
                    : !elsewhere && ordered.map(choice => (
                        <Button key={choice} label={spoken(choice)} variant={choice === yes ? 'primary' : 'secondary'}
                            onClick={send({ choice })} />
                    ))}
            </div>
        </footer>
    );
}
