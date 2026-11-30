import * as vscode from 'vscode';
import { generateHtml } from '../html/generator';
import { SpecDocument, SpecStatus } from '../types';

const extensionUri = vscode.Uri.file('/mock/extension');

const mockWebview: vscode.Webview = {
    asWebviewUri: (uri: vscode.Uri) => uri,
    cspSource: 'mock-csp',
    html: '',
    onDidReceiveMessage: jest.fn() as any,
    postMessage: jest.fn() as any,
    options: {},
} as unknown as vscode.Webview;

function coreDoc(type: 'spec' | 'plan' | 'tasks', exists: boolean): SpecDocument {
    const labels: Record<string, string> = { spec: 'Spec', plan: 'Plan', tasks: 'Tasks' };
    return {
        type,
        label: labels[type],
        fileName: `${type}.md`,
        filePath: `/workspace/specs/my-feature/${type}.md`,
        exists,
        isCore: true,
        category: 'core',
    };
}

function renderHtml(opts: {
    docs: SpecDocument[];
    specStatus?: SpecStatus;
    content?: string;
}): string {
    return generateHtml(
        mockWebview, extensionUri,
        opts.content ?? 'some content', 'empty',
        opts.docs, 'spec', 'my-feature', [], 0,
        opts.specStatus ?? 'active', [],
    );
}

describe('generateHtml — shell structure', () => {
    it('should contain app-root for Preact mounting', () => {
        const html = renderHtml({ docs: [coreDoc('spec', true)] });
        expect(html).toContain('id="app-root"');
    });

    it('should set data-spec-status on body', () => {
        const html = renderHtml({ docs: [coreDoc('spec', true)], specStatus: 'completed' });
        expect(html).toContain('data-spec-status="completed"');
    });

    it('should contain initial-content template with raw data', () => {
        const html = renderHtml({ docs: [coreDoc('spec', true)], content: 'hello' });
        expect(html).toContain('id="initial-content"');
        expect(html).toContain('data-raw=');
    });

    it('does NOT render the legacy refine-modal HTML (Phase 5b removed it)', () => {
        // The hardcoded refine-modal block and its companion `modal.ts`
        // were orphaned by the dynamic `ui/refinePopover.ts` flow and
        // deleted in Phase 5b. The viewer must no longer emit the legacy
        // shell so the live popover is the only refine surface.
        const html = renderHtml({ docs: [coreDoc('spec', true)] });
        expect(html).not.toContain('id="refine-backdrop"');
        expect(html).not.toContain('id="refine-popover"');
        expect(html).not.toContain('id="refine-input"');
    });

    it('should not render a completion-badge in any status', () => {
        for (const status of ['active', 'tasks-done', 'completed', 'archived'] as SpecStatus[]) {
            const html = renderHtml({ docs: [coreDoc('spec', true)], specStatus: status });
            expect(html).not.toContain('completion-badge');
        }
    });

    it('should render empty initial-content when no content', () => {
        const html = renderHtml({ docs: [coreDoc('spec', false)], content: '' });
        expect(html).toContain('id="initial-content"');
        expect(html).toContain('data-raw=""');
    });
});

describe('generateHtml — first paint carries the viewer state', () => {
    // viewerState is the last parameter, after specTitle.
    const render = (viewerState?: unknown) => (generateHtml as (...a: unknown[]) => string)(
        mockWebview, extensionUri, 'c', 'empty', [coreDoc('spec', true)], 'spec', 'my-feature', [], 0,
        'completed', [], undefined, null, null, null, null, null, null, null, null, undefined,
        true, null, false, 'overview', undefined, false, undefined, false, [], undefined, undefined,
        undefined, undefined, viewerState,
    );

    it('embeds the viewer state so the Overview is known before the host answers', () => {
        const html = render({ status: 'completed', history: [{ step: 'specify', kind: 'complete' }] });
        const m = /window\.__INITIAL_VIEWER_STATE__ = (\{.*?\});/s.exec(html);
        expect(JSON.parse(m![1]).history).toHaveLength(1);
    });

    it('embeds nothing for a spec without a record', () => {
        expect(render()).toContain('window.__INITIAL_VIEWER_STATE__ = undefined;');
    });
});
