/** @jest-environment jsdom */
import { render } from 'preact';
import type { ViewerState } from 'speckit-viewer/contract';
import { CommentsCard } from 'speckit-viewer/view/components/cards/CommentsCard';

it('offers no refinement on an archived spec', () => {
    const buttons = (status: string) => {
        const container = document.createElement('div');
        const reviewComments = [{ id: 'a', doc: 'spec', comment: 'Tighten', status: 'pending', anchor: { line: 3, blockText: 'x' } }];
        render(<CommentsCard state={{ status, reviewComments } as unknown as ViewerState} />, container);
        return container.querySelectorAll('.comments-run-btn').length;
    };
    expect([buttons('specified'), buttons('archived')]).toEqual([1, 0]);
});
