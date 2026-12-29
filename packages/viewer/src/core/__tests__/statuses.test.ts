import { formatStatusLabel } from '../statuses';

describe('the words for a status, on the page and in the sidebar', () => {
    it.each([
        ['draft', 'Draft'],
        ['specifying', 'Specifying'],
        ['specified', 'Specified'],
        ['planning', 'Planning'],
        ['planned', 'Planned'],
        ['tasking', 'Creating Tasks'],
        ['ready-to-implement', 'Tasks Created'],
        ['implementing', 'Implementing'],
        ['implemented', 'Implemented'],
        ['completed', 'Completed'],
        ['archived', 'Archived'],
        ['half-baked-thing', 'Half Baked Thing'],
        ['constructor', 'Constructor'],
    ])('maps %s to "%s"', (status, label) => {
        expect(formatStatusLabel(status)).toBe(label);
    });
});
