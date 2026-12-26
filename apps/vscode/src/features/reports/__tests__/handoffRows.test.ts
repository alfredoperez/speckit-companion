import { handoffRows } from '../handoffRows';

const scope = (text: string) => handoffRows([{ term: 'In scope / out of scope', text }]);

describe('handoffRows', () => {
    it.each([
        ['one paragraph', 'In scope: save it. Out of scope: sharing.', 'save it', 'sharing.'],
        ['bold labels', '**In scope**: save it.\n**Out of scope**: sharing.', 'save it', 'sharing.'],
        ['two lists', 'In scope:\n- save\n- apply\n\nOut of scope:\n- share', '- save\n- apply', '- share'],
    ])('splits scope written as %s', (_name, text, inside, outside) => {
        const rows = scope(text);
        expect(rows.map(row => row.term)).toEqual(['In scope', 'Out of scope']);
        expect(rows[0].text.replace(/\.$/, '')).toBe(inside);
        expect(rows[1].text).toBe(outside);
    });

    it.each(['Agreed.\nIn scope: a.\nOut of scope: b.', 'In scope: saving; sharing is out of scope: it needs accounts.', `In scope:${' '.repeat(20000)}`, 'Only saving. No sharing.', 'In scope: saving, which was out of scope before.', 'Out of scope: sharing.'])('leaves scope as written: %s', text => {
        expect(scope(text)).toEqual([{ term: 'In scope / out of scope', text }]);
    });

    it('puts carried questions one a line, each with what follows it', () => {
        const carried = (text: string) => handoffRows([{ term: 'Carried-forward open questions', text }])[0].text;
        expect(carried('Which forms? They matter. Is 20 enough?')).toBe('Which forms? They matter.\n\nIs 20 enough?');
        expect(carried('[NEEDS CLARIFICATION: Which forms?] [NEEDS CLARIFICATION: Is 20 enough?]')).toBe('Which forms?\n\nIs 20 enough?');
        expect(carried('Which forms?\n  Is 20 enough?')).toBe('Which forms?\n\nIs 20 enough?');
        expect(carried('1. Which forms? 2. Is 20 enough?')).toBe('1. Which forms? 2. Is 20 enough?');
        expect(carried('- One?\n- Two?')).toBe('- One?\n- Two?');
        expect(carried('none')).toBe('none');
    });
});
