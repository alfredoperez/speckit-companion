import { isRoadmapParent, linksOf } from '../specLineage';

const locate = (folder: string) => folder.replace(/^\.\//, '').replace(/\/+$/, '');
const spec = (name: string, record: Record<string, unknown> | null) => ({ name, path: `specs/${name}`, record });

describe('linksOf', () => {
    const specs = [
        spec('001-queue', { specName: 'offline queue', status: 'completed', decisions: ['Keep it in the browser'] }),
        spec('002-sync', { specName: 'sync', status: 'planned', extends: './specs/001-queue/' }),
        spec('003-retry', { specName: 'retry', status: 'draft', supersedes: '002-sync' }),
        spec('004-alone', null),
    ];

    it('holds the specs before and after the open one, and the decisions of the one it extends', () => {
        const links = linksOf('specs/002-sync', specs, locate);
        expect(links?.specChain?.open).toBe('specs/002-sync');
        expect(links?.specChain?.specs.map(s => [s.folder, s.name, s.isSpec]).sort()).toEqual([
            ['specs/001-queue', 'Offline Queue', true],
            ['specs/002-sync', 'Sync', true],
            ['specs/003-retry', 'Retry', true],
        ]);
        expect(links?.earlierDecisions).toMatchObject([{ folder: 'specs/001-queue', name: 'Offline Queue', relation: 'extends', decisions: [{ decision: 'Keep it in the browser' }] }]);
    });

    it('finds the open spec by any spelling of its folder, and is null for one it does not hold', () => {
        expect(linksOf('./specs/002-sync/', specs, locate)).toEqual(linksOf('specs/002-sync', specs, locate));
        expect(linksOf('specs/999-gone', specs, locate)).toBeNull();
    });

    it('is empty for a spec nothing links to', () => {
        expect(linksOf('specs/004-alone', specs, locate)).toEqual({});
    });

    it('survives a record whose fields are not text', () => {
        const odd = [spec('001-a', { specName: 7, status: {}, extends: ['x'], decisions: 4 }), spec('002-b', { extends: '001-a' })];
        expect(linksOf('specs/002-b', odd, locate)).toEqual({
            specChain: { open: 'specs/002-b', specs: [{ folder: 'specs/002-b', name: 'B', isSpec: true, extends: 'specs/001-a' }, { folder: 'specs/001-a', name: 'A', isSpec: true }] },
        });
    });

    it('holds a change and its slices in build order, on the parent and on each slice', () => {
        const split = [
            spec('010-checkout', { specName: 'checkout', status: 'draft' }),
            spec('012-refund', { specName: 'refund', status: 'draft', parent: '010-checkout' }),
            spec('011-pay', { specName: 'pay', status: 'completed', parent: '010-checkout' }),
            spec('013-alone', {}),
        ];
        const slices = (open: string) => linksOf(`specs/${open}`, split, locate)?.roadmap;
        expect(slices('010-checkout')).toMatchObject({ open: 'specs/010-checkout', parent: { name: 'Checkout' }, slices: [{ name: 'Pay' }, { name: 'Refund' }] });
        expect(slices('012-refund')).toMatchObject({ open: 'specs/012-refund', parent: { folder: 'specs/010-checkout' } });
        expect(slices('013-alone')).toBeUndefined();
        const twins = ['a', 'b'].flatMap(app => [
            { name: '001-checkout', path: `${app}/specs/001-checkout`, record: {} },
            { name: '002-pay', path: `${app}/specs/002-pay`, record: { parent: '001-checkout' } },
        ]);
        expect(linksOf('b/specs/002-pay', twins, locate)?.roadmap).toMatchObject({ parent: { folder: 'b/specs/001-checkout' }, slices: [{ folder: 'b/specs/002-pay' }] });
        const loop = [spec('001-a', { parent: '002-b' }), spec('002-b', { parent: '001-a' })];
        expect(linksOf('specs/001-a', loop, locate)?.roadmap).toBeUndefined();
    });
});

describe('isRoadmapParent', () => {
    it('is true for a spec split into slices, and false for one a person kept whole', () => {
        expect(isRoadmapParent({ decisions: [{ decision: 'A, go', id: 'roadmap', by: 'you', why: 'Split into: 011-pay, 012-refund' }] })).toBe(true);
        expect(isRoadmapParent({ decisions: [{ decision: 'Keep one spec', id: 'roadmap', by: 'you' }] })).toBe(false);
        expect(isRoadmapParent({})).toBe(false);
    });
});
