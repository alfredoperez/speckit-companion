/** @jest-environment jsdom */
import { escapeIsForFind, watchFindBox } from '../findBox';

describe('escapeIsForFind', () => {
    const page = (mac: boolean) => {
        const target = new EventTarget();
        watchFindBox(target, mac);
        return (key: string, held: KeyboardEventInit = {}) => {
            const event = new KeyboardEvent('keydown', { key, ...held });
            target.dispatchEvent(event);
            return event;
        };
    };

    it('leaves Escape to the page while the find box was never opened', () => {
        const press = page(true);
        press('f');
        expect(escapeIsForFind(press('Escape'))).toBe(false);
    });

    it.each([['Mac', true, { metaKey: true }], ['Windows', false, { ctrlKey: true }]])('gives one Escape to the find box on %s, whoever asks', (_, mac, held) => {
        const press = page(mac);
        press('f', held);
        const first = press('Escape');
        expect([escapeIsForFind(first), escapeIsForFind(first)]).toEqual([true, true]);
        expect(escapeIsForFind(press('Escape'))).toBe(false);
    });

    it('does not take Ctrl+F on a Mac, which moves the caret, for the find box', () => {
        const press = page(true);
        press('f', { ctrlKey: true });
        expect(escapeIsForFind(press('Escape'))).toBe(false);
    });
});
