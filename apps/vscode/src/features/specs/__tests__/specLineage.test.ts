import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { buildChainNodes, chainOf, earlierDecisions, indexSpecs, invalidateLineage, lineageFor, resolveSpecLink } from '../specLineage';

jest.mock('../../../core/specDirectoryResolver', () => ({ resolveSpecDirectories: jest.fn() }));
import { resolveSpecDirectories } from '../../../core/specDirectoryResolver';

describe('specLineage', () => {
    let root: string;
    let outside: string;
    const specs = [
        { name: '100-old', path: 'specs/100-old' },
        { name: '200-new', path: 'specs/200-new' },
        { name: '300-newer', path: 'specs/300-newer' },
    ];

    beforeAll(() => {
        root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-')));
        outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-out-')));
        for (const spec of specs) fs.mkdirSync(path.join(root, spec.path), { recursive: true });
        fs.mkdirSync(path.join(root, 'notes'));
        fs.symlinkSync(outside, path.join(root, 'specs', 'escape'));
    });

    afterAll(() => {
        fs.rmSync(root, { recursive: true, force: true });
        fs.rmSync(outside, { recursive: true, force: true });
    });

    describe('resolveSpecLink', () => {
        it.each(['specs/100-old', './specs/100-old/', '100-old'])('resolves %s to the spec', value => {
            expect(resolveSpecLink(indexSpecs(root, specs), value)?.path).toBe('specs/100-old');
        });

        it.each(['specs/999-gone', '../outside', 'specs/escape', 'notes', 'https://x.dev/a', '', undefined, 42])(
            'does not resolve %s',
            value => {
                expect(resolveSpecLink(indexSpecs(root, specs), value)).toBeUndefined();
            },
        );

        it('resolves the absolute folder the viewer opened', () => {
            expect(resolveSpecLink(indexSpecs(root, specs), path.join(root, 'specs/100-old'))?.path).toBe('specs/100-old');
        });

        it('does not resolve a folder name two specs share', () => {
            const twins = [...specs, { name: '100-old', path: 'other/100-old' }];
            fs.mkdirSync(path.join(root, 'other/100-old'), { recursive: true });
            expect(resolveSpecLink(indexSpecs(root, twins), '100-old')).toBeUndefined();
        });
    });

    describe('chainOf', () => {
        const chain = (open: string, ...ctxs: Array<Record<string, string> | null>) =>
            chainOf(buildChainNodes(indexSpecs(root, specs), ctxs.map((ctx, i) => ({ spec: specs[i], name: `Spec ${i}`, ctx }))), open);

        it('holds every spec joined to the open one, through others and in both directions', () => {
            const found = chain('specs/200-new', { status: 'completed' }, { extends: '100-old', status: 'planned' }, { supersedes: 'specs/200-new/' });
            expect(found?.open).toBe('specs/200-new');
            expect(found?.specs).toEqual(expect.arrayContaining([
                { folder: 'specs/100-old', name: 'Spec 0', isSpec: true, status: 'completed', extends: undefined, supersedes: undefined },
                { folder: 'specs/200-new', name: 'Spec 1', isSpec: true, status: 'planned', extends: 'specs/100-old', supersedes: undefined },
                { folder: 'specs/300-newer', name: 'Spec 2', isSpec: true, status: undefined, extends: undefined, supersedes: 'specs/200-new' },
            ]));
            expect(found?.specs).toHaveLength(3);
        });

        it('is absent for a spec nothing links to, or one that only names itself', () => {
            expect(chain('specs/100-old', {}, { extends: 'specs/300-newer' }, {})).toBeUndefined();
            expect(chain('specs/100-old', { extends: 'specs/100-old' })).toBeUndefined();
        });

        it('keeps a folder outside the project once, as the text that was recorded', () => {
            const found = chain('specs/100-old', { extends: '../gone/001-a' }, { supersedes: '../gone/001-a/' });
            expect(found?.specs).toHaveLength(3);
            expect(found?.specs).toContainEqual({ folder: '../gone/001-a', name: '../gone/001-a' });
        });

        it('shows the rest when one record cannot be read', async () => {
            const project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-broken-')));
            const write = (folder: string, text: string) => {
                fs.mkdirSync(path.join(project, 'specs', folder), { recursive: true });
                fs.writeFileSync(path.join(project, 'specs', folder, '.spec-context.json'), text);
            };
            write('001-a', '{ not json');
            write('002-b', JSON.stringify({ specName: 'B', status: 'planned', extends: '001-a' }));
            write('003-c', JSON.stringify({ specName: 'C', status: 'planned', extends: 'specs/002-b' }));
            invalidateLineage();
            (resolveSpecDirectories as jest.Mock).mockResolvedValue(['001-a', '002-b', '003-c'].map(name => ({ name, path: `specs/${name}` })));
            try {
                const found = chainOf((await lineageFor(project)).nodes, 'specs/003-c');
                expect(found?.specs.map(s => `${s.folder} ${s.status}`).sort()).toEqual(['specs/001-a undefined', 'specs/002-b planned', 'specs/003-c planned']);
            } finally {
                invalidateLineage();
                fs.rmSync(project, { recursive: true, force: true });
            }
        });
    });

    describe('earlierDecisions', () => {
        const record = (folder: string, ctx: unknown) =>
            fs.writeFileSync(path.join(root, folder, '.spec-context.json'), typeof ctx === 'string' ? ctx : JSON.stringify(ctx));
        const read = (ctx: { extends?: string; supersedes?: string }) =>
            earlierDecisions(indexSpecs(root, specs), path.join(root, 'specs/300-newer'), ctx);
        const ten = Array.from({ length: 10 }, (_, i) => ({ decision: `Choice ${i + 1}`, why: 'w', rejected: 'r' }));

        beforeEach(() => {
            record('specs/100-old', { specName: 'Old filters', decisions: ten });
            record('specs/200-new', { decisions: ['Kept as text'] });
        });

        it('reads every decision of both linked specs, under their names', () => {
            const out = read({ extends: 'specs/100-old', supersedes: '200-new' });
            expect(out.map(e => [e.folder, e.relation, e.decisions.length])).toEqual([
                ['specs/100-old', 'extends', 10],
                ['specs/200-new', 'supersedes', 1],
            ]);
            expect(out[0].name).toBe('Old Filters');
            expect(out[0].decisions[0]).toMatchObject({ decision: 'Choice 1', why: 'w', rejected: 'r' });
        });

        it('leaves the earlier record as it was', () => {
            const file = path.join(root, 'specs/100-old/.spec-context.json');
            const before = fs.readFileSync(file);
            read({ extends: 'specs/100-old' });
            expect(fs.readFileSync(file).equals(before)).toBe(true);
        });

        it('lists a spec once when it is both extended and replaced', () => {
            expect(read({ extends: 'specs/100-old', supersedes: '100-old' })).toHaveLength(1);
        });

        it.each([{}, { extends: 'specs/300-newer' }, { extends: 'specs/999-gone' }, { extends: '../outside' }])('is empty for %j', ctx => {
            record('specs/300-newer', { decisions: ten });
            expect(read(ctx)).toEqual([]);
        });

        it.each(['{ broken', { decisions: [] }, { specName: 'No decisions' }])('is empty when the earlier record is %j', ctx => {
            record('specs/100-old', ctx);
            expect(read({ extends: 'specs/100-old' })).toEqual([]);
        });
    });
});
