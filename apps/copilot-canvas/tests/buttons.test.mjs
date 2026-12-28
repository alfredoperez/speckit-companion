import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { openInEditor } from '../com.github.copilot/extensions/speckit-companion/open-file.mjs';
import { createSpecServer } from '../com.github.copilot/extensions/speckit-companion/server.mjs';
import { buildSpecRow } from '../com.github.copilot/extensions/speckit-companion/spec-rules.mjs';

const SPEC = 'specs/001-pay';
const TASKS = '# Tasks\n\n## Phase 1: Setup\n- [ ] T001 One\n\n## Phase 2: User Story 1 - Pay by card (Priority: P1)\n- [ ] T002 Two\n- [ ] T003 Three\n';
const VERIFY = '# Verify by hand: Pay\n\n- [ ] **Do:** pay with a card\n      **See:** a receipt\n- [ ] **Do:** pay with an expired card\n      **See:** "expired"\n\n## What did not work\n\n_(leave empty if everything above passed)_\n';

describe('what a person can do from the board without leaving it', () => {
    let root;
    let board;
    let sent;
    let opened;

    beforeEach(async () => {
        root = realpathSync(mkdtempSync(join(tmpdir(), 'canvas-buttons-')));
        mkdirSync(join(root, SPEC), { recursive: true });
        mkdirSync(join(root, '.specify/extensions/companion'), { recursive: true });
        mkdirSync(join(root, 'src'));
        writeFileSync(join(root, 'src/pay.ts'), 'export {};\n');
        for (const [name, text] of [['spec.md', '# Pay\n'], ['plan.md', '# Plan\n'], ['tasks.md', TASKS], ['verify.md', VERIFY]]) writeFileSync(join(root, SPEC, name), text);
        writeFileSync(join(root, SPEC, '.spec-context.json'), JSON.stringify({ workflow: 'companion', specName: 'Pay', currentStep: 'tasks', status: 'ready-to-implement', history: [] }));
        sent = [];
        opened = [];
        board = await createSpecServer({ root, send: async (prompt) => { sent.push(prompt); await new Promise(done => setTimeout(done, 60)); return true; }, openFile: async (...args) => { opened.push(args); return 'code'; } });
    });
    afterEach(() => board.close());

    const post = async (path, body) => {
        const response = await fetch(`http://127.0.0.1:${board.port}${path}`, { method: 'POST', headers: { 'x-speckit-token': board.token }, body: JSON.stringify(body) });
        return { status: response.status, body: await response.json() };
    };
    const verify = () => readFileSync(join(root, SPEC, 'verify.md'), 'utf8');

    it('sends the guidance and the chosen part on the command line, and drops a part tasks.md no longer has', async () => {
        const detail = await (await fetch(`http://127.0.0.1:${board.port}/api/spec?id=${SPEC}`, { headers: { 'x-speckit-token': board.token } })).json();
        assert.deepEqual(detail.parts.map(p => p.label), ['Phase 1: Setup, 1 open', 'User Story 1 - Pay by card, 2 open']);
        await post('/api/run', { spec: SPEC, command: 'implement', guidance: 'keep the\nold receipt', part: detail.parts[0].id });
        assert.match(sent.at(-1).split('\n')[0], /specs\/001-pay Build only this part of tasks\.md, and leave the other tasks open: "Phase 1: Setup"\. keep the old receipt$/);
        await post('/api/run', { spec: SPEC, command: 'implement', part: 'Phase 9: Gone', again: true });
        assert.match(sent.at(-1).split('\n')[0], /specs\/001-pay$/);
    });

    it('refuses a step that is already running, even while its first send is out, and sends it again only when asked', async () => {
        const first = post('/api/run', { spec: SPEC, command: 'implement' });
        const second = post('/api/run', { spec: SPEC, command: 'implement' });
        assert.deepEqual((await Promise.all([first, second])).map(r => r.status).sort(), [200, 409]);
        const third = await post('/api/run', { spec: SPEC, command: 'implement' });
        assert.equal(third.status, 409);
        assert.match(third.body.error, /Implement is already running for this spec/);
        assert.equal(sent.length, 1);
        assert.equal((await post('/api/run', { spec: SPEC, command: 'implement', again: true })).status, 200);
        assert.equal(sent.length, 2);
    });

    it('sends one spec when New spec is pressed twice', async () => {
        const send = () => post('/api/specify', { description: 'Pay later', workflow: 'speckit' });
        assert.deepEqual((await Promise.all([send(), send()])).map(r => r.status).sort(), [200, 409]);
        assert.equal(sent.length, 1);
        assert.equal((await send()).status, 200, 'the next one goes once the first is out');
    });

    it('offers implement again once a build of one part ended', () => {
        const at = (kind, minute) => ({ step: 'implement', substep: null, kind, by: 'ai', at: `2026-01-01T00:0${minute}:00Z` });
        const row = history => buildSpecRow({ id: SPEC, ctx: { currentStep: 'implement', status: 'implementing', history }, specText: '# Pay', files: { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' }, tasksText: TASKS, updatedAt: null });
        assert.equal(row([at('start', 1)]).next, null);
        assert.equal(row([at('start', 1), at('complete', 2)]).next, 'implement');
    });

    it('marks a step failed in verify.md and in the record, then sends the failed steps', async () => {
        assert.equal((await post('/api/verify', { spec: SPEC, step: 2, line: 5, result: 'fail', note: ' ' })).status, 400);
        assert.equal((await post('/api/verify', { spec: SPEC, step: 1, line: 3, result: 'pass' })).status, 200);
        assert.equal((await post('/api/verify', { spec: SPEC, step: 2, line: 5, result: 'fail', note: 'blank page' })).status, 200);
        assert.match(verify(), /- \[x\] \*\*Do:\*\* pay with a card/);
        assert.match(verify(), /## What did not work\n\n- \*\*Step 2:\*\* blank page/);
        const record = JSON.parse(readFileSync(join(root, SPEC, '.spec-context.json'), 'utf8'));
        assert.deepEqual(record.verified, [{ what: 'pay with a card', result: 'passed by hand' }]);
        assert.equal(record.status, 'ready-to-implement', 'nothing else in the record moves');
        await post('/api/verify/fix', { spec: SPEC });
        assert.match(sent.at(-1), /these steps of specs\/001-pay\/verify\.md failed[\s\S]*- Step 2: pay with an expired card Expected: "expired" What happened: blank page/);
    });

    it('writes nothing when verify.md changed under the page', async () => {
        const before = verify();
        assert.equal((await post('/api/verify', { spec: SPEC, step: 1, line: 5, result: 'pass' })).status, 409);
        assert.equal(verify(), before);
    });

    it('opens a project file at its line, and refuses anything outside the project', async () => {
        const secret = join(mkdtempSync(join(tmpdir(), 'canvas-outside-')), 'secret.txt');
        writeFileSync(secret, 'x');
        symlinkSync(secret, join(root, 'src/link.txt'));
        assert.deepEqual((await post('/api/open', { spec: SPEC, filename: 'src/pay.ts', line: 1 })).body, { opened: join('src', 'pay.ts'), with: 'code' });
        assert.deepEqual(opened, [[join(root, 'src/pay.ts'), 1]]);
        for (const filename of [secret, relative(root, secret), 'src/link.txt']) assert.equal((await post('/api/open', { spec: SPEC, filename })).status, 403, filename);
        assert.equal((await post('/api/open', { spec: SPEC, filename: 'src/gone.ts' })).status, 404);
        assert.equal(opened.length, 1);
        execFileSync('git', ['init', '-q', root]);
        assert.equal((await post('/api/open', { spec: SPEC, filename: 'pay.ts' })).body.opened, join('src', 'pay.ts'));
    });

    it('sends the failed steps of a verify.md with Windows line endings', async () => {
        writeFileSync(join(root, SPEC, 'verify.md'), VERIFY.replaceAll('\n', '\r\n'));
        await post('/api/verify', { spec: SPEC, step: 1, line: 3, result: 'fail', note: 'blank page' });
        assert.equal((await post('/api/verify/fix', { spec: SPEC })).status, 200);
        assert.match(sent.at(-1), /Step 1: pay with a card .*What happened: blank page/);
    });

    it('leaves an editor that keeps running open, and tries the next one when a command is not installed', { skip: process.platform === 'win32' }, async () => {
        const bin = join(root, 'bin');
        mkdirSync(bin);
        const pid = join(root, 'pid');
        const env = { VISUAL: join(bin, 'zed'), EDITOR: join(bin, 'subl') };
        writeFileSync(env.EDITOR, `#!/bin/sh\necho $$ > ${pid}\nexec sleep 30\n`, { mode: 0o755 });
        assert.equal(await openInEditor(join(root, 'src/pay.ts'), null, env), env.EDITOR);
        process.kill(Number(readFileSync(pid, 'utf8')));
    });
});
