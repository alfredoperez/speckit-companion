import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { isNewer, readCatalog, worksWith } from '../specCatalogs';

let root: string;
const answer = (byUrl: (url: string) => object | null) => jest.spyOn(globalThis, 'fetch').mockImplementation(async url => {
    const body = byUrl(String(url));
    return { ok: body !== null, status: body ? 200 : 503, url: String(url), text: async () => JSON.stringify(body) } as Response;
});
const read = (again = false) => readCatalog(root, 'preset', path.join(root, 'cache'), again);
const community = (url: string) => url.includes('community');

beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogs-')); });
afterEach(() => { jest.restoreAllMocks(); fs.rmSync(root, { recursive: true, force: true }); });

describe('what the catalogs offer', () => {
    it('adds by name only from a catalog that allows it, and drops an id no command may carry', async () => {
        answer(url => ({ presets: community(url)
            ? { lean: { name: 'Copycat' }, pirate: { name: '<b>Pirate</b>', repository: 'javascript:alert(1)' } }
            : { lean: { name: 'Lean' }, 'x; rm': { name: 'Bad' } } }));
        const { available, listed, failed } = await read();
        expect(available.map(item => item.name)).toEqual(['Lean']);
        expect(listed.map(item => item.id)).toEqual(['pirate']);
        expect(listed[0].repository).toBeUndefined();
        expect(failed).toBe(false);
    });

    it('says when a catalog is out of reach, and keeps what the other holds', async () => {
        answer(url => (community(url) ? null : { presets: { lean: { name: 'Lean' } } }));
        expect(await read()).toMatchObject({ failed: true, available: [{ id: 'lean' }], listed: [] });
    });

    it('offers nothing after a catalog it could not read, which may list the id first', async () => {
        fs.mkdirSync(path.join(root, '.specify'));
        fs.writeFileSync(path.join(root, '.specify/preset-catalogs.yml'), [
            'catalogs:', '  - { url: "https://a.test/c.json", install_allowed: false }',
            '  - { url: "https://b.test/c.json", install_allowed: true }', ''].join('\n'));
        answer(url => (url.includes('a.test') ? null : { presets: { lean: {} } }));
        expect(await read()).toMatchObject({ available: [], listed: [{ id: 'lean' }] });
    });

    it.each([
        ['a path in the project', () => 'team/bundles.json'],
        ['a full path', () => path.join(root, 'team/bundles.json')],
        ['a file address', () => pathToFileURL(path.join(root, 'team/bundles.json')).href],
        ['a file address with one slash', () => pathToFileURL(path.join(root, 'team/bundles.json')).href.replace('file://', 'file:')],
    ])('reads a bundle catalog kept in a file, from %s, so what follows it can be added', async (_name, url) => {
        fs.mkdirSync(path.join(root, '.specify'));
        fs.mkdirSync(path.join(root, 'team'));
        fs.writeFileSync(path.join(root, 'team/bundles.json'), JSON.stringify({ bundles: { house: { name: 'House' } } }));
        fs.writeFileSync(path.join(root, '.specify/bundle-catalogs.yml'),
            `schema_version: "1.0"\ncatalogs:\n  - { id: team, url: ${JSON.stringify(url())}, priority: 0, install_policy: install-allowed }\n`);
        answer(where => ({ bundles: community(where) ? {} : { lean: { name: 'Lean' } } }));
        const { available, failed } = await readCatalog(root, 'bundle', path.join(root, 'cache'));
        expect({ names: available.map(item => item.name), failed }).toEqual({ names: ['House', 'Lean'], failed: false });
    });

    it('keeps its copy outside the project, and reads past it on Retry', async () => {
        const fetched = answer(() => ({ presets: {} }));
        await read();
        await read();
        expect(fetched).toHaveBeenCalledTimes(2);
        await read(true);
        expect(fetched).toHaveBeenCalledTimes(4);
        expect(fs.existsSync(path.join(root, '.specify'))).toBe(false);
    });
});

describe('the bundle catalogs', () => {
    const bundles = () => readCatalog(root, 'bundle', path.join(root, 'cache'));

    it('says what a bundle adds, from its own manifest', async () => {
        jest.spyOn(globalThis, 'fetch').mockImplementation(async url => ({
            ok: true, url: String(url), text: async () => (String(url).endsWith('.yml')
                ? 'provides:\n  extensions: [{ id: bug, version: "1.0.2" }]\n  workflows: [{ id: bugfix, version: "1.0.1" }]\n'
                : JSON.stringify({ bundles: String(url).includes('community') ? {} : { bugfix: { download_url: 'https://a.test/bundle.yml' } } })),
        }) as Response);
        expect((await bundles()).available[0].details).toEqual([{ label: 'Brings', value: 'extension bug 1.0.2, workflow bugfix 1.0.1' }]);
    });

    it("adds a project's catalog to the built-in ones, and reads one with no policy as listed only", async () => {
        fs.mkdirSync(path.join(root, '.specify'));
        fs.writeFileSync(path.join(root, '.specify/bundle-catalogs.yml'), [
            'catalogs:', '  - { id: team, url: "https://team.test/c.json", priority: 5, install_policy: install-allowed }',
            '  - { id: other, url: "https://other.test/c.json", priority: 6 }', ''].join('\n'));
        answer(url => ({ bundles: url.includes('team.test') ? { ours: {} } : url.includes('other.test') ? { theirs: {} } : {} }));
        const { available, listed } = await bundles();
        expect([available.map(item => item.id), listed.map(item => item.id)]).toEqual([['ours'], ['theirs']]);
    });
});

it('compares versions by number', () => {
    expect(isNewer('1.10.0', '1.9.3')).toBe(true);
    expect(isNewer('1.0', '1.0.0')).toBe(false);
    expect(isNewer('main', '1.0.0')).toBe(false);
});

it('knows which Spec Kit an entry works with, and says no when unsure', () => {
    expect(worksWith('>=1.2.5.dev0,<2', '1.5.2.dev0')).toBe(true);
    expect(worksWith('>=1.5.2', '1.5.2.dev0')).toBe(false);
    expect(worksWith('>=1.0', '')).toBe(false);
    expect(worksWith('~=1.0', '1.5.2')).toBe(false);
});
