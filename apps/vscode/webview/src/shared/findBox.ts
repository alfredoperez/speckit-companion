import { isMacPlatform } from '../spec-editor/submitGate';

let findOpen = false;
let findsEscape: Event | undefined;

/** Watches the only sign a page gets that VS Code's find box is open over it: the keys that open and close it. */
export function watchFindBox(target: EventTarget, mac: boolean): void {
    target.addEventListener('keydown', event => {
        const { key, ctrlKey, metaKey } = event as KeyboardEvent;
        if ((mac ? metaKey : ctrlKey) && key.toLowerCase() === 'f') findOpen = true;
        if (key !== 'Escape' || !findOpen) return;
        findOpen = false;
        findsEscape = event;
    }, true);
}

if (typeof window !== 'undefined') watchFindBox(window, isMacPlatform(navigator.platform, navigator.userAgent));

/** An Escape that closes the find box, so whatever the page has open stays open. */
export const escapeIsForFind = (event: Event): boolean => event === findsEscape;
