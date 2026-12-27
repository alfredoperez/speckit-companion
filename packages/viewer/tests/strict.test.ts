import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

// A strict consumer (Factory) compiles with unchecked index access forbidden; the package must too.
const pkg = join(__dirname, '..');
const tsc = join(__dirname, '../../../node_modules/typescript/bin/tsc');

describe.each(['tsconfig.json', 'tsconfig.view.json', 'tsconfig.node.json'])('%s', (config) => {
    it('forbids unchecked index access and type-checks with zero errors', () => {
        expect(readFileSync(join(pkg, config), 'utf8')).toMatch(/"noUncheckedIndexedAccess":\s*true/);
        expect(() => execFileSync(process.execPath, [tsc, '--noEmit', '-p', join(pkg, config)], { encoding: 'utf8' })).not.toThrow();
    }, 120_000);
});

it('lets a consumer that forbids untyped type imports read the core and the contract', () => {
    const flags = ['--verbatimModuleSyntax', '--module', 'esnext', '--moduleResolution', 'bundler'];
    expect(() => execFileSync(process.execPath, [tsc, '--noEmit', '-p', join(pkg, 'tsconfig.json'), ...flags], { encoding: 'utf8' })).not.toThrow();
}, 120_000);
