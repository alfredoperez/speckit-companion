import { onAction } from './host';

/** A file name in a document asks the host to open the file. */
export function setupFileRefClickHandler(): void {
    document.addEventListener('click', (e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('.file-ref');
        const filename = el?.dataset.filename;
        if (!filename) return;
        const line = Number(el.dataset.line);
        onAction(Number.isInteger(line) && line > 0 ? { type: 'openFile', filename, line } : { type: 'openFile', filename });
    });
}
