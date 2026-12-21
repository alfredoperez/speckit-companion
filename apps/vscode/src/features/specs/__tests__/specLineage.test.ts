import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { buildLineage, earlierDecisions, indexSpecs, resolveSpecLink } from '../specLineage';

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

    describe('buildLineage', () => {
        it('lists every newer spec that replaces or extends the older one', () => {
            const index = indexSpecs(root, specs);
            const lineage = buildLineage(index, [
                { spec: specs[0], name: 'Old', ctx: {} },
                { spec: specs[1], name: 'New', ctx: { supersedes: 'specs/100-old' } },
                { spec: specs[2], name: 'Newer', ctx: { supersedes: '100-old', extends: 'specs/200-new' } },
            ]);
            expect(lineage.get('specs/100-old')).toEqual({
                replacedBy: [{ folder: 'specs/200-new', name: 'New' }, { folder: 'specs/300-newer', name: 'Newer' }],
                extendedBy: [],
            });
            expect(lineage.get('specs/200-new')).toEqual({
                replacedBy: [],
                extendedBy: [{ folder: 'specs/300-newer', name: 'Newer' }],
            });
        });

        it('adds nothing for a spec that links to itself', () => {
            const index = indexSpecs(root, specs);
            const lineage = buildLineage(index, [{ spec: specs[0], name: 'Old', ctx: { extends: 'specs/100-old' } }]);
            expect(lineage.size).toBe(0);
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
