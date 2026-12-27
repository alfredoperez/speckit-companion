import { useRef, useEffect, useLayoutEffect } from 'preact/hooks';
import { releaseOutline } from './toc';
import { NavigationBar } from './components/NavigationBar';
import { PageChrome } from './components/PageChrome';
import { ActivityPanel } from './components/ActivityPanel';
import { ActivityErrorBoundary } from './components/ActivityErrorBoundary';
import { restoreDocControls } from './docControls';
import { markdownHtml, navState, showingOverview, specMoved, viewerState } from './signals';
import { useViewerSlots } from './slots';

/** The viewer's shell: header, rail, document or Overview, table of contents. A host adds its own parts through `ViewerSlotsContext`. */
export function App() {
    const { banners, footer, reportPage, onRendered, onReviewCommentsChanged } = useViewerSlots();
    const contentRef = useRef<HTMLDivElement>(null);
    const html = markdownHtml.value;
    const ns = navState.value;
    const reviewComments = viewerState.value?.reviewComments;

    // The folder is gone: nothing on the rail or in the footer can act on it any more.
    const moved = specMoved.value;
    const showOverview = showingOverview.value && !moved;

    // Drawn in the same pass that shows it, so a link to one of its sections finds the section.
    const hasMountedActivity = useRef(false);
    if (showOverview) hasMountedActivity.current = true;

    // Every page shares one scroller, so one opened from another starts at its top. The first page keeps the place the host restores.
    const page = showOverview ? '' : ns?.currentDoc;
    const lastPage = useRef(page);
    useLayoutEffect(() => {
        if (lastPage.current === page) return;
        lastPage.current = page;
        releaseOutline();
        const scroller = document.getElementById('content-area');
        if (!scroller) return;
        scroller.style.scrollBehavior = 'auto';
        scroller.scrollTop = 0;
        scroller.style.scrollBehavior = '';
    }, [page]);

    // Before paint, so a live update never shows a fold jump.
    useLayoutEffect(() => {
        if (html && contentRef.current) restoreDocControls(contentRef.current, `${ns?.specContextName ?? ns?.specTitle ?? ''}/${ns?.currentDoc ?? ''}`);
    }, [html]);

    // After Preact sets innerHTML, fire a custom event so highlighting can run.
    useEffect(() => {
        if (html && contentRef.current) {
            contentRef.current.dispatchEvent(new CustomEvent('content-rendered'));
        }
    }, [html]);

    useEffect(() => {
        if (html && contentRef.current) onRendered?.();
    }, [html]);
    useEffect(() => {
        if (html && contentRef.current) onReviewCommentsChanged?.();
    }, [reviewComments]);

    // Mirror spec-context presence onto <body> so CSS can hide the first H1
    // even though .spec-header is no longer a sibling of #markdown-content.
    useEffect(() => {
        const has = !!(ns?.specContextName || ns?.badgeText);
        document.body.dataset.hasSpecContext = has ? 'true' : 'false';
    }, [ns?.specContextName, ns?.badgeText]);

    const report = ns?.report;

    return (
        <>
            <PageChrome />
            <div class={`shell-grid${moved ? ' shell-grid--no-rail' : ''}`}>
                {!moved && <NavigationBar />}
                <div class="main-column">
                    {/* Document-scoped: it must not span the rail. */}
                    {banners}
                    <main class="content-area" id="content-area">
                        {/* Before the document, so the keyboard reaches it first; the grid puts it beside the text. */}
                        <aside class="spec-toc" id="spec-toc" aria-label="Table of contents" hidden={showOverview || moved}></aside>
                        {report && reportPage ? (
                            <div id="markdown-content" ref={contentRef} hidden={moved}>
                                {reportPage(report)}
                            </div>
                        ) : (
                            <div
                                id="markdown-content"
                                ref={contentRef}
                                dangerouslySetInnerHTML={{ __html: html }}
                                hidden={showOverview || moved}
                            />
                        )}
                        {moved && (
                            <div class="empty-state">This spec folder was moved or deleted. Open it again from the sidebar.</div>
                        )}
                        {hasMountedActivity.current && (
                            <div class="overview-pane" hidden={!showOverview}>
                                <ActivityErrorBoundary>
                                    <ActivityPanel />
                                </ActivityErrorBoundary>
                            </div>
                        )}
                    </main>
                </div>
            </div>
            {!moved && footer}
        </>
    );
}
