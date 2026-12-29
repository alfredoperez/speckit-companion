import { documentStateLabel } from '../specStatusLabel';

describe('documentStateLabel', () => {
    it.each([
        ['complete', 'Complete'],
        ['in-progress', 'In Progress'],
        ['pending', 'Not Started'],
        ['missing', 'Not Created'],
    ] as const)('maps %s to "%s"', (state, label) => {
        expect(documentStateLabel(state)).toBe(label);
    });
});
