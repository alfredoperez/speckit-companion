/**
 * @jest-environment jsdom
 */

import { render } from 'preact';
import { ReadOnlyBanner } from '../ReadOnlyBanner';
import { navState } from '../../signals';
import { mockNavState } from '../__stories__/mockData';

function bannerText(otherWorktree?: string): string | undefined {
    navState.value = mockNavState({ otherWorktree });
    const container = document.createElement('div');
    render(<ReadOnlyBanner />, container);
    return container.querySelector('#read-only-banner')?.textContent ?? undefined;
}

describe('ReadOnlyBanner', () => {
    it('says why the spec is read-only and names the worktree to open', () => {
        expect(bannerText('feat/700-x')).toBe(
            'Read-only: this spec belongs to another worktreeTo change it, open the feat/700-x worktree in VS Code.',
        );
    });

    it('stays away on a spec in the opened worktree', () => {
        expect(bannerText()).toBeUndefined();
    });
});
