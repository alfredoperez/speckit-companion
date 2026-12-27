/**
 * SpecKit Companion - Spec Viewer Webview
 * Entry point — mounts Preact app and handles extension messages.
 */

import { render } from 'preact';
import type { VSCodeApi, NavState, ViewerState } from './types';
import { navState, markdownHtml } from './signals';
import { renderMarkdown, setCurrentTask, setHasSpecContext, setReportMode, setSpecLedgerTasks } from 'speckit-viewer/core/markdown/index';
import { applyHighlighting, initializeMermaid } from './highlighting';
import { setupCallsStrike, setupLineActions, setupStatesSelect } from './editor';
import { reopenAnswer, setupAnswerActions, showSentAnswers } from './editor/answerEditor';
import { setupDocControls } from 'speckit-viewer/view/docControls';
import { setupFileRefClickHandler } from 'speckit-viewer/view/fileRefs';
import { setupCheckboxToggle } from './actions';
import { applyPendingFragment, setupDocumentLinkClickHandler } from './documentLinks';
import { setupDocReview } from 'speckit-viewer/view/docReview';
import { applyViewerState, createMessageRouter } from './messageHandlers';
import { App } from './App';
import { buildToc } from './toc';
import { resolveLedgerRefs } from './markdown/ledger/refs';
import { setupLedgerRefs } from './ledgerRefs';

declare global {
    interface Window {
        __INITIAL_NAV_STATE__?: NavState;
        __INITIAL_VIEWER_STATE__?: ViewerState;
    }
}

declare const vscode: VSCodeApi;

// ============================================
// Content Updates
// ============================================

function decodeBase64Utf8(base64: string): string {
    try {
        const binaryString = atob(base64);
        const bytes = Uint8Array.from(binaryString, c => c.charCodeAt(0));
        return new TextDecoder('utf-8').decode(bytes);
    } catch {
        return base64;
    }
}

let lastContent = '';

function updateContent(content: string): void {
    lastContent = content;
    const decoded = decodeBase64Utf8(content);
    const html = renderMarkdown(decoded);
    markdownHtml.value = html;

    requestAnimationFrame(() => {
        showSentAnswers();
        reopenAnswer();
        applyHighlighting();
        initializeMermaid();
        buildToc(
            document.getElementById('content-area'),
            document.getElementById('markdown-content'),
            document.getElementById('spec-toc')
        );
        const root = document.getElementById('markdown-content');
        if (root) resolveLedgerRefs(root, navState.value?.currentDoc);
        applyPendingFragment();
    });
}

// ============================================
// Message Handler
// ============================================

const handleMessage = createMessageRouter(updateContent, () => updateContent(lastContent));

// ============================================
// State Persistence
// ============================================

function saveCurrentState(): void {
    const contentArea = document.getElementById('content-area');
    const activeTab = document.querySelector('.step-tab.current') as HTMLButtonElement;
    if (contentArea) {
        vscode.setState({
            ...vscode.getState<object>(),
            currentDocument: activeTab?.dataset.phase || 'spec',
            scrollPosition: contentArea.scrollTop,
            specDirectory: ''
        });
    }
}

function restoreScrollPosition(): void {
    const state = vscode.getState<{ scrollPosition?: number }>();
    if (state?.scrollPosition) {
        const contentArea = document.getElementById('content-area');
        if (contentArea) contentArea.scrollTop = state.scrollPosition;
    }
}

// ============================================
// Initialization
// ============================================

function init(): void {
    const specStatus = document.body.dataset.specStatus || 'active';
    const appRoot = document.getElementById('app-root');

    // Load initial navState from server-rendered script
    const initialNav = window.__INITIAL_NAV_STATE__;
    if (initialNav) {
        navState.value = initialNav;
        // Set renderer flags before the first updateContent below, or a report's first paint renders as a spec.
        setReportMode(!!initialNav.report);
        setHasSpecContext(!!(initialNav.specContextName || initialNav.badgeText));
        if (initialNav.currentTask !== undefined) {
            setCurrentTask(initialNav.currentTask);
        }
        if (initialNav.tasksMarkdown !== undefined) setSpecLedgerTasks(initialNav.tasksMarkdown || null);
    }

    // Without it the first paint has no Overview until the host answers `ready`.
    if (window.__INITIAL_VIEWER_STATE__) applyViewerState(window.__INITIAL_VIEWER_STATE__);

    // Wire message listener before render
    window.addEventListener('message', handleMessage);

    if (appRoot) {
        render(<App specStatus={specStatus} />, appRoot);
    }

    setupLineActions();
    setupCallsStrike();
    setupStatesSelect();
    setupAnswerActions();
    setupCheckboxToggle();
    setupFileRefClickHandler();
    setupDocControls();
    setupLedgerRefs();
    setupDocumentLinkClickHandler();
    setupDocReview();
    restoreScrollPosition();

    // Handle initial raw content from template
    const initialContent = document.getElementById('initial-content') as HTMLTemplateElement | null;
    if (initialContent?.dataset.raw) {
        updateContent(initialContent.dataset.raw);
    }

    // Save state on scroll (debounced)
    const contentArea = document.getElementById('content-area');
    let scrollTimeout: number | undefined;
    contentArea?.addEventListener('scroll', () => {
        if (scrollTimeout) clearTimeout(scrollTimeout);
        scrollTimeout = window.setTimeout(saveCurrentState, 100);
    });

    vscode.postMessage({ type: 'ready' });
}

document.addEventListener('DOMContentLoaded', init);
