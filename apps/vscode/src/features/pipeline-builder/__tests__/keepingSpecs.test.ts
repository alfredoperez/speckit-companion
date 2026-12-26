import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ignoreSpecs, readKeeping } from '../keepingSpecs';

describe('how a project keeps its specs', () => {
    let root: string;
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
    const read = (reconcile = false) => readKeeping(root, ['specs', '.specify/specs', '../x', 'a b'], reconcile);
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
        expect(await read()).toEqual({ way: 'forward', folders: ['specs'], kept: ['specs'], tracked: true, git: true });
        expect((await read(true)).way).toBe('back');
        ignoreSpecs(root, await read());
        expect(ignored()).toBe('dist\n\n# Specs stay on this machine\n/specs/\n');
        expect(await read(true)).toMatchObject({ way: 'constitution', kept: [], tracked: true });
        expect(fs.existsSync(path.join(root, 'specs', '001-a', 'spec.md'))).toBe(true);
    });

    it('is forward with no git, and leaves a linked ignore file alone', async () => {
        expect(await read()).toMatchObject({ way: 'forward', git: false, tracked: false });
        fs.writeFileSync(path.join(root, 'elsewhere'), 'x');
        fs.symlinkSync(path.join(root, 'elsewhere'), path.join(root, '.gitignore'));
        expect(() => ignoreSpecs(root, { way: 'forward', folders: ['specs'], kept: ['specs'], tracked: false, git: true })).toThrow('plain file');
        expect(ignored()).toBe('x');
    });
});
