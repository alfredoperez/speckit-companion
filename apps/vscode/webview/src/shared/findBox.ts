let findOpen = false;

/** Whether this Escape belongs to VS Code's find box, which a page cannot see: it only sees the keys that open and close it. */
export function escapeIsForFind(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey'>): boolean {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') findOpen = true;
    if (event.key !== 'Escape' || !findOpen) return false;
    findOpen = false;
    return true;
}
