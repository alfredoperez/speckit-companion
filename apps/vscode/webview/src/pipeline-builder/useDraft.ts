import { useLayoutEffect } from 'preact/hooks';

/** Tells the panel while typed text waits to be saved, so it asks before the board goes. */
export function useDraft(waiting: boolean, onDraft?: (open: boolean) => void): void {
    useLayoutEffect(() => {
        if (!waiting) { return undefined; }
        onDraft?.(true);
        return () => onDraft?.(false);
    }, [waiting]);
}
