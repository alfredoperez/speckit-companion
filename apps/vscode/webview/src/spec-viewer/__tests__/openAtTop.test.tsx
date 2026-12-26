/**
 * @jest-environment jsdom
 */
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { App } from 'speckit-viewer/view/App';
import { mockNavState } from '../components/__stories__/mockData';
import { navState } from '../signals';

it('opens another document at its top, and leaves a refreshed one where the reader is', () => {
    const host = document.body.appendChild(document.createElement('div'));
    navState.value = mockNavState({ currentDoc: 'spec' });
    act(() => render(<App />, host));
    const scroller = document.getElementById('content-area')!;
    scroller.scrollTop = 1500;

    act(() => { navState.value = mockNavState({ currentDoc: 'spec', taskCompletionPercent: 40 }); });
    expect(scroller.scrollTop).toBe(1500);

    act(() => { navState.value = mockNavState({ currentDoc: 'plan' }); });
    expect(scroller.scrollTop).toBe(0);
    render(null, host);
});
