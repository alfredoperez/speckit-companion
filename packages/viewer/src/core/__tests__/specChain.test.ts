import type { SpecChain, SpecChainNode } from '../../contract/viewerState';
import { layoutSpecChain, recordChain, type ChainItem } from '../specChain';

type Links = Partial<Pick<SpecChainNode, 'extends' | 'supersedes'>>;
const spec = (folder: string, links: Links = {}, rest: Partial<SpecChainNode> = {}): SpecChainNode =>
    ({ folder, name: `Spec ${folder}`, isSpec: true, status: 'completed', ...links, ...rest });
const chain = (open: string, ...specs: SpecChainNode[]): SpecChain => ({ open, specs });

/** Each item in a line: a spec by folder and link words, a fold by its text and the folders in it. */
const read = (items: ChainItem[]) => items.map(item => item.kind === 'fold'
    ? `[${item.text}: ${item.rows.map(r => r.spec.folder).join(' ')}]`
    : [item.spec.folder, item.links].filter(Boolean).join(' | '));
const row = (items: ChainItem[], folder: string) => {
    const found = items.find(i => i.kind === 'spec' && i.spec.folder === folder);
    if (found?.kind !== 'spec') throw new Error(`no row for ${folder}`);
    return found;
};

const nine = (open: string) => chain(open,
    spec('009-banner', { extends: '004-outbox' }),
    spec('001-queue'),
    spec('002-follows', { extends: '001-queue' }),
    spec('003-comments', { extends: '001-queue' }),
    spec('004-outbox', { supersedes: '001-queue' }),
    spec('005-retry', { extends: '004-outbox' }),
    spec('006-drafts', { extends: '004-outbox' }),
    spec('007-autosave', { extends: '006-drafts' }),
    spec('008-history', { supersedes: '007-autosave' }),
);
const line = (open: number, length: number) => chain(String(open), ...Array.from({ length }, (_, i) =>
    spec(String(i + 1), i ? { extends: String(i) } : {})));

describe('layoutSpecChain', () => {
    it('lists two linked specs oldest first, whichever is open', () => {
        const specs = [spec('002-b', { extends: '001-a' }), spec('001-a')];
        expect(read(layoutSpecChain(chain('002-b', ...specs)))).toEqual(['001-a', '002-b | Extends 001']);
        expect(read(layoutSpecChain(chain('001-a', ...specs)))).toEqual(['001-a', '002-b | Extends 001']);
    });

    it('follows the path through the open spec and folds the side branches', () => {
        expect(read(layoutSpecChain(nine('006-drafts')))).toEqual([
            '001-queue',
            '[2 more specs extend 001: 002-follows 003-comments]',
            '004-outbox | Replaces 001',
            '[2 more specs extend 004: 005-retry 009-banner]',
            '006-drafts | Extends 004',
            '007-autosave | Extends 006',
            '008-history | Replaces 007',
        ]);
    });

    it('marks replaced specs and the kind of line on each side of a row', () => {
        const items = layoutSpecChain(nine('006-drafts'));
        expect(row(items, '001-queue')).toMatchObject({ replaced: true, above: undefined, below: 'replaces', number: '001' });
        expect(row(items, '004-outbox')).toMatchObject({ replaced: false, above: 'replaces', below: 'extends' });
        expect(items.filter(i => i.kind === 'fold').map(f => f.line)).toEqual(['replaces', 'extends']);
    });

    it('goes forward to the replacement, otherwise to the newest extender', () => {
        expect(read(layoutSpecChain(nine('001-queue')))).toEqual([
            '001-queue',
            '[2 more specs extend 001: 002-follows 003-comments]',
            '004-outbox | Replaces 001',
            '[4 more specs branch from 004: 005-retry 006-drafts 007-autosave 008-history]',
            '009-banner | Extends 004',
        ]);
    });

    it('orders by number, not by text', () => {
        const items = layoutSpecChain(chain('1-a', spec('1-a'), spec('10-c', { extends: '1-a' }), spec('9-b', { extends: '1-a' })));
        expect(read(items)).toEqual(['1-a', '[1 more spec extends 1: 9-b]', '10-c | Extends 1']);
    });

    it('follows the replaced spec and folds the extended one', () => {
        const specs = [spec('001-a'), spec('002-b'), spec('004-d', { supersedes: '001-a', extends: '002-b' })];
        expect(read(layoutSpecChain(chain('004-d', ...specs)))).toEqual([
            '001-a', '[004 also extends 1 earlier spec: 002-b]', '004-d | Replaces 001',
        ]);
    });

    it('says what a fold holds when it is more than direct links', () => {
        const specs = [spec('001-a'), spec('002-b', { extends: '003-c' }), spec('003-c'), spec('004-d', { supersedes: '001-a', extends: '002-b' })];
        expect(read(layoutSpecChain(chain('004-d', ...specs)))[1]).toBe('[004 also extends 002 and its 1 linked spec: 002-b 003-c]');
    });

    it('names a replaced spec the forward path did not come from', () => {
        const specs = [spec('001-a'), spec('002-b'), spec('003-c', { extends: '001-a', supersedes: '002-b' })];
        expect(read(layoutSpecChain(chain('001-a', ...specs)))).toEqual([
            '001-a', '[003 also replaces 1 earlier spec: 002-b]', '003-c | Extends 001',
        ]);
    });

    it('keeps a path of seven whole', () => {
        expect(layoutSpecChain(line(4, 7))).toHaveLength(7);
    });

    it('folds the gaps of a longer path, keeping both ends and two on each side of the open spec', () => {
        const items = layoutSpecChain(line(7, 12));
        expect(read(items)).toEqual([
            '1', '[3 specs in between: 2 3 4]',
            '5 | Extends 4', '6 | Extends 5', '7 | Extends 6', '8 | Extends 7', '9 | Extends 8',
            '[2 specs in between: 10 11]', '12 | Extends 11',
        ]);
        expect(items[1]).toMatchObject({ line: 'gap' });
    });

    it('shows a gap of one as a row, and keeps the branches of a folded spec in the gap', () => {
        expect(read(layoutSpecChain(line(5, 8))).slice(0, 3)).toEqual(['1', '2 | Extends 1', '3 | Extends 2']);
        const long = line(7, 12);
        long.specs.push(spec('20', { extends: '3' }));
        expect(read(layoutSpecChain(long))[1]).toBe('[4 specs in between: 2 3 20 4]');
    });

    it('draws each spec once when links form a loop', () => {
        const specs = [spec('001-a', { extends: '002-b' }), spec('002-b', { extends: '001-a' })];
        expect(read(layoutSpecChain(chain('002-b', ...specs)))).toEqual(['001-a | Extends 002', '002-b | Extends 001']);
        const three = [spec('1', { extends: '3' }), spec('2', { extends: '1' }), spec('3', { extends: '2' })];
        expect(layoutSpecChain(chain('2', ...three))).toHaveLength(3);
    });

    it('says both links to one spec, and draws the line as replaces', () => {
        const items = layoutSpecChain(chain('2', spec('1'), spec('2', { extends: '1', supersedes: '1' })));
        expect(read(items)).toEqual(['1', '2 | Replaces 1, extends 1']);
        expect(row(items, '2').above).toBe('replaces');
    });

    it('keeps a name as written in the link words', () => {
        const items = layoutSpecChain(chain('b', spec('a', {}, { name: 'Export, Edit' }), spec('b', { extends: 'a', supersedes: 'a' })));
        expect(row(items, 'b').links).toBe('Replaces Export, Edit, extends Export, Edit');
    });

    it('shows a folder that is not a spec here with no number, and still links to it by number', () => {
        const outside = spec('specs/014-reading', {}, { name: 'specs/014-reading', isSpec: undefined, status: undefined });
        const items = layoutSpecChain(chain('specs/015-search', outside, spec('specs/015-search', { extends: 'specs/014-reading' })));
        expect(row(items, 'specs/014-reading').number).toBeUndefined();
        expect(row(items, 'specs/015-search').links).toBe('Extends 014');
    });

    it.each(['offline', '20260319-143022-offline', '3d-viewer'])('links to %s by name', folder => {
        const items = layoutSpecChain(chain('b', spec(folder, {}, { name: 'Offline' }), spec('b', { extends: folder })));
        expect(row(items, folder).number).toBeUndefined();
        expect(row(items, 'b').links).toBe('Extends Offline');
    });

    it('puts an unnumbered folder after the numbered ones, even when its name starts with a digit', () => {
        const items = layoutSpecChain(chain('001-a', spec('001-a'), spec('3d-viewer', { extends: '001-a' }), spec('010-search', { extends: '001-a' })));
        expect(read(items)).toEqual(['001-a', '[1 more spec extends 001: 010-search]', '3d-viewer | Extends 001']);
    });

    it('keeps the kind of link on the rows inside a fold', () => {
        const items = layoutSpecChain(nine('009-banner'));
        const folded = items.flatMap(i => (i.kind === 'fold' ? i.rows : []));
        expect(folded.find(r => r.spec.folder === '008-history')?.above).toBe('replaces');
        expect(folded.find(r => r.spec.folder === '005-retry')?.above).toBe('extends');
    });

    it('places every spec exactly once and gives every fold a line, whatever the links', () => {
        let seed = 7;
        const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
        for (let round = 0; round < 500; round++) {
            const folders = Array.from({ length: 2 + random(12) }, (_, i) => `${i + 1}-s`);
            const link = (self: string) => { const to = folders[random(folders.length)]; return random(3) && to !== self ? to : undefined; };
            const specs = folders.map(f => spec(f, { extends: link(f), supersedes: link(f) }));
            const joined = new Set([folders[random(folders.length)]!]);
            for (const f of joined) for (const s of specs) {
                if (s.folder === f) [s.extends, s.supersedes].forEach(to => to && joined.add(to));
                else if (s.extends === f || s.supersedes === f) joined.add(s.folder);
            }
            const items = layoutSpecChain(chain([...joined][0]!, ...specs.filter(s => joined.has(s.folder))));
            expect(items.flatMap(i => (i.kind === 'fold' ? i.rows : [i])).map(r => r.spec.folder).sort()).toEqual([...joined].sort());
            expect(items.filter(i => i.kind === 'fold' && !i.line)).toEqual([]);
        }
    });
});

describe('recordChain', () => {
    it('is absent when the record links to nothing', () => {
        expect(recordChain({ specName: 'A' })).toBeUndefined();
    });

    it('holds the links of one record as folders nobody checked', () => {
        const items = layoutSpecChain(recordChain({ specName: 'Search', status: 'planned', extends: 'specs/014-reading' })!);
        expect(read(items)).toEqual(['specs/014-reading', 'Extends 014']);
        expect(row(items, 'specs/014-reading').spec.isSpec).toBeUndefined();
    });

    it('keeps one entry when both links name the same folder', () => {
        expect(recordChain({ extends: ' specs/1-a/', supersedes: 'specs/1-a' })?.specs).toHaveLength(2);
    });
});
