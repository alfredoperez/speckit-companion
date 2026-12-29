/**
 * @jest-environment jsdom
 */

import { render } from 'preact';
import { ChangedSinceReviewBanner } from '../ChangedSinceReviewBanner';
import { navState } from '../../signals';
import { mockNavState } from '../__stories__/mockData';

const reviewChanges = { spec: { reviewedAt: '2026-12-21T10:00:00Z' } };

function banner(currentDoc: string): Element | null {
    navState.value = mockNavState({ currentDoc, reviewChanges } as Parameters<typeof mockNavState>[0]);
    const container = document.createElement('div');
    render(<ChangedSinceReviewBanner />, container);
    return container.querySelector('#changed-since-review-banner');
}

describe('ChangedSinceReviewBanner', () => {
    afterEach(() => {
        navState.value = null;
    });

    it('names the date of the last review and sends the new one', () => {
        const postMessage = jest.fn();
        (globalThis as unknown as { vscode: unknown }).vscode = { postMessage };
        const element = banner('spec');
        expect(element?.textContent).toContain('Changed since review');
        expect(element?.textContent).toMatch(/Last reviewed Dec 21, 2026, \d\d:\d\d\./);
        element?.querySelector('button')?.click();
        expect(postMessage).toHaveBeenCalledWith({ type: 'markReviewed' });
    });

    it('stays away on a document that did not change', () => {
        expect(banner('plan')).toBeNull();
    });
});
