import { useEffect } from 'preact/hooks';
import { renderMarkdown, setCurrentTask, setHasSpecContext, setSpecRequest, setTaskSummaries } from 'speckit-viewer/core/markdown/index';
import { setupDocControls } from 'speckit-viewer/view/docControls';
import { applyHighlighting, initializeMermaid } from '../highlighting';
import { resolveLedgerRefs } from './ledger/refs';
import { setupAnswerActions } from '../editor/answerEditor';
import { setupLedgerRefs } from '../ledgerRefs';
import { applySavedChoices, setupDocReview, type SavedChoices } from 'speckit-viewer/view/docReview';

/**
 * Shared Storybook host: renders markdown through the real `renderMarkdown`
 * pipeline into a `#markdown-content` element so the shipped CSS applies. Not a
 * `.stories.tsx` file, so Storybook treats it as a plain helper module.
 */
export interface MarkdownDocProps {
    md: string;
    summaries?: Record<string, { did?: string; files?: string[] }>;
    currentTask?: string;
    width?: number;
    /** What the spec's record already holds for the document. */
    saved?: { doc: string } & SavedChoices;
    /** Opens this option's picture. */
    openOption?: string;
    /** Presses this button, such as Answer, which opens its text box. */
    press?: string;
}

export function MarkdownDoc({ md, summaries, currentTask, width, saved, openOption, press }: MarkdownDocProps) {
    setCurrentTask(currentTask ?? null);
    setHasSpecContext(false);
    setTaskSummaries(summaries ?? null);
    setSpecRequest(null);
    const html = renderMarkdown(md);
    // Apply syntax highlighting after paint, exactly as index.tsx does at runtime.
    useEffect(() => {
        setupLedgerRefs();
        setupDocControls();
        setupDocReview();
        setupAnswerActions();
        const id = requestAnimationFrame(() => {
            applyHighlighting();
            initializeMermaid();
            const root = document.getElementById('markdown-content');
            if (!root) return;
            resolveLedgerRefs(root);
            if (saved) applySavedChoices(root, saved, saved.doc);
            if (openOption) root.querySelector<HTMLButtonElement>(`[data-dc-open="${openOption}"]`)?.click();
            if (press) root.querySelector<HTMLElement>(press)?.click();
        });
        return () => cancelAnimationFrame(id);
    }, [html]);
    return (
        <div
            id="markdown-content"
            style={`max-width: ${width ?? 820}px;`}
            dangerouslySetInnerHTML={{ __html: html }}
        />
    );
}
