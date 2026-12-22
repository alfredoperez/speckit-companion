import { linksOf } from '../specLineage';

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
});
