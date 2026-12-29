import { useEffect, useRef, useState } from 'preact/hooks';
import { escapeIsForFind } from '../../../shared/findBox';
import type { SerializedFooterAction, VSCodeApi } from '../../types';

declare const vscode: VSCodeApi;

/** The small form over the footer: what to build, a line of guidance, and the button itself. */
export function SayMore({ action, onClose }: { action: SerializedFooterAction; onClose: () => void }) {
    const field = useRef<HTMLInputElement>(null);
    const [guidance, setGuidance] = useState('');
    const [part, setPart] = useState('');
    const required = action.words === 'required';
    const parts = action.parts ?? [];

    // Focus goes back to whatever opened the form, unless something else took it.
    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null;
        field.current?.focus();
        return () => { if (opener?.isConnected) opener.focus(); };
    }, []);

    const submit = (event: Event) => {
        event.preventDefault();
        if (required && !guidance.trim()) return;
        vscode.postMessage({
            type: 'footerAction',
            id: action.id,
            ...(guidance.trim() ? { guidance: guidance.trim() } : {}),
            // The list can shrink while the form is open.
            ...(parts.some(p => p.id === part) ? { part } : {}),
        });
        onClose();
    };

    return (
        <form class="say-more" role="dialog" aria-label={action.label} onSubmit={submit}
            onKeyDown={(event) => { if (event.key === 'Escape' && !escapeIsForFind(event)) { event.stopPropagation(); onClose(); } }}>
            {parts.length > 0 && (
                <label class="say-more__field">
                    <span class="say-more__label">Build</span>
                    <select value={part} onChange={(e) => setPart((e.target as HTMLSelectElement).value)}>
                        <option value="">Everything that is open</option>
                        {parts.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                </label>
            )}
            <label class="say-more__field">
                <span class="say-more__label">{required ? 'What should change?' : 'Guidance, optional'}</span>
                <input ref={field} type="text" value={guidance}
                    onInput={(e) => setGuidance((e.target as HTMLInputElement).value)} />
            </label>
            <div class="say-more__buttons">
                <button type="button" class="secondary" onClick={onClose}>Cancel</button>
                <button type="submit" class="primary" disabled={required && !guidance.trim()}>{action.label}</button>
            </div>
        </form>
    );
}
