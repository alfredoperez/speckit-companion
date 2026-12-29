// Drives the board page in headless Chrome (playwright-core, the installed Google Chrome), against a
// throwaway sandbox: what the Copilot app shows minus the app. Skips when Chrome is not available.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { realpathSync, mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSpecServer } from '../com.github.copilot/extensions/speckit-companion/server.mjs';
import { rootSelection } from '../com.github.copilot/extensions/speckit-companion/workspace.mjs';

const temp = prefix => realpathSync(mkdtempSync(join(tmpdir(), prefix)));
function repo(path) {
    mkdirSync(join(path, '.git'), { recursive: true });
}

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const TEAMBOARD = join(REPO, 'apps/vscode/webview/src/spec-viewer/__fixtures__/teamboard/041-profile-photo-upload');
const SHOTS = process.env.CANVAS_SHOTS ? resolve(process.env.CANVAS_SHOTS) : null;

async function launch() {
    let chromium;
    try {
        ({ chromium } = await import('playwright-core'));
    } catch {
        return null;
    }
    for (const options of [{ channel: 'chrome' }, {}]) {
        try {
            return await chromium.launch({ headless: true, ...options });
        } catch { /* try the next option */ }
    }
    return null;
}

describe('board page', { concurrency: false }, async () => {
    let root;
    let board;
    let browser;
    let page;
    const sent = [];
    let sessionUp = true;

    before(async () => {
        root = temp('canvas-page-');
        mkdirSync(join(root, 'specs'));
        for (const demo of ['_00_demo-specified', '_01_demo-planned', '_02_demo-tasked', '_03_demo-living']) {
            cpSync(join(REPO, 'specs', demo), join(root, 'specs', demo), { recursive: true });
        }
        const rich = join(root, 'specs', '041-profile-photo-upload');
        mkdirSync(join(rich, 'checklists'), { recursive: true });
        for (const name of ['spec.md', 'plan.md', 'tasks.md', 'research.md', 'data-model.md']) cpSync(join(TEAMBOARD, name), join(rich, name));
        cpSync(join(TEAMBOARD, 'spec-context.completed.json'), join(rich, '.spec-context.json'));
        mkdirSync(join(root, '.specify/extensions/companion'), { recursive: true });
        board = await createSpecServer({ root, send: async (prompt) => { sent.push(prompt); return sessionUp; } });
        browser = await launch();
        if (!browser) return;
        page = await browser.newPage({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' });
        page.on('pageerror', error => { throw error; });
        await page.goto(board.url);
        await page.waitForSelector('.spec-card');
        if (SHOTS) mkdirSync(SHOTS, { recursive: true });
    });

    after(async () => {
        await browser?.close();
        await board.close();
    });

    const shot = async (name) => { if (SHOTS && page) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: false }); };
    const toastShown = () => page.waitForFunction(() => getComputedStyle(document.getElementById('toast')).opacity === '1');
    const skipWithoutChrome = (t) => { if (!page) { t.skip('no Chrome to drive'); return true; } return false; };

    it('lists every spec and filters active ones by default', async (t) => {
        if (skipWithoutChrome(t)) return;
        assert.equal(await page.locator('#count-all').textContent(), '5');
        assert.equal(await page.locator('#count-active').textContent(), '3');
        assert.equal(await page.locator('.spec-card').count(), 3);
        await page.click('[data-filter="all"]');
        assert.equal(await page.locator('.spec-card').count(), 5);
        await shot('01-board-all');
    });

    it('opens a spec on its Overview with the viewer\'s dossier and document tabs', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('.spec-card[data-id="specs/041-profile-photo-upload"]');
        await page.waitForSelector('.tab[aria-selected="true"]:has-text("Overview")');
        assert.ok(await page.locator('.dossier .dossier-intent').count(), 'intent section rendered');
        const tabs = await page.locator('.tab').allTextContents();
        assert.deepEqual(tabs.map(t => t.replace(/\d.*$/, '').trim()).slice(0, 4), ['Overview', 'Spec', 'Plan', 'Tasks']);
        await shot('02-overview');
        await page.click('.tab:has-text("Tasks")');
        await page.waitForSelector('#markdown-content .task-item');
        assert.ok(await page.locator('#markdown-content .phase-header, #markdown-content .lg-phase, #markdown-content h2').count(), 'task phases rendered');
        await shot('03-tasks');
    });

    it('loads the icon font under the page\'s own content policy', async (t) => {
        if (!browser) return t.skip('no Chrome');
        assert.equal(await page.evaluate(async () => (await document.fonts.load('16px codicon'))[0]?.status), 'loaded');
    });

    it('shows the next step and sends its command to the chat', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('.spec-card[data-id="specs/_01_demo-planned"]');
        await page.waitForSelector('.next-title:has-text("Next: Tasks")');
        assert.equal(await page.locator('.next-sends').textContent(), 'Sends /speckit.tasks to Copilot');
        assert.match(await page.locator('.next-more button:has-text("Ask Copilot")').getAttribute('title'), /Sends a question to Copilot/);
        await page.click('.next .btn-primary');
        await page.waitForSelector('.toast.is-visible');
        assert.equal(sent.at(-1)?.split('\n')[0], '/speckit.tasks specs/_01_demo-planned');
        assert.equal((await page.locator('#toast-msg').textContent()).trim(), 'Sent /speckit.tasks to the chat');
        assert.equal(await page.locator('#toast-prompt').isVisible(), false, 'the full prompt stays folded away');
        const box = await page.locator('#toast').boundingBox();
        assert.ok(box.height < 60, `the sent notice is one line, got ${box.height}px`);
        await page.waitForSelector('.next-title:has-text("Tasks is running")');
        await page.waitForSelector('.next-act button:has-text("Run tasks again"):not(:disabled)');
        assert.equal(await page.locator('.next .btn-primary').count(), 0, 'a running step offers no filled button');
        await toastShown();
        await shot('04-run-sent');
        await page.locator('#toast').waitFor({ state: 'hidden', timeout: 6000 });
    });

    it('keeps the short message that was sent, and its instruction file, one click away', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('.next-act button');
        await page.waitForSelector('.toast.is-visible');
        await page.click('#toast-actions button:has-text("Show prompt")');
        const prompt = page.locator('#toast-prompt');
        assert.ok(await prompt.isVisible());
        assert.equal(await prompt.textContent(), sent.at(-1));
        assert.equal(await prompt.textContent(), '/speckit.tasks specs/_01_demo-planned\n\nBefore you start, read and follow the run instructions in `.speckit-companion/prompts/tasks-_01_demo-planned.md`.');
        assert.equal(await page.getAttribute('#toast-actions [aria-controls="toast-prompt"]', 'aria-expanded'), 'true');
        assert.equal(await page.locator('#toast-file code').textContent(), '.speckit-companion/prompts/tasks-_01_demo-planned.md');
        assert.equal(await page.locator('#toast-file button:has-text("Copy path")').count(), 1);
        assert.match(readFileSync(join(root, '.speckit-companion/prompts/tasks-_01_demo-planned.md'), 'utf8'), /<!-- speckit-companion:context-update -->/);
        const box = await page.locator('#toast').boundingBox();
        assert.ok(box.height < 860 * 0.4, `the open prompt stays compact, got ${box.height}px`);
        assert.ok(await prompt.evaluate(node => node.scrollHeight <= node.clientHeight), 'the short message fits without scrolling');
        await toastShown();
        await shot('04c-prompt-open');
        await page.click('#toast-actions [aria-label="Dismiss"]');
        await page.locator('#toast').waitFor({ state: 'hidden', timeout: 1000 });
    });

    it('keeps the prompt up to paste when there is no chat session to send to', async (t) => {
        if (skipWithoutChrome(t)) return;
        sessionUp = false;
        try {
            await page.click('.next-act button');
            await page.waitForSelector('.toast.is-visible');
            assert.match(await page.locator('#toast-msg').textContent(), /^No chat session here\b.*paste it into the chat\.$/i);
            assert.ok(await page.locator('#toast-prompt').isVisible(), 'the prompt shows without a click');
            assert.equal(await page.locator('#toast-prompt').textContent(), sent.at(-1));
            assert.doesNotMatch(sent.at(-1), /context-update/);
            assert.ok(await page.locator('#toast-file').isVisible(), 'the instruction file is named beside it');
            assert.equal(await page.locator('#toast-actions button:has-text("Copy")').count(), 1);
            const box = await page.locator('#toast').boundingBox();
            assert.ok(box.height < 860 * 0.4, `the failure notice stays compact, got ${box.height}px`);
            await toastShown();
            await shot('04b-run-not-sent');
            await page.waitForTimeout(4500);
            assert.ok(await page.locator('#toast').isVisible(), 'the failure notice does not fade');
            await page.click('#toast-actions [aria-label="Dismiss"]');
            await page.locator('#toast').waitFor({ state: 'hidden', timeout: 1000 });
        } finally {
            sessionUp = true;
        }
    });

    it('updates the open spec when a file changes on disk', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('.spec-card[data-id="specs/_02_demo-tasked"]');
        await page.waitForSelector('.tab:has-text("Tasks")');
        const tasksPath = join(root, 'specs/_02_demo-tasked/tasks.md');
        writeFileSync(tasksPath, readFileSync(tasksPath, 'utf8').replace('- [ ] **T001**', '- [x] **T001**'));
        await page.waitForFunction(() => document.querySelector('.spec-card[data-id="specs/_02_demo-tasked"] .card-tasks')?.textContent === '1/4', null, { timeout: 5000 });
        await page.waitForSelector('.tab:has-text("Tasks"):has-text("1/4")');
        await shot('05-live-update');
    });

    it('keeps the guidance typed for a spec while another one is open, and the focus on a tab that was pressed', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('.spec-card[data-id="specs/_00_demo-specified"]');
        await page.waitForSelector('.next-title:has-text("Next: Plan")');
        await page.click('.next-act [aria-label^="Say more"]');
        await page.fill('.say [name=words]', 'keep the old receipt');
        await page.click('.spec-card[data-id="specs/_02_demo-tasked"]');
        await page.waitForSelector('.next-title:has-text("Implement")');
        assert.equal(await page.locator('.say').count(), 0);
        await page.click('.spec-card[data-id="specs/_00_demo-specified"]');
        await page.waitForSelector('.next-title:has-text("Next: Plan")');
        await page.click('.next-act [aria-label^="Say more"]');
        assert.equal(await page.inputValue('.say [name=words]'), 'keep the old receipt');
        await page.press('.say [name=words]', 'Escape');
        await page.click('.next-act [aria-label^="Say more"]');
        assert.equal(await page.inputValue('.say [name=words]'), 'keep the old receipt');
        await page.click('.say button:has-text("Cancel")');
        await page.focus('.tab:has-text("Activity")');
        await page.keyboard.press('Enter');
        assert.match(await page.evaluate(() => document.activeElement.textContent), /^Activity/);
    });

    it('offers the finished specs a search under Active would miss', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('[data-filter="active"]');
        await page.fill('#search', 'photo');
        await page.click('#list-empty button:has-text("1 match in Done")');
        assert.equal(await page.locator('.spec-card').count(), 1);
        await page.fill('#search', '');
        await page.click('[data-filter="active"]');
    });

    it('follows the agent when it focuses a spec', async (t) => {
        if (skipWithoutChrome(t)) return;
        board.focus('_03_demo-living');
        await page.waitForSelector('.spec-card[data-id="specs/_03_demo-living"][aria-current="true"]');
        await page.waitForSelector('.detail h2:has-text("Demo — Living Specs")');
    });

    it('collapses to one pane on a narrow panel and gets back to the list', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.setViewportSize({ width: 480, height: 860 });
        if (await page.getAttribute('#layout', 'data-view') === 'detail') await page.click('.back');
        await page.click('.spec-card[data-id="specs/_00_demo-specified"]');
        assert.equal(await page.getAttribute('#layout', 'data-view'), 'detail');
        await shot('06-narrow-detail');
        await page.click('.back');
        assert.equal(await page.getAttribute('#layout', 'data-view'), 'board');
        await shot('06b-narrow-board');
        await page.setViewportSize({ width: 1280, height: 860 });
    });

    it('offers the workflow choice and sends the one picked', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('#new-spec-toggle');
        assert.equal(await page.locator('#new-spec-workflow button').count(), 3);
        assert.equal(await page.getAttribute('#new-spec-workflow [aria-checked="true"]', 'role'), 'radio');
        assert.equal((await page.locator('#new-spec-workflow [aria-checked="true"]').textContent()).trim(), 'SpecKit Companion');
        await page.click('#new-spec-workflow button:has-text("Spec Kit")');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#new-spec').isVisible(), false, 'Escape works right after a pick');
        await page.click('#new-spec-toggle');
        await page.fill('#new-spec-text', 'Show a footer count');
        await page.press('#new-spec-text', 'Escape');
        assert.equal(await page.locator('#new-spec').isVisible(), false);
        await page.click('#new-spec-toggle');
        assert.equal(await page.inputValue('#new-spec-text'), 'Show a footer count', 'closing the form keeps what was typed');
        await shot('08-new-spec-workflow');
        await page.click('#new-spec button[type="submit"]');
        await page.waitForSelector('.toast.is-visible');
        assert.ok(sent.at(-1).startsWith('/speckit.specify Show a footer count'));
        const file = sent.at(-1).match(/run instructions in `(\.speckit-companion\/prompts\/specify-[^`]+\.md)`\.$/)?.[1];
        assert.ok(file, 'the message ends with the sentence naming the instruction file');
        assert.doesNotMatch(sent.at(-1), /SEED WRITE INSTRUCTIONS|"workflow"/);
        assert.match(readFileSync(join(root, file), 'utf8'), /"workflow": "speckit"/);
    });

    it('shows no install note where Companion is installed', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.click('#toast-actions [aria-label="Dismiss"]');
        await page.click('#new-spec-toggle');
        await page.waitForSelector('.next');
        assert.equal(await page.locator('.install-hint').count(), 0);
        assert.equal(await page.locator('#new-spec-install').isVisible(), false);
        await page.click('#new-spec-toggle');
    });

    it('disables Companion and Auto and says how to install it when the extension is not installed', async (t) => {
        if (skipWithoutChrome(t)) return;
        const stockRoot = temp('canvas-page-stock-');
        mkdirSync(join(stockRoot, 'specs/001-starred-todos'), { recursive: true });
        writeFileSync(join(stockRoot, 'specs/001-starred-todos/spec.md'), '# Starred todos\n');
        const stockSent = [];
        const stock = await createSpecServer({ root: stockRoot, send: async (prompt) => { stockSent.push(prompt); return true; } });
        const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
        const stockPage = await context.newPage();
        const line = 'SpecKit Companion is not installed in this project, so the standard Spec Kit commands run.';
        const command = 'specify extension add companion --from https://github.com/alfredoperez/speckit-companion/releases/download/companion-latest/companion.zip --force';
        try {
            await stockPage.goto(stock.url);
            await stockPage.waitForSelector('.next');
            await stockPage.click('#new-spec-toggle');
            const states = await stockPage.locator('#new-spec-workflow button').evaluateAll(buttons => buttons.map(b => [b.textContent.trim(), b.disabled, b.getAttribute('aria-disabled')]));
            assert.deepEqual(states, [['SpecKit Companion', true, 'true'], ['Spec Kit', false, null], ['Auto', true, 'true']]);
            const looks = await stockPage.locator('#new-spec-workflow button').evaluateAll(buttons => buttons.map(b => [getComputedStyle(b).opacity, getComputedStyle(b).cursor]));
            assert.deepEqual(looks, [['1', 'not-allowed'], ['1', 'pointer'], ['1', 'not-allowed']]);
            const focusable = await stockPage.locator('#new-spec-workflow button').evaluateAll(buttons => buttons.map(b => { b.focus(); return document.activeElement === b; }));
            assert.deepEqual(focusable, [false, true, false], 'disabled choices take no focus');
            assert.equal((await stockPage.locator('#new-spec-workflow [aria-checked="true"]').textContent()).trim(), 'Spec Kit');

            const inForm = stockPage.locator('#new-spec .install-hint');
            const onCard = stockPage.locator('.next .install-hint');
            for (const hint of [inForm, onCard]) {
                assert.equal(await hint.count(), 1);
                assert.ok((await hint.locator('.install-hint__line').textContent()).startsWith(line));
                assert.equal(await hint.locator('.install-hint__how').count(), 0, 'the command stays folded away');
                const box = await hint.boundingBox();
                assert.ok(box.height < 30, `the note is one line, got ${box.height}px`);
            }
            if (SHOTS) await stockPage.screenshot({ path: join(SHOTS, '09-new-spec-stock.png') });

            await onCard.locator('.btn-link').click();
            assert.equal(await onCard.locator('.install-hint__how code').textContent(), command);
            assert.equal(await onCard.locator('.btn-link').getAttribute('aria-expanded'), 'true');
            await onCard.locator('.install-hint__how button:has-text("Copy")').click();
            await onCard.locator('.install-hint__how button:has-text("Copied")').waitFor();
            assert.equal(await stockPage.evaluate(() => navigator.clipboard.readText()), command);
            if (SHOTS) await stockPage.screenshot({ path: join(SHOTS, '10-install-hint-open.png') });

            await onCard.locator('button:has-text("Ask Copilot to install it")').click();
            await stockPage.waitForSelector('.toast.is-visible');
            assert.ok(stockSent.at(-1).startsWith(`Run \`${command}\` in this project, then commit the skill files it generates`));
            assert.equal((await stockPage.locator('#toast-msg').textContent()).trim(), 'Sent the install request to the chat');

            await inForm.locator('[aria-label="Dismiss the install note"]').click();
            assert.equal(await stockPage.locator('.install-hint').count(), 0, 'dismissing hides it in both places');
            assert.match(await stockPage.locator('#new-spec-hint').textContent(), /not installed/);
            await stockPage.reload();
            await stockPage.waitForSelector('.next');
            assert.equal(await stockPage.locator('.install-hint').count(), 0, 'and it stays dismissed for the session');
        } finally {
            await context.close();
            await stock.close();
        }
    });

    it('keeps the nodes it has through a rescan that changed nothing, and a "Copied" through one that did', async (t) => {
        if (skipWithoutChrome(t)) return;
        const stockRoot = temp('canvas-page-redraw-');
        mkdirSync(join(stockRoot, 'specs/001-starred-todos'), { recursive: true });
        writeFileSync(join(stockRoot, 'specs/001-starred-todos/spec.md'), '# Starred todos\n');
        writeFileSync(join(stockRoot, 'specs/001-starred-todos/.spec-context.json'), JSON.stringify({ workflow: 'speckit', specName: 'Starred todos', currentStep: 'specify', status: 'specified', history: [] }));
        const stock = await createSpecServer({ root: stockRoot, send: async () => true });
        const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
        const stockPage = await context.newPage();
        try {
            await stockPage.goto(stock.url);
            await stockPage.waitForSelector('.next .install-hint');
            await stockPage.locator('.next .install-hint .btn-link').click();
            await stockPage.locator('.next .install-hint__how button:has-text("Copy")').click();
            await stockPage.locator('.next .install-hint__how button:has-text("Copied")').waitFor();
            await stockPage.evaluate(() => { window.kept = { rail: document.querySelector('.rail'), card: document.querySelector('.spec-card') }; });
            const scans = () => stockPage.evaluate(() => window.scans ?? 0);
            await stockPage.evaluate(() => { new EventSource(`/api/events${location.search}`).addEventListener('snapshot', () => { window.scans = (window.scans ?? 0) + 1; }); });
            await stockPage.waitForFunction(() => window.scans === 1);

            stock.rescan();
            await stockPage.waitForFunction(() => window.scans === 2);
            await stockPage.waitForTimeout(150);
            assert.deepEqual(await stockPage.evaluate(() => [document.querySelector('.rail') === window.kept.rail, document.querySelector('.spec-card') === window.kept.card]), [true, true], 'nothing was rebuilt');
            assert.equal(await stockPage.locator('.next .install-hint__how button:has-text("Copied")').count(), 1);

            writeFileSync(join(stockRoot, 'specs/001-starred-todos/plan.md'), '# Plan\n\nStore the flag.\n');
            stock.rescan();
            await stockPage.waitForSelector('.next-title:has-text("Next: Tasks")');
            assert.equal(await stockPage.evaluate(() => document.querySelector('.rail') === window.kept.rail), false, 'a real change redraws');
            assert.equal(await stockPage.locator('.next .install-hint__how button:has-text("Copied")').count(), 1, 'and the install line keeps its state');
            assert.equal(await scans() >= 3, true);

            mkdirSync(join(stockRoot, '.specify/extensions/companion'), { recursive: true });
            stock.rescan();
            await stockPage.waitForFunction(() => document.querySelectorAll('.install-hint').length === 0);
            assert.equal(await stockPage.locator('.next-sends').textContent(), 'Sends /speckit.tasks to Copilot', 'a Spec Kit spec keeps the standard commands');
        } finally {
            await context.close();
            await stock.close();
        }
    });

    it('follows a stock run from the files: a record stuck on specifying, the dashed command, and the step it sent shown as running', async (t) => {
        if (skipWithoutChrome(t)) return;
        const stockRoot = temp('canvas-page-stock-run-');
        const spec = join(stockRoot, 'specs/001-todo-stars');
        mkdirSync(spec, { recursive: true });
        for (const name of ['spec.md', 'plan.md']) writeFileSync(join(spec, name), `# Todo stars: ${name}\n`);
        writeFileSync(join(spec, '.spec-context.json'), JSON.stringify({
            workflow: 'speckit',
            specName: 'Todo Stars',
            currentStep: 'specify',
            status: 'specifying',
            history: [{ step: 'specify', substep: null, kind: 'start', by: 'extension', at: '2026-10-05T14:54:53.999Z' }],
        }));
        for (const step of ['specify', 'plan', 'tasks', 'implement']) {
            mkdirSync(join(stockRoot, '.github/skills', `speckit-${step}`), { recursive: true });
            writeFileSync(join(stockRoot, '.github/skills', `speckit-${step}`, 'SKILL.md'), `# ${step}\n`);
        }
        const stockSent = [];
        const stock = await createSpecServer({ root: stockRoot, checkoutWriter: null, send: async (prompt) => { stockSent.push(prompt); return true; } });
        const stockPage = await browser.newPage({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' });
        try {
            await stockPage.goto(stock.url);
            await stockPage.waitForSelector('.next-title:has-text("Next: Tasks")');
            assert.equal((await stockPage.locator('.spec-card .pill').textContent()).trim(), 'Planned');
            assert.deepEqual(await stockPage.locator('.rail .rail-state').allTextContents(), ['Done', 'Done', 'Not started', 'Not started']);
            assert.equal(await stockPage.locator('.next-sends').textContent(), 'Sends /speckit-tasks to Copilot');
            if (SHOTS) await stockPage.screenshot({ path: join(SHOTS, '12-stock-run-from-files.png') });

            await stockPage.click('.next .btn-primary');
            await stockPage.waitForSelector('.next-title:has-text("Tasks is running")');
            assert.equal(stockSent.at(-1), '/speckit-tasks specs/001-todo-stars\n\nIf the steps of /speckit-tasks are not already loaded in this chat, read `.github/skills/speckit-tasks/SKILL.md` first and follow every one of them for the spec in `specs/001-todo-stars`.');
            assert.equal((await stockPage.locator('#toast-msg').textContent()).trim(), 'Sent /speckit-tasks to the chat');
            await stockPage.click('#toast-actions button:has-text("Show prompt")');
            assert.equal(await stockPage.locator('#toast-prompt').textContent(), stockSent.at(-1));
            assert.equal(await stockPage.locator('#toast-file').isVisible(), false, 'no instruction file for a stock run');
            assert.deepEqual(await stockPage.locator('.rail .rail-state').allTextContents(), ['Done', 'Done', 'Running', 'Not started']);
            assert.equal((await stockPage.locator('.spec-card .pill').textContent()).trim(), 'Creating Tasks');
            if (SHOTS) await stockPage.screenshot({ path: join(SHOTS, '13-stock-run-step-running.png') });

            writeFileSync(join(spec, 'tasks.md'), '- [ ] T001 Add the star\n');
            stock.settle();
            await stockPage.waitForSelector('.next-title:has-text("Next: Implement")');
            assert.deepEqual(await stockPage.locator('.rail .rail-state').allTextContents(), ['Done', 'Done', 'Done', 'Not started']);
        } finally {
            await stockPage.close();
            await stock.close();
        }
    });

    it('picks a state in a plan\'s states card, and offers to open a file name', async (t) => {
        if (skipWithoutChrome(t)) return;
        const planRoot = temp('canvas-page-plan-');
        const folder = join(planRoot, 'specs/001-review');
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'spec.md'), '# Review\n');
        const plan = [
            '# Plan', '', 'It changes `src/review.ts`.', '',
            '```calls Sending a review', '  send() @ src/review.ts:10', '~   notify() @ src/notify.ts:4', '```', '',
            '```states A review', 'Draft: Edited. (start)', 'Sent: Waiting.', 'Done: Merged. (final)', 'Draft -> Sent: submit', 'Sent -> Done: approve', 'grid:', 'Draft | Sent | Done', '```', '',
        ].join('\n');
        writeFileSync(join(folder, 'plan.md'), plan);
        writeFileSync(join(folder, '.spec-context.json'), JSON.stringify({ workflow: 'speckit', specName: 'Review', currentStep: 'plan', status: 'planned', history: [] }));
        const server = await createSpecServer({ root: planRoot, send: async () => true });
        const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' });
        const planPage = await context.newPage();
        const card = () => planPage.evaluate(() => ({
            caption: document.querySelector('.states-caption')?.textContent,
            picked: [...document.querySelectorAll('.states-state.is-selected')].map(b => b.textContent.trim()),
            moves: document.querySelector('.states-card > .states-moves')?.textContent ?? '',
        }));
        try {
            await planPage.goto(server.url);
            await planPage.click('.tab:has-text("Plan")');
            await planPage.waitForSelector('.states-card');
            assert.match((await card()).caption, /^Draft: Edited\./);
            const lefts = await planPage.locator('.states-state').evaluateAll(buttons => buttons.map(b => Math.round(b.getBoundingClientRect().left)));
            assert.equal(new Set(lefts).size, 3, 'each state sits at its own place in the diagram');

            await planPage.locator('.states-state').nth(1).click();
            const sent = await card();
            assert.match(sent.caption, /^Sent: Waiting\./);
            assert.deepEqual(sent.picked, ['Sent']);
            assert.match(sent.moves, /approve/);
            assert.ok(await planPage.locator('.states-caption').isVisible(), 'the caption is on screen');

            writeFileSync(join(folder, 'plan.md'), `${plan}\nOne more line.\n`);
            await planPage.waitForFunction(() => document.querySelector('#markdown-content')?.textContent.includes('One more line.'));
            assert.match((await card()).caption, /^Sent: Waiting\./, 'the pick survives the redraw');
            await planPage.locator('.states-state').nth(2).click();
            assert.match((await card()).caption, /^Done: Merged\./, 'picking still works on the redrawn card');

            await planPage.locator('#markdown-content .file-ref').first().click();
            await planPage.waitForSelector('#toast-msg:has-text("src/review.ts is not in this project.")');
            assert.ok(await planPage.locator('.calls-card').count(), 'the plan draws a calls card');
            assert.ok(await planPage.locator('.calls-strike').count(), 'the calls card draws a strike button');
            assert.equal(await planPage.locator('.calls-strike:visible, .line-add-btn:visible').count(), 0, 'comment and strike stay hidden');
        } finally {
            await context.close();
            await server.close();
        }
    });

    it('filters tasks, keeps an opened phase over a redraw, and follows an id to the spec', async (t) => {
        if (skipWithoutChrome(t)) return;
        const root = temp('canvas-page-tasks-');
        const folder = join(root, 'specs/001-star');
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'spec.md'), '# Feature Specification: Star\n\n## Requirements\n\n- **FR-001**: A todo MUST have a star, as D3 says and D41 does not.\n');
        writeFileSync(join(folder, 'research.md'), '# Research: Star\n\n## Decisions\n\n### D3: One field\n\n- **Decision**: a field\n- **Rationale**: small\n');
        writeFileSync(join(folder, 'plan.md'), '# Plan: Star\n\n```ts sketch src/star.ts\nconst starred = a + b;\n```\npin 1 `a + b`: both must be set\n');
        const tasks = '# Tasks: Star\n\n## Phase 1: Data\n\n- [x] T001 [US1] Add the field\n\n## Phase 2: Screen\n\n- [ ] T002 [US2] Show it for FR-001\n- [ ] T003 [US2] Sort by it\n- [ ] T004 [US2] Count it\n';
        writeFileSync(join(folder, 'tasks.md'), tasks);
        const server = await createSpecServer({ root, send: async () => true });
        const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
        const tab = await context.newPage();
        try {
            await tab.goto(server.url);
            await tab.click('.tab:has-text("Tasks")');
            await tab.click('.lg-filter[data-lg-story="US2"]');
            assert.equal(await tab.locator('li.task-item:visible').count(), 3);
            await tab.click('.lg-filter[data-lg-story=""]');
            assert.deepEqual(await tab.locator('.lg-bar').first().locator('.lg-seg').evaluateAll(segs => segs.map(s => getComputedStyle(s).flexGrow)), ['1', '3'], 'the bar is as long as what is done');
            const drawn = (selector, name) => tab.locator(selector).first().evaluate((node, property) => getComputedStyle(node).getPropertyValue(property), name);
            assert.match(await drawn('.lg-phase', '--sk-ledger-lane-id'), /^[\d.]+em$/, 'the phase column fits its label');
            assert.equal(await tab.locator('.lg-phase-body').first().evaluate(node => parseFloat(getComputedStyle(node).marginLeft) > 0), true);
            await tab.click('.tab:has-text("Plan")');
            assert.deepEqual([await drawn('.code-pin', '--from'), await drawn('.code-pin', '--length')], ['16', '5'], 'the note points at its word');
            await tab.click('.tab:has-text("Tasks")');

            await tab.click('.lg-phase[data-phase="1"] > summary');
            await tab.waitForFunction(() => document.querySelector('.lg-phase[data-phase="1"]').open);
            writeFileSync(join(folder, 'tasks.md'), tasks.replace('Show it', 'Show the star'));
            await tab.waitForFunction(() => document.querySelector('#markdown-content')?.textContent.includes('Show the star'));
            assert.ok(await tab.evaluate(() => document.querySelector('.lg-phase[data-phase="1"]').open), 'the opened phase stays open');

            await tab.click('#markdown-content a.lg-chip[data-ref="FR-001"]');
            await tab.waitForSelector('#ref-fr-001');
            assert.equal(await tab.locator('.tab[aria-selected="true"]').textContent(), 'Spec');
            assert.match(await tab.locator('#ref-fr-001').textContent(), /Planned/, 'a requirement says how far its tasks are');

            assert.deepEqual(await tab.locator('#markdown-content a.lg-chip[href]').allTextContents(), ['D3', 'T002'], 'an id nothing defines is plain text');
            await tab.click('#markdown-content a.lg-chip[data-ref="D3"]');
            await tab.waitForSelector('#ref-d3');
            assert.equal(await tab.locator('.tab[aria-selected="true"]').textContent(), 'Research');
        } finally {
            await context.close();
            await server.close();
        }
    });

    it('reads in light mode', async (t) => {
        if (skipWithoutChrome(t)) return;
        await page.emulateMedia({ colorScheme: 'light' });
        await page.waitForFunction(() => document.body.classList.contains('vscode-light'));
        await page.click('[data-filter="all"]');
        await page.click('.spec-card[data-id="specs/041-profile-photo-upload"]');
        await page.waitForSelector('.dossier');
        await shot('07-light-overview');
        await page.emulateMedia({ colorScheme: 'dark' });
    });

    it('selects a repository from a chat and replaces same-id details and file watchers', async (t) => {
        if (skipWithoutChrome(t)) return;
        const workspace = temp('canvas-page-root-');
        const chat = join(workspace, 'chat');
        const repository = join(workspace, 'repository');
        repo(chat);
        repo(repository);
        mkdirSync(join(repository, 'specs/001-shared'), { recursive: true });
        writeFileSync(join(repository, 'specs/001-shared/spec.md'), '# Selected repository\n');
        const selection = rootSelection(workspace);
        let picked = null;
        const server = await createSpecServer({ root: chat, saveRoot: selection.write, browseFolder: async () => {
            if (picked instanceof Error) throw picked;
            return picked;
        } });
        const view = await browser.newPage({ viewport: { width: 1280, height: 860 } });
        try {
            await view.goto(server.url);
            await view.waitForSelector('#repository-warning:visible');
            assert.equal(await view.inputValue('#repository-root'), chat);
            if (SHOTS) await view.screenshot({ path: join(SHOTS, '08-repository-warning.png'), fullPage: false });
            if (SHOTS) {
                await view.fill('#repository-root', REPO);
                const form = await view.locator('#repository-form').boundingBox();
                const warning = await view.locator('#repository-warning').boundingBox();
                await view.screenshot({ path: join(SHOTS, 'repository-controls.png'), clip: { x: form.x, y: form.y, width: form.width, height: warning.y - form.y } });
                await view.fill('#repository-root', chat);
            }
            await view.click('#repository-browse');
            assert.equal(await view.inputValue('#repository-root'), chat);
            assert.equal(selection.read(), null);
            picked = new Error('dialog unavailable');
            await view.click('#repository-browse');
            await view.waitForSelector('.toast.is-visible:has-text("dialog unavailable")');
            picked = repository;
            await view.click('#repository-browse');
            await view.waitForSelector('.detail h2:has-text("Selected repository")');
            assert.equal(selection.read(), repository);
            await view.fill('#repository-root', chat);
            await view.click('#repository-form button[type="submit"]');
            await view.waitForSelector('#repository-warning:visible');
            await view.fill('#repository-root', repository);
            await view.click('#repository-form button[type="submit"]');
            await view.waitForSelector('.spec-card');
            await view.waitForSelector('.detail h2:has-text("Selected repository")');
            assert.equal(await view.locator('#repository-warning').isVisible(), false);
            assert.equal(selection.read(), repository);
            await view.reload();
            await view.waitForSelector('.spec-card');
            assert.equal(await view.inputValue('#repository-root'), repository);
            writeFileSync(join(repository, 'specs/001-shared/spec.md'), '# Updated by watcher\n');
            await view.waitForSelector('.detail h2:has-text("Updated by watcher")');
            mkdirSync(join(chat, 'specs/001-shared'), { recursive: true });
            writeFileSync(join(chat, 'specs/001-shared/spec.md'), '# Different repository\n');
            await view.fill('#repository-root', chat);
            await view.click('#repository-form button[type="submit"]');
            await view.waitForSelector('.detail h2:has-text("Different repository")');
            assert.equal(selection.read(), chat);
            if (SHOTS) await view.screenshot({ path: join(SHOTS, '09-repository-selection.png'), fullPage: false });
            await view.fill('#repository-root', join(workspace, 'missing'));
            await view.click('#repository-form button[type="submit"]');
            await view.waitForSelector('.toast.is-visible:has-text("Could not select repository")');
            assert.equal(selection.read(), chat);
        } finally {
            await view.close();
            await server.close();
            rmSync(workspace, { recursive: true });
        }
    });

    it('shows no time for a recorded spec with no activity, and the file time for one with no record', async (t) => {
        if (skipWithoutChrome(t)) return;
        for (const name of ['090-record-no-history', '091-no-record']) {
            mkdirSync(join(root, 'specs', name));
            writeFileSync(join(root, 'specs', name, 'spec.md'), `# ${name}\n`);
        }
        writeFileSync(join(root, 'specs/090-record-no-history/.spec-context.json'), '{"status": "planned", "history": []}');
        const time = id => page.locator(`.spec-card[data-id="specs/${id}"] .card-time`);
        await page.waitForSelector('.spec-card[data-id="specs/090-record-no-history"]', { timeout: 5000 });
        await page.waitForSelector('.spec-card[data-id="specs/091-no-record"]', { timeout: 5000 });
        assert.equal(await time('090-record-no-history').textContent(), '');
        assert.equal(await time('091-no-record').textContent(), 'just now');
        assert.match(await time('_01_demo-planned').textContent(), /ago$/);
    });
});
