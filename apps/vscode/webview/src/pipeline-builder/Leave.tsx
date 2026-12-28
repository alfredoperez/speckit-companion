/** Asks before a click away, Escape or a close drops something typed. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

export function LeaveBar({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
    const keep = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => { keep.current?.focus(); }, []);
    return (
        <div class="pb-leave" role="alertdialog" aria-label="Discard your changes?">
            <span class="pb-leave-text">Your changes are not saved. Discard them?</span>
            <button type="button" class="pb-action" ref={keep} onClick={onKeep}>Keep editing</button>
            <button type="button" class="pb-action pb-action--remove" onClick={onDiscard}>Discard</button>
        </div>
    );
}

/** `leave` closes at once when nothing waits, and asks first when something does; asked again, it keeps editing. */
export function useLeave(waiting: boolean, onLeave: () => void) {
    const [asking, setAsking] = useState(false);
    return {
        leave: () => (waiting ? setAsking(was => !was) : onLeave()),
        leaveBar: asking && waiting
            ? <LeaveBar onKeep={() => setAsking(false)} onDiscard={onLeave} /> : null,
    };
}
