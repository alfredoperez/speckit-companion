import { reveal } from './docControls';

const FLASH_MS = 1400;
const flashing = new WeakMap<Element, number>();

/** Marks an element for a moment; a second call on it starts the moment again. */
export function flash(el: Element): void {
    window.clearTimeout(flashing.get(el));
    el.classList.remove('lg-flash');
    void (el as HTMLElement).offsetWidth;
    el.classList.add('lg-flash');
    flashing.set(el, window.setTimeout(() => el.classList.remove('lg-flash'), FLASH_MS));
}

export function prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Jumps to an element: what hides it opens, it scrolls into view, shows where it is, and the keyboard goes on from it. */
export function landOn(el: HTMLElement, block: ScrollLogicalPosition): void {
    reveal(el);
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block });
    if (!el.matches('a[href], button, summary, [tabindex]')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
    flash(el);
}
