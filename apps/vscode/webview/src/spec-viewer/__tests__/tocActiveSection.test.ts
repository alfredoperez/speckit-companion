/**
 * @jest-environment jsdom
 */

import { buildToc, releaseOutline } from '../toc';

class NoopRO {
    observe(): void { /* noop */ }
    disconnect(): void { /* noop */ }
}
const scrollIntoView = jest.fn();
beforeEach(releaseOutline);
beforeAll(() => {
    (globalThis as Record<string, unknown>).ResizeObserver = NoopRO;
    (globalThis as Record<string, unknown>).CSS = { escape: (s: string) => s };
    window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
    Element.prototype.scrollIntoView = scrollIntoView;
    Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
});

const rect = (top: number, height = 0) => ({ top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

/** An 800px page 2000px long, with a heading at each of these distances from its top. */
function page(tops: Record<string, number>) {
    document.body.innerHTML = `<div id="scroll"><div id="md">${Object.keys(tops).map(t => `<h2 id="${t}">${t}</h2>`).join('')}</div></div><aside id="toc"></aside>`;
    const scroll = document.getElementById('scroll')!;
    Object.defineProperties(scroll, { clientWidth: { value: 1200 }, clientHeight: { value: 800 }, scrollHeight: { value: 2000 } });
    scroll.getBoundingClientRect = () => rect(0, 800);
    for (const [id, top] of Object.entries(tops)) document.getElementById(id)!.getBoundingClientRect = () => rect(top - scroll.scrollTop);
    buildToc(scroll, document.getElementById('md'), document.getElementById('toc'));
    return {
        active: () => document.querySelector('#toc [aria-current="location"]')?.textContent,
        press: (id: string) => document.querySelector<HTMLElement>(`#toc [data-target="${id}"]`)!.click(),
        scrollTo: (top: number) => { scroll.scrollTop = top; scroll.dispatchEvent(new Event('scroll')); },
        refresh: () => buildToc(scroll, document.getElementById('md'), document.getElementById('toc')),
        wheel: () => scroll.dispatchEvent(new Event('wheel')),
    };
}

describe('outline active section', () => {
    it('marks the section at the top of the page, not the next one a little further down', () => {
        const p = page({ clarifications: 20, scenarios: 200, rules: 1500 });
        expect(p.active()).toBe('clarifications');
        p.scrollTo(150);
        expect(p.active()).toBe('scenarios');
    });

    it('keeps the entry a reader pressed until they scroll on', () => {
        const p = page({ a: 20, b: 1300, c: 1350 });
        p.press('b');
        p.scrollTo(1200);
        expect(p.active()).toBe('b');
        p.refresh();
        expect(p.active()).toBe('b');
        p.wheel();
        p.scrollTo(1100);
        expect(p.active()).toBe('a');
    });

    it('marks the last entry at the end of the page', () => {
        const p = page({ a: 20, b: 1700, c: 1900 });
        p.scrollTo(1200);
        expect(p.active()).toBe('c');
    });

    it('marks where a jump landed and moves the keyboard there', () => {
        const p = page({ a: 20, b: 1700 });
        p.press('b');
        expect(document.activeElement?.id).toBe('b');
        expect(document.getElementById('b')!.classList.contains('lg-flash')).toBe(true);
    });
});

describe('a mark on an element that is jumped to twice', () => {
    it('lasts its full time after the second jump', () => {
        jest.useFakeTimers();
        const p = page({ a: 20, b: 1700 });
        const marked = () => document.getElementById('b')!.classList.contains('lg-flash');
        p.press('b');
        jest.advanceTimersByTime(1000);
        p.press('b');
        jest.advanceTimersByTime(1000);
        expect(marked()).toBe(true);
        jest.advanceTimersByTime(500);
        expect(marked()).toBe(false);
        jest.useRealTimers();
    });
});
