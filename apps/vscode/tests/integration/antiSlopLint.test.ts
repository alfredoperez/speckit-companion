import { itPosix } from '../../src/core/__tests__/helpers/posix';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const repoRoot = path.join(__dirname, '..', '..', '..', '..');
const oxlint = path.join(repoRoot, 'node_modules', '.bin', 'oxlint');

function lint(...args: string[]) {
    return spawnSync(oxlint, ['-c', path.join(repoRoot, '.oxlintrc.json'), ...args], {
        cwd: repoRoot,
        encoding: 'utf8',
    });
}

describe('the anti-slop lint', () => {
    let dir: string;

    beforeAll(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anti-slop-'));
    });

    afterAll(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    itPosix('passes on the repository as it stands', () => {
        const run = lint('apps', 'packages');
        expect(run.stdout + run.stderr).not.toContain('anti-slop(');
        expect(run.status).toBe(0);
    }, 120000);

    itPosix('fails on a chained type assertion and names the rule', () => {
        const file = path.join(dir, 'chained.ts');
        fs.writeFileSync(file, 'const raw: object = {};\nexport const n = raw as unknown as number;\n');
        const run = lint(file);
        expect(run.status).not.toBe(0);
        expect(run.stdout).toContain('anti-slop(no-chained-type-assertions)');
    }, 60000);

    itPosix.each([
        ['no-reflect-apply', 'export const r = Reflect.apply(Math.max, undefined, [1, 2]);\n'],
        ['no-reflect-get', 'export const g = Reflect.get({ a: 1 }, "a");\n'],
        ['no-reduce-accumulator-copy', 'export const r = [1, 2].reduce((acc: number[], x) => acc.concat(x), []);\n'],
    ])('fails on %s', (rule, source) => {
        const file = path.join(dir, `${rule}.ts`);
        fs.writeFileSync(file, source);
        const run = lint(file);
        expect(run.status).not.toBe(0);
        expect(run.stdout).toContain(`anti-slop(${rule})`);
    }, 60000);
});
