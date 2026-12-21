// `npm run test:all`: runs every suite even when one fails, then exits non-zero naming the ones that failed.
import { spawnSync } from 'node:child_process';

const SUITES = {
    jest: 'npm test',
    tooling: 'npm run test:tooling',
    canvas: 'npm run test:canvas',
    python: 'npm run test:py',
};

const failed = Object.entries(SUITES)
    .filter(([, cmd]) => spawnSync(cmd, { shell: true, stdio: 'inherit' }).status !== 0)
    .map(([name]) => name);

if (failed.length > 0) {
    console.error(`\ntest:all FAILED: ${failed.join(', ')}`);
    process.exit(1);
}
console.log(`\ntest:all passed: ${Object.keys(SUITES).join(', ')}`);
