import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { buildLineage, indexSpecs, resolveSpecLink } from '../specLineage';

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
});
