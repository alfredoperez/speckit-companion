import { render } from 'preact';
import { activeEditor } from '../signals';

let activeEditorContainer: HTMLElement | null = null;
let activeEditingTarget: HTMLElement | null = null;
let whenClosed: (() => void) | undefined;

export function openInlineEditor(container: HTMLElement, target: HTMLElement, onClose?: () => void): void {
    whenClosed = onClose;
    activeEditorContainer = container;
    activeEditingTarget = target;
    activeEditor.value = container;
    target.classList.add('editing');
}

export function isInlineEditorOpen(): boolean {
    return activeEditorContainer !== null;
}

export function closeInlineEditor(): void {
    if (!activeEditorContainer) return;

    render(null, activeEditorContainer);
    activeEditorContainer.remove();
    activeEditingTarget?.classList.remove('editing');

    activeEditorContainer = null;
    activeEditingTarget = null;
    activeEditor.value = null;
    const closed = whenClosed;
    whenClosed = undefined;
    closed?.();
}

/** The page was drawn again under an open editor, which left the page with its line. */
export function isInlineEditorGone(): boolean {
    return activeEditorContainer !== null && !activeEditorContainer.isConnected;
}
