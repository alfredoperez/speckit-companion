import { escapeIsForFind } from '../findBox';

const key = (name: string, held: Partial<KeyboardEvent> = {}) => ({ key: name, ctrlKey: false, metaKey: false, ...held });

describe('escapeIsForFind', () => {
    it('leaves Escape to the form while the find box was never opened', () => {
        expect(escapeIsForFind(key('Escape'))).toBe(false);
        expect(escapeIsForFind(key('f'))).toBe(false);
        expect(escapeIsForFind(key('Escape'))).toBe(false);
    });

    it.each([{ metaKey: true }, { ctrlKey: true }])('gives one Escape to the find box after it opens (%o)', held => {
        expect(escapeIsForFind(key('f', held))).toBe(false);
        expect(escapeIsForFind(key('Escape'))).toBe(true);
        expect(escapeIsForFind(key('Escape'))).toBe(false);
    });
});
