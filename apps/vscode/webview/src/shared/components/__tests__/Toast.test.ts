/** @jest-environment jsdom */
import { showToast } from '../Toast';

beforeEach(() => { jest.useFakeTimers(); document.body.innerHTML = '<div id="t"></div>'; });
afterEach(() => jest.useRealTimers());

it('keeps a second message for its own full time', () => {
    const toast = document.getElementById('t')!;
    showToast('t', 'First');
    jest.advanceTimersByTime(1500);
    showToast('t', 'Second');
    jest.advanceTimersByTime(1900);
    expect(toast.className).toBe('visible');
    jest.advanceTimersByTime(100);
    expect(toast.className).toBe('visible hiding');
});

it('keeps a message that arrives while the first one fades', () => {
    const toast = document.getElementById('t')!;
    showToast('t', 'First');
    jest.advanceTimersByTime(2000);
    showToast('t', 'Second');
    toast.dispatchEvent(new Event('animationend'));
    expect(toast.textContent).toBe('Second');
});
