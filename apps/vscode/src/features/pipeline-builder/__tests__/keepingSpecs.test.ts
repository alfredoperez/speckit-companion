import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ignoreSpecs, readKeeping } from '../keepingSpecs';

describe('how a project keeps its specs', () => {
    let root: string;
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
    const read = (reconcile = false) => readKeeping(root, ['./specs', 'specs/*', '.specify/specs'], reconcile);
    const ignored = () => fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'keeping-'));
        fs.mkdirSync(path.join(root, 'specs', '001-a'), { recursive: true });
        fs.writeFileSync(path.join(root, 'specs', '001-a', 'spec.md'), 'a');
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    it('is forward, or back with reconcile, until git ignores the folder, committed specs or not', async () => {
        git('init', '-q');
        git('add', 'specs');
        fs.writeFileSync(path.join(root, '.gitignore'), 'dist');
        expect(await read()).toEqual({ way: 'forward', kept: ['specs'], ignored: [], tracked: ['specs'], unread: [], git: true });
        expect((await read(true)).way).toBe('back');
        ignoreSpecs(root, (await read()).kept);
        expect(ignored()).toBe('dist\n\n# Specs stay on this machine\n/specs/\n');
        expect(await read(true)).toMatchObject({ way: 'constitution', kept: [], ignored: ['specs'], tracked: ['specs'] });
        fs.mkdirSync(path.join(root, 'docs', 'specs'), { recursive: true });
        expect(await readKeeping(root, ['specs', 'docs/specs'], false))
            .toMatchObject({ way: 'forward', kept: ['docs/specs'], ignored: ['specs'] });
        const wider = await readKeeping(root, ['specs', 'apps/*/specs', '../x', '.'], false);
        expect(wider).toMatchObject({ way: 'forward', unread: ['apps/*/specs', '../x', '.'] });
        expect(fs.existsSync(path.join(root, 'specs', '001-a', 'spec.md'))).toBe(true);
    });

    it('is forward with no git, and leaves a linked ignore file alone', async () => {
        expect(await read()).toMatchObject({ way: 'forward', git: false, tracked: [] });
        fs.writeFileSync(path.join(root, 'elsewhere'), 'x');
        fs.symlinkSync(path.join(root, 'elsewhere'), path.join(root, '.gitignore'));
        expect(() => ignoreSpecs(root, ['specs'])).toThrow('plain file');
        expect(ignored()).toBe('x');
    });
});
