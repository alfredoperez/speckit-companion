/**
 * @jest-environment jsdom
 */

import { render } from 'preact';
import { TimelineEvent } from '../components/TimelineEvent';

it('hovers with the date the header writes, not the stored one', () => {
    const host = document.createElement('div');
    const at = '2026-10-09T10:05:00Z';
    render(<TimelineEvent stepStartedAt="2026-10-09T10:00:00Z"
        event={{ name: 'T001', startedAt: at, completedAt: at, recordedAt: at, source: 'tracked' }} />, host);
    expect(host.querySelector('time')!.title).toMatch(/^Oct \d+, 2026, \d\d:\d\d$/);
});
