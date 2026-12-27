import { itPosix } from '../../../tests/posix';
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { parseWorktreeList, listOtherWorktrees, isInOtherCheckout, otherWorktreeTag, projectRootIn } from '../worktrees';
import { resolveWorktreeSpecs } from '../specDirectoryResolver';
import { makeDefaultGitRunner, type GitRunner } from 'speckit-viewer/node/git';
import { tempProjects } from './helpers/projects';

const mockWorkspace = vscode.workspace as jest.Mocked<typeof vscode.workspace>;

function tmp(): string {
    return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wt-')));
}

describe('parseWorktreeList', () => {
    it('reads the branch without refs/heads/, and the folder name when detached', () => {
        const out = 'worktree /repo\0HEAD a\0branch refs/heads/main\0\0worktree /wt/feat\0HEAD b\0branch refs/heads/feat/x\0\0worktree /wt/loose\0HEAD c\0detached\0\0';
        expect(parseWorktreeList(out)).toEqual([
            { path: '/repo', tag: 'main' },
            { path: '/wt/feat', tag: 'feat/x' },
            { path: '/wt/loose', tag: 'loose' },
        ]);
    });

    it('skips bare and prunable entries', () => {
        const out = 'worktree /bare\0bare\0\0worktree /gone\0HEAD a\0branch refs/heads/g\0prunable gitdir file points to non-existent location\0\0';
        expect(parseWorktreeList(out)).toEqual([]);
    });
});

describe('listOtherWorktrees', () => {
    it('leaves out the open folder and folders missing on disk', async () => {
        const root = tmp();
        const other = tmp();
        const git: GitRunner = async (args) => args[0] === 'rev-parse'
            ? `${root}\n`
            : `worktree ${root}\0branch refs/heads/main\0\0worktree ${other}\0branch refs/heads/feat\0\0worktree /no/such/dir\0branch refs/heads/x\0\0`;
        expect(await listOtherWorktrees(root, git)).toEqual([{ path: other, tag: 'feat' }]);
    });

    it('leaves out a worktree that is open as its own project', async () => {
        const projects = tempProjects();
        const [main, open, closed] = ['main', 'open', 'closed'].map(name => projects.make(name, '.specify'));
        projects.open(main, open);
        const git: GitRunner = async (args) => args[0] === 'rev-parse'
            ? `${main}\n`
            : [main, open, closed].map(dir => `worktree ${dir}\0branch refs/heads/${path.basename(dir)}\0\0`).join('');

        expect(await listOtherWorktrees(main, git)).toEqual([{ path: closed, tag: 'closed' }]);
        projects.dispose();
    });

    it('returns no worktrees when git fails or the folder is not a repository', async () => {
        const git: GitRunner = async () => { throw new Error('fatal: not a git repository'); };
        expect(await listOtherWorktrees(tmp(), git)).toEqual([]);
    });

    itPosix('finds a real worktree added with git, at the project subfolder', async () => {
        const repo = tmp();
        const run = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
        run('init', '-q', '-b', 'main');
        run('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
        fs.mkdirSync(path.join(repo, 'app'));
        const wt = path.join(tmp(), 'wt');
        run('worktree', 'add', '-q', '-b', 'feat/one', wt);
        fs.mkdirSync(path.join(wt, 'app'));

        const found = await listOtherWorktrees(path.join(repo, 'app'), makeDefaultGitRunner(5000));

        expect(found).toEqual([{ path: path.join(fs.realpathSync(wt), 'app'), tag: 'feat/one' }]);
    });
});

describe('resolveWorktreeSpecs', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockWorkspace.getConfiguration.mockReturnValue({ get: jest.fn().mockReturnValue(['specs']) } as any);
        (mockWorkspace.fs.stat as jest.Mock).mockReset().mockRejectedValue(new Error('not found'));
        (mockWorkspace.fs.readDirectory as jest.Mock).mockReset().mockImplementation(async (uri: vscode.Uri) =>
            uri.fsPath.endsWith('/specs')
                ? [['700-x', vscode.FileType.Directory]]
                : [['spec.md', vscode.FileType.File]]);
    });

    itPosix('lists a worktree spec with a path relative to the project root and its tag', async () => {
        const specs = await resolveWorktreeSpecs('/repo', [{ path: '/wt/feat', tag: 'feat' }]);
        expect(specs).toEqual([{ name: '700-x', path: '../wt/feat/specs/700-x', worktree: 'feat' }]);
        expect(path.join('/repo', specs[0].path)).toBe('/wt/feat/specs/700-x');
    });

    it('adds nothing when there are no worktrees', async () => {
        expect(await resolveWorktreeSpecs('/repo', [])).toEqual([]);
    });
});

describe('isInOtherCheckout', () => {
    it('reads a spec in the project as its own, one outside or under a nested checkout as another', () => {
        const root = tmp();
        fs.mkdirSync(path.join(root, '.git'));
        fs.mkdirSync(path.join(root, 'specs/700-x'), { recursive: true });
        const nested = path.join(root, '.claude/worktrees/feat');
        fs.mkdirSync(path.join(nested, 'specs/700-x'), { recursive: true });
        fs.writeFileSync(path.join(nested, '.git'), 'gitdir: ../../../.git/worktrees/feat\n');
        const outside = tmp();
        fs.writeFileSync(path.join(outside, '.git'), 'gitdir: x\n');

        expect(isInOtherCheckout(root, path.join(root, 'specs/700-x'))).toBe(false);
        expect(isInOtherCheckout(root, path.join(nested, 'specs/700-x'))).toBe(true);
        expect(isInOtherCheckout(root, path.join(outside, 'specs/700-x'))).toBe(true);
    });
});

describe('projectRootIn', () => {
    it('is the same subfolder of the worktree a spec is in, and the project for its own specs', () => {
        const repo = tmp();
        fs.mkdirSync(path.join(repo, '.git'));
        const project = path.join(repo, 'apps/web');
        fs.mkdirSync(project, { recursive: true });
        const other = tmp();
        fs.writeFileSync(path.join(other, '.git'), 'gitdir: x\n');
        fs.mkdirSync(path.join(other, 'apps/web/specs/700-x'), { recursive: true });

        expect(projectRootIn(project, path.join(project, 'specs/700-x'))).toBe(project);
        expect(projectRootIn(project, path.join(other, 'apps/web/specs/700-x'))).toBe(path.join(other, 'apps/web'));
        fs.mkdirSync(path.join(other, 'apps/api/.specify'), { recursive: true });
        expect(projectRootIn(project, path.join(other, 'apps/api/specs/001-y'))).toBe(path.join(other, 'apps/api'));
    });
});

describe('otherWorktreeTag', () => {
    it('names the branch, the folder when detached or when git fails, and nothing inside the project', async () => {
        const root = tmp();
        fs.mkdirSync(path.join(root, '.git'));
        const other = tmp();
        fs.writeFileSync(path.join(other, '.git'), 'gitdir: x\n');
        const spec = path.join(other, 'specs/700-x');
        const asked: string[] = [];
        const answers = (branch: string): GitRunner => async (_args, cwd) => { asked.push(cwd); return branch; };

        expect(await otherWorktreeTag(root, spec, answers('feat/700-x\n'))).toBe('feat/700-x');
        expect(asked).toEqual([other]);
        expect(await otherWorktreeTag(root, spec, answers(''))).toBe(path.basename(other));
        expect(await otherWorktreeTag(root, spec, async () => { throw new Error('timeout'); })).toBe(path.basename(other));
        expect(await otherWorktreeTag(root, path.join(root, 'specs/700-x'), answers('main'))).toBeUndefined();
    });
});
