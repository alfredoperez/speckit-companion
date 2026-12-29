// Asks what a workflow asks for, shows the command, and starts it.
import { useRef, useState } from 'preact/hooks';
import type { RunInput, SetupItem } from '../../../src/protocol/setup';
import { useLeave } from './Leave';
import { useDraft } from './useDraft';
import { useModal } from './useModal';

/** The command as a person would type it; the text itself travels in a file. */
function commandOf(id: string, inputs: RunInput[], values: Record<string, string>): string {
    return ['specify workflow run', id, ...inputs.filter(input => values[input.name].trim() !== input.initial)
        .map(input => `\n  --input ${input.name}="${values[input.name].trim()}"`)].join(' ');
}

function Field({ input, value, onInput }: { input: RunInput; value: string; onInput: (value: string) => void }) {
    const id = `pb-run-${input.name}`;
    const read = (event: Event) => onInput((event.target as HTMLInputElement).value);
    return (
        <div class="pb-su-runs">
            <label class="pb-su-label" for={id}>{input.name}{input.required ? '' : ' · optional'}</label>
            {input.prompt && <p class="pb-su-empty" id={`${id}-says`}>{input.prompt}</p>}
            {input.choices ? (
                <select id={id} class="pb-input" value={value} onChange={read} aria-describedby={input.prompt ? `${id}-says` : undefined}>
                    {[...new Set([value, ...input.choices])].map(choice => <option key={choice} value={choice}>{choice || 'Not set'}</option>)}
                </select>
            ) : input.type === 'string' && input.required ? (
                <textarea id={id} class="pb-input" rows={3} value={value} onInput={read} aria-required="true"
                    aria-describedby={input.prompt ? `${id}-says` : undefined} />
            ) : (
                <input id={id} class="pb-input" type={input.type === 'number' ? 'number' : 'text'} value={value} onInput={read}
                    aria-required={input.required} aria-describedby={input.prompt ? `${id}-says` : undefined} />
            )}
        </div>
    );
}

export function RunDialog({ item, onDraft, onRun, onCancel }: {
    item: SetupItem;
    /** What was typed is not used yet, or no longer waits. */
    onDraft?: (open: boolean) => void;
    onRun: (values: Record<string, string>) => void;
    onCancel: () => void;
}) {
    const box = useRef<HTMLDivElement>(null);
    const inputs = item.inputs ?? [];
    const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(inputs.map(input => [input.name, input.initial])));
    const typed = inputs.some(input => values[input.name] !== input.initial);
    const { leave, leaveBar } = useLeave(typed, onCancel);
    useDraft(typed, onDraft);
    useModal(box, leave);
    const missing = inputs.find(input => input.required && !values[input.name].trim());
    return (
        <div class="pb-modal-layer">
            <div class="pb-modal-scrim" aria-hidden="true" onClick={leave} />
            <div ref={box} class="pb-modal pb-su-ask" role="dialog" aria-modal="true" aria-labelledby="pb-run-title">
                <div class="pb-su-ask-body">
                    <h2 class="pb-modal-title" id="pb-run-title">{`Run ${item.name}`}</h2>
                    <p class="pb-su-empty">It runs in the terminal and stops at each review. Answer a review from the footer of its spec.</p>
                    {inputs.map(input => (
                        <Field key={input.name} input={input} value={values[input.name]}
                            onInput={value => setValues({ ...values, [input.name]: value })} />
                    ))}
                    <div class="pb-su-runs">
                        <span class="pb-su-label">Runs</span>
                        <code class="pb-mono">{commandOf(item.id, inputs, values)}</code>
                    </div>
                    {missing && <p class="pb-su-empty" role="status">{`Fill in ${missing.name} first.`}</p>}
                </div>
                {leaveBar}
                <footer class="pb-modal-foot">
                    <button type="button" class="pb-action pb-modal-cancel" onClick={onCancel}>Cancel</button>
                    <button type="button" class="pb-action pb-action--primary" disabled={Boolean(missing)} onClick={() => onRun(values)}>Run</button>
                </footer>
            </div>
        </div>
    );
}
