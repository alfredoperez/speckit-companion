#!/usr/bin/env node
// Drives a real VS Code window with this extension and a throwaway project (or an existing one, --sandbox), and saves a screenshot per step.
// usage: node tooling/scripts/desktop-check.mjs [--extension <checkout>] [--out <dir>] [--theme light|dark|bearded|anthracite] [--scale 2|3] [--only <step,step>] [--sandbox <project folder>] [--home <dir>] [--shots <dir>] [--sheet] [--record <dir>]
// With --sandbox on a talk sandbox, --shots and --record run each talk step in its own process, retried once (--step-timeout <seconds> bounds a try).
// --shots also saves named crops for the docs and the changelog, and runs the capture-only steps.
// --vsix <file> installs that package into the window instead of running the build in this checkout.
// --home starts the sandbox window with that folder as HOME, so pictures show none of the user's own skills.
// --sheet also writes every picture of the run onto one reduced sheet (_sheet.png), the file to look at first.
// --record also runs the recording steps, each saving its frames and one JSON of facts under <dir>/<name>/.
// A run keeps one theme; its results land in <out>/results.<theme>.json beside the other theme's, so light and dark can be read together.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tickTask, writeTeamboardRun } from './lib/teamboard-run.mjs';
import { SCROLL_PX_PER_FRAME, recordDir, startRecording } from './lib/recording.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > -1 ? process.argv[at + 1] : fallback;
};
const EXTENSION = resolve(arg('extension', join(HERE, '..', '..')));
const OUT = resolve(arg('out', join(EXTENSION, '.desktop-check')));
const THEME = arg('theme', 'light');
// A theme from an installed extension is copied into the window's own extensions folder, so the fresh profile can use it.
const THEMES = {
    light: { label: 'Quiet Light' },
    dark: { label: 'Default Dark Modern' },
    bearded: { label: 'Bearded Theme Light', extension: 'beardedbear.beardedtheme' },
    anthracite: { label: 'Bearded Theme Anthracite', extension: 'beardedbear.beardedtheme' },
};
const THEME_LABEL = THEMES[THEME]?.label ?? THEME;
const ONLY = arg('only', '').split(',').filter(Boolean);
const SANDBOX = arg('sandbox') ? resolve(arg('sandbox')) : undefined;
const SHOTS = arg('shots') ? resolve(arg('shots')) : undefined;
// The packaged extension, installed as a user would get it, in place of the development build.
const VSIX = arg('vsix') ? resolve(arg('vsix')) : undefined;
const HOME = arg('home') ? resolve(arg('home')) : undefined;
const RECORD = recordDir();
const SHEET = process.argv.includes('--sheet');
// A still and a piece of footage want the same window: small enough to read, drawn at twice the pixel density.
const FILM_WINDOW = Boolean(SHOTS || RECORD);
// Pixel density of a film window. 2 by default; --scale 3 gives pictures sharp enough for a 2x zoom in a talk or a clip.
const SCALE = Number(arg('scale', '2'));
// A crop is read in a docs column about 650px wide, so the capture window is kept small enough for its text to survive that.
const SHOT_WINDOW = { width: 1240, height: 800 };
const CHECK_WINDOW = { width: 1680, height: 1050 };
const CODE = process.env.VSCODE_BIN ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code';

if (!existsSync(join(EXTENSION, 'dist', 'extension.js'))) {
    console.error(`No build in ${EXTENSION}/dist. Run "npm run compile && npm run compile-web" there first.`);
    process.exit(2);
}
if (SANDBOX && !existsSync(join(SANDBOX, 'specs')) && !existsSync(join(SANDBOX, '.specify'))) {
    console.error(`${SANDBOX} has no specs/ or .specify/ folder, so it is not a Spec Kit project.`);
    process.exit(2);
}
if (!existsSync(CODE)) {
    console.error(`VS Code not found at ${CODE}. Set VSCODE_BIN.`);
    process.exit(2);
}

// A child of a per-step run keeps its siblings' pictures and results; --no-talk leaves the talk steps to their own processes.
const APPEND = process.argv.includes('--append');
const NO_TALK = process.argv.includes('--no-talk');
const IS_TALK_SANDBOX = Boolean(SANDBOX && existsSync(join(SANDBOX, '.talk', 'state.mjs')));
const TALK_PARENT = IS_TALK_SANDBOX && (SHOTS || RECORD) && !APPEND && !NO_TALK;

// Talk steps share nothing but a window, and one that times out leaves it stuck. So each runs in its own process, once more if it fails.
if (TALK_PARENT) {
    const { talkSteps, childArgs, runPerStep, spawnChild } = await import('./lib/per-step.mjs');
    const script = join(HERE, 'desktop-check.mjs');
    const every = talkSteps(readFileSync(script, 'utf8'));
    const all = every.filter(({ kind }) => (kind === 'shots' ? SHOTS : RECORD)).map(({ name }) => name);
    const names = ONLY.length ? all.filter(name => ONLY.includes(name)) : all;
    for (const name of ONLY) {
        if (every.some(talk => talk.name === name) && !all.includes(name)) console.log(`skip ${name}: it needs ${every.find(talk => talk.name === name).kind === 'shots' ? '--shots' : '--record'}`);
    }
    const timeoutMs = Number(arg('step-timeout', '600')) * 1000;
    mkdirSync(OUT, { recursive: true });
    for (const file of readdirSync(OUT)) {
        if (file.endsWith(`.${THEME}.png`) || file === `results.${THEME}.json` || file === '_sheet.png') rmSync(join(OUT, file), { force: true });
    }
    const outcomes = await runPerStep(names, name => spawnChild(script, childArgs(process.argv.slice(2), ['--only', name]), timeoutMs), { log: console.log });
    // The steps that are not talk steps run once, together, unless --only named talk steps alone.
    const rest = ONLY.filter(name => !every.some(talk => talk.name === name));
    let restCode = 0;
    if (!ONLY.length || rest.length) {
        restCode = await spawnChild(script, childArgs(process.argv.slice(2), ['--no-talk', ...(rest.length ? ['--only', rest.join(',')] : [])]));
        if (restCode) console.log(`FAIL the other steps: their process ended with code ${restCode}`);
    }
    if (SHEET) {
        for (const dir of [OUT, SHOTS].filter(Boolean)) {
            try {
                execFileSync(process.execPath, [join(HERE, 'shots-sheet.mjs'), dir], { stdio: 'inherit' });
            } catch {
                console.error(`No sheet for ${dir}`);
            }
        }
    }
    const lost = outcomes.filter(outcome => !outcome.ok);
    console.log(`\n${outcomes.length - lost.length} of ${outcomes.length} talk steps passed${lost.length ? `; failed: ${lost.map(outcome => outcome.name).join(', ')}` : ''}.`);
    process.exit(lost.length || restCode ? 1 : 0);
}

const require = createRequire(join(EXTENSION, 'package.json'));
const { _electron } = require('playwright-core');

const gitIn = (folder, ...args) => execFileSync('git', ['-c', 'user.name=Desktop Check', '-c', 'user.email=check@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', '-c', 'init.defaultBranch=main', ...args], { cwd: folder, encoding: 'utf8' });

/** A finished Teamboard run under Completed, with the tests its coverage names on disk and one commit of history. */
function addCompletedRun(project) {
    const teamboard = join(EXTENSION, 'apps', 'vscode', 'webview', 'src', 'spec-viewer', '__fixtures__', 'teamboard');
    const run = join(project, 'specs', '041-profile-photo-upload');
    cpSync(join(teamboard, '041-profile-photo-upload'), run, { recursive: true, filter: from => !/spec-context\.\w+\.json$/.test(from) });
    const context = JSON.parse(readFileSync(join(teamboard, '041-profile-photo-upload', 'spec-context.completed.json'), 'utf8'));
    writeFileSync(join(run, '.spec-context.json'), JSON.stringify(context, null, 2));
    for (const id of ['T001', 'T002', 'T003', 'T004', 'T005', 'T006']) tickTask(join(run, 'tasks.md'), id);
    // The tests the run's coverage names exist, so the Coverage region reads as it does after a real run.
    for (const file of new Set(Object.values(context.coverage ?? {}).flatMap(entry => entry.tests ?? []).map(test => String(test).split('::')[0]))) {
        mkdirSync(dirname(join(project, file)), { recursive: true });
        writeFileSync(join(project, file), '');
    }

    gitIn(project, 'init');
    gitIn(project, 'add', '-A');
    gitIn(project, 'commit', '-m', 'Teamboard with a finished run');
}

/** The demo specs the navigation checks walk: the four pinned ones, then the four the release-qa sandbox derives from them. Added only when those checks start, so every earlier step and picture sees the project it always did. */
function addDemoSpecs(project) {
    const specs = join(project, 'specs');
    for (const spec of ['_00_demo-specified', '_01_demo-planned', '_02_demo-tasked', '_03_demo-living']) {
        cpSync(join(EXTENSION, 'specs', spec), join(specs, spec), { recursive: true });
    }
    const rename = (folder, name, change = () => undefined) => {
        const file = join(specs, folder, '.spec-context.json');
        const context = JSON.parse(readFileSync(file, 'utf8'));
        context.specName = name;
        change(context);
        writeFileSync(file, JSON.stringify(context, null, 2));
        const spec = join(specs, folder, 'spec.md');
        writeFileSync(spec, readFileSync(spec, 'utf8').replace(/^# .*$/m, `# ${name}`));
    };
    cpSync(join(specs, '_02_demo-tasked'), join(specs, '_04_demo-related-docs'), { recursive: true });
    mkdirSync(join(specs, '_04_demo-related-docs', 'checklists'), { recursive: true });
    writeFileSync(join(specs, '_04_demo-related-docs', 'research.md'), '# Research\n\nDecision: keep storage in localStorage.\n');
    writeFileSync(join(specs, '_04_demo-related-docs', 'data-model.md'), '# Data model\n\n- Todo: id, title, done\n');
    writeFileSync(join(specs, '_04_demo-related-docs', 'checklists', 'requirements.md'), '# Requirements checklist\n\n- [x] CHK001 Every story has a test\n');
    rename('_04_demo-related-docs', 'Demo related docs');
    cpSync(join(specs, '_03_demo-living'), join(specs, '_05_demo-archived'), { recursive: true });
    rename('_05_demo-archived', 'Demo archived', context => { context.status = 'archived'; });
    cpSync(join(specs, '_01_demo-planned'), join(specs, '_06_empty-record'), { recursive: true });
    rename('_06_empty-record', 'Demo — Empty record', context => { context.history = []; delete context.stepHistory; });
    cpSync(join(specs, '_02_demo-tasked'), join(specs, '_07_links-demo'), { recursive: true });
    rename('_07_links-demo', 'Demo — Links');
    const links = join(specs, '_07_links-demo', 'spec.md');
    const [title, ...rest] = readFileSync(links, 'utf8').split('\n');
    writeFileSync(links, [
        title, '', '## Links', '',
        '- [Approach](plan.md#approach)', '- [Tasks](tasks.md)', '- [Far heading](#far-heading)',
        '- [Other spec](../_01_demo-planned/spec.md)', '- [Source file](../../src/App.tsx)', '- Missing file: `src/gone/Gone.tsx`', '- [Web link](https://speckit-companion.dev)', '',
        ...rest, '', '## Notes', '',
        ...Array.from({ length: 60 }, (_, i) => `Note line ${i + 1}: padding so the next heading starts off screen.`),
        '', '## Far heading', '', 'The Far heading link lands here.', '',
    ].join('\n'));
    mkdirSync(join(project, 'src'), { recursive: true });
    writeFileSync(join(project, 'src', 'App.tsx'), 'export function App() { return null; }\n');
}

function buildProject({ provider = 'claude', trust = false } = {}) {
    const root = mkdtempSync(join(tmpdir(), 'speckit-desktop-'));
    const project = SANDBOX ?? join(root, 'project');
    if (!SANDBOX) {
        const fixtures = join(EXTENSION, 'apps', 'vscode', 'tests', 'fixtures');
        mkdirSync(join(project, '.specify'), { recursive: true });
        for (const set of ['bug-reports', 'report-pages', 'idea-reports']) {
            const from = join(fixtures, set, '.specify');
            if (existsSync(from)) cpSync(from, join(project, '.specify'), { recursive: true });
        }
        for (const extension of ['bug', 'assess']) mkdirSync(join(project, '.specify', 'extensions', extension), { recursive: true });
        for (const spec of ['_00_demo-specified', '_02_demo-tasked', '627-bugs-ideas-panes']) {
            cpSync(join(EXTENSION, 'specs', spec), join(project, 'specs', spec), { recursive: true });
        }
        addCompletedRun(project);
        // The Workflow Builder draws the Companion pipeline only when the Companion spec-kit extension is in the project.
        const companion = join(project, '.specify', 'extensions', 'companion');
        mkdirSync(companion, { recursive: true });
        cpSync(join(EXTENSION, 'apps', 'speckit-extension', 'extension.yml'), join(companion, 'extension.yml'));
    }
    const theme = THEMES[THEME];
    if (theme?.extension) {
        const installed = join(homedir(), '.vscode', 'extensions');
        const folder = existsSync(installed) ? readdirSync(installed).filter(name => name.toLowerCase().startsWith(`${theme.extension}-`)).sort().pop() : undefined;
        if (!folder) throw new Error(`the ${theme.label} theme is not installed under ${installed}`);
        cpSync(join(installed, folder), join(root, 'extensions', folder), { recursive: true });
    }
    // Whatever a step sends goes to this stand-in, so nothing real runs and the terminal shows what was sent.
    const bin = join(root, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'claude'), `#!/bin/sh\nprintf "[sent to assistant] %s\\n" "$*"\nprintf "%s\\t%s\\0" "$PWD" "$*" >> "${join(root, 'sent.log')}"\n`);
    chmodSync(join(bin, 'claude'), 0o755);
    const zdotdir = join(root, 'zsh');
    mkdirSync(zdotdir);
    writeFileSync(join(zdotdir, '.zshrc'), `export PATH="${bin}:/usr/bin:/bin"\nPROMPT='$ '\n`);
    const user = join(root, 'user');
    mkdirSync(join(user, 'User'), { recursive: true });
    writeFileSync(join(user, 'User', 'settings.json'), JSON.stringify({
        'workbench.colorTheme': THEME_LABEL,
        'workbench.startupEditor': 'none',
        'workbench.secondarySideBar.defaultVisibility': 'hidden',
        'chat.commandCenter.enabled': false,
        // Under trust the folder opens restricted, with nothing asked, so the notice itself is what a step reads.
        'security.workspace.trust.enabled': trust,
        'security.workspace.trust.startupPrompt': 'never',
        'telemetry.telemetryLevel': 'off',
        'update.mode': 'none',
        'extensions.autoUpdate': false,
        // The fixture is a git repository only so drift can be read; the window stays as it was without one.
        'git.enabled': false,
        'window.dialogStyle': 'custom',
        'window.menuStyle': 'custom',
        // A shell that reads only this profile, so nothing puts a real assistant ahead of the stand-in on PATH.
        'terminal.integrated.profiles.osx': { check: { path: '/bin/zsh' } },
        'terminal.integrated.defaultProfile.osx': 'check',
        'terminal.integrated.profiles.linux': { check: { path: '/bin/zsh' } },
        'terminal.integrated.defaultProfile.linux': 'check',
        'terminal.integrated.env.osx': { ZDOTDIR: zdotdir },
        'terminal.integrated.env.linux': { ZDOTDIR: zdotdir },
        // The DOM renderer keeps the terminal's text readable from the page.
        'terminal.integrated.gpuAcceleration': 'off',
        // A step closes its terminal while the stand-in may still be printing; asking first would block every later step.
        'terminal.integrated.confirmOnKill': 'never',
        'terminal.integrated.confirmOnExit': 'never',
        ...(provider ? { 'speckit.aiProvider': provider } : {}),
        'speckit.views.steering.visible': false,
        'speckit.views.settings.visible': false,
        // A walked run would raise a step-complete toast over the crop.
        ...(FILM_WINDOW ? { 'speckit.notifications.stepComplete': false } : {}),
    }, null, 2));
    return { root, project, user, bin };
}

const results = [];
let app;
let page;

async function launch({ root, project, user, bin }, { trust = false } = {}) {
    if (VSIX) execFileSync(join(dirname(CODE), '..', 'Resources', 'app', 'bin', 'code'), [`--user-data-dir=${user}`, `--extensions-dir=${join(root, 'extensions')}`, '--install-extension', VSIX], { stdio: 'ignore' });
    app = await _electron.launch({
        executablePath: CODE,
        args: [
            project,
            ...(VSIX ? [] : [`--extensionDevelopmentPath=${EXTENSION}`]),
            `--user-data-dir=${user}`,
            `--extensions-dir=${join(root, 'extensions')}`,
            ...(trust ? [] : ['--disable-workspace-trust']),
            // A borrowed HOME has no login keychain; without this macOS asks to reset one on every launch.
            ...(HOME ? ['--use-mock-keychain', '--password-store=basic'] : []),
            '--skip-welcome',
            '--skip-release-notes',
            '--disable-updates',
            '--window-size=1680,1050',
            ...(FILM_WINDOW ? [`--force-device-scale-factor=${SCALE}`] : []),
        ],
        // In a sandbox, keep `specify` off the extension's PATH so opening the folder cannot run a preset command in it.
        ...(SANDBOX || HOME ? { env: { ...process.env, ...(SANDBOX ? { PATH: `${bin}:/usr/bin:/bin:/usr/sbin:/sbin` } : {}), ...(HOME ? { HOME } : {}) } } : {}),
        timeout: 60000,
    });
    page = await app.firstWindow();
    await page.waitForSelector('.monaco-workbench', { timeout: 60000 });
    if (FILM_WINDOW) await resize(SHOT_WINDOW);
}

async function resize({ width, height, maximize = false }) {
    await app.evaluate(({ BrowserWindow }, size) => {
        const window = BrowserWindow.getAllWindows()[0];
        if (window.isMaximized()) window.unmaximize();
        if (size.maximize) {
            // The whole screen: moved to its corner first, so the window never hangs off an edge.
            window.setPosition(0, 0);
            window.maximize();
            return;
        }
        window.setSize(size.width, size.height);
    }, { width, height, maximize });
    await page.waitForTimeout(500);
}

/** The install prompt sits over the top of a spec's Overview; dismissing it is remembered for the rest of the run. */
async function dismissInstallBanner() {
    const dismiss = webview().locator('#install-banner [data-action="dismissInstallBanner"]');
    if (await dismiss.first().isVisible().catch(() => false)) {
        await dismiss.first().click();
        await webview().locator('#install-banner').waitFor({ state: 'detached', timeout: 5000 });
    }
}

/**
 * Under --shots, saves <dir>/<name>.png at device scale factor 2; without the flag it does nothing.
 * target: 'window', 'editor', 'sidebar', 'panel', a locator, or a list of locators whose boxes are joined.
 * ratio crops the box to width / ratio, keeping its top (or its bottom with anchor: 'bottom').
 */
async function capture(name, { target = 'window', padding = 0, ratio, anchor = 'top', keepPointer = false, hover, within } = {}) {
    if (!SHOTS) return;
    await dismissInstallBanner();
    if (hover) await hover.hover();
    else if (!keepPointer) await page.mouse.move(2, 2);
    await page.waitForTimeout(400);
    const path = join(SHOTS, `${name}.png`);
    if (target === 'window') return void (await page.screenshot({ path }));
    const parts = { editor: '.part.editor', sidebar: '.part.sidebar', panel: '.part.panel' };
    const locators = (Array.isArray(target) ? target : [target]).map(one => (typeof one === 'string' ? page.locator(parts[one]) : one));
    const boxes = [];
    for (const locator of locators) {
        const box = await locator.first().boundingBox();
        if (!box) throw new Error(`nothing on screen to capture for "${name}"`);
        boxes.push(box);
    }
    const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
    const left = Math.max(0, Math.min(...boxes.map(box => box.x)) - padding);
    let top = Math.max(0, Math.min(...boxes.map(box => box.y)) - padding);
    const frame = within ? await page.locator(parts[within]).boundingBox() : { x: 0, y: 0, width: view.width, height: view.height };
    const right = Math.min(frame.x + frame.width, Math.max(...boxes.map(box => box.x + box.width)) + padding);
    let bottom = Math.min(frame.y + frame.height, Math.max(...boxes.map(box => box.y + box.height)) + padding);
    if (ratio && bottom - top > (right - left) / ratio) {
        if (anchor === 'bottom') top = bottom - (right - left) / ratio;
        else bottom = top + (right - left) / ratio;
    }
    if (hover) {
        await hover.hover();
        await page.waitForTimeout(300);
    }
    await page.screenshot({ path, clip: { x: Math.round(left), y: Math.round(top), width: Math.round(right - left), height: Math.round(bottom - top) } });
}

async function shot(name) {
    const file = join(OUT, `${name}.${THEME}.png`);
    await page.screenshot({ path: file });
    return file;
}

/** The document inside the newest webview: VS Code nests the page in two iframes. */
function webview() {
    return page.frameLocator('iframe.webview.ready').last().frameLocator('iframe#active-frame');
}

function pane(title) {
    return page.locator('.pane', { has: page.locator(`.pane-header h3.title:text-is("${title}")`) });
}

async function row(paneTitle, text) {
    const item = pane(paneTitle).locator('.monaco-list-row', { hasText: text }).first();
    await item.waitFor({ timeout: 15000 });
    return item;
}

async function command(title) {
    // Focus the workbench first: a key pressed while a webview has focus does not always reach it.
    await page.locator('.part.titlebar').click({ position: { x: 200, y: 8 } });
    await page.keyboard.press('F1');
    await page.locator('.quick-input-widget input').fill(`>${title}`);
    const first = page.locator('.quick-input-list .monaco-list-row').first();
    await first.waitFor();
    const label = (await first.innerText()).split('\n')[0];
    if (!label.includes(title)) throw new Error(`no command named "${title}", the palette offered "${label}"`);
    await page.keyboard.press('Enter');
}

/** One editor and no terminal, so the next step's webview is the only one. */
async function clear() {
    await command('View: Close All Editors');
    await command('Terminal: Kill All Terminals');
    await page.waitForTimeout(400);
}

async function terminalText(pattern) {
    const rows = page.locator('.xterm-rows').last();
    await rows.waitFor({ timeout: 15000 });
    // The capture window wraps a long command across rows, so it is read at the check's own width.
    if (FILM_WINDOW) await resize(CHECK_WINDOW);
    try {
        for (let tries = 0; tries < 40; tries++) {
            const text = (await rows.innerText()).replace(/\s+/g, ' ');
            if (pattern.test(text)) return text.match(/\[sent to assistant\][^❯$]*/)?.[0].trim().slice(0, 240) ?? text.slice(0, 240);
            await page.waitForTimeout(500);
        }
        throw new Error(`the terminal never showed ${pattern}`);
    } finally {
        if (FILM_WINDOW) await resize(SHOT_WINDOW);
    }
}

async function drag(from, to) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
}

/** Drags the side bar's edge so the side bar is this wide. */
async function sidebarWidth(width) {
    const box = await page.locator('.part.sidebar').boundingBox();
    const y = box.y + box.height / 2;
    await drag({ x: box.x + box.width, y }, { x: box.x + width, y });
}

/** Drags the top of the next pane up to just under this pane's last row, so no pane is mostly empty. */
async function fitPane(title, next) {
    const last = await pane(title).locator('.monaco-list-row').last().boundingBox();
    const below = await pane(next).boundingBox();
    const x = below.x + below.width / 2;
    await drag({ x, y: below.y }, { x, y: last.y + last.height + 10 });
}

/** Opens or closes side bar panes by their headers. */
async function setPanes(titles, open) {
    for (const title of titles) {
        const header = pane(title).locator('.pane-header');
        if ((await header.getAttribute('aria-expanded')) !== String(open)) await header.click();
    }
    await page.waitForTimeout(400);
}

/** Scrolls the viewer's page so the element sits at the top ('start'), middle ('center') or bottom ('end') of it, then `lower` pixels further down the page. */
async function scrollTo(locator, block = 'start', lower = 0) {
    await locator.first().evaluate((element, [where, by]) => {
        element.scrollIntoView({ block: where, behavior: 'instant' });
        let scroller = element.parentElement;
        while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
        (scroller ?? document.scrollingElement).scrollBy({ top: -by, behavior: 'instant' });
    }, [block, lower]);
}

/**
 * Records the whole window while `body` drives it, as <record dir>/<name>/. The frames bracket the move with a still at each end, so a cut has somewhere to land.
 * clip: a function returning the box ({ x, y, width, height }, window pixels) every frame is cut to, measured once the banner is gone.
 */
async function film(name, what, body, { clip } = {}) {
    let box;
    const recording = startRecording(RECORD, name, {
        surface: `A real VS Code window running the extension, ${THEME_LABEL} theme`,
        what,
        grab: file => page.screenshot({ path: file, ...(box ? { clip: box } : {}) }),
    });
    await dismissInstallBanner();
    await page.mouse.move(2, 2);
    if (clip) box = await clip();
    recording.clip = box;
    await recording.hold();
    await body(recording);
    await recording.hold();
    const facts = await recording.close();
    return `${facts.frames} frames at ${facts.fps} fps, ${facts.width}x${facts.height}`;
}

/** Scrolls the page the locator sits on to its end, one frame per step, at the recorded scroll speed. */
async function recordScroll(recording, inside, { most = 900 } = {}) {
    for (let frames = 0; frames < most; frames++) {
        const left = await inside.first().evaluate((element, by) => {
            let scroller = element.parentElement;
            while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
            scroller ??= document.scrollingElement;
            scroller.scrollBy({ top: by, behavior: 'instant' });
            return Math.round(scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
        }, SCROLL_PX_PER_FRAME);
        await recording.frame();
        if (left <= 0) return;
    }
    throw new Error(`the page under "${recording.name}" never reached its end`);
}

/** `needs: 'fixtures'` marks a step that reads the built-in project's own specs, bugs or ideas; --sandbox skips those. `needs: 'talk-sandbox'` marks a step that reads the Conduit talk sandbox (one with .talk/state.mjs); every other run skips those. `shots: true` marks a capture-only step, which runs under --shots alone; `record: true` a recording step, which runs under --record alone; `check: true` a release QA step, left out of a --shots or --record run. */
async function step(name, what, run, { needs, shots, record, check } = {}) {
    if (ONLY.length && !ONLY.includes(name)) return;
    if (check && FILM_WINDOW) return;
    if (NO_TALK && needs === 'talk-sandbox') return;
    if (shots && !SHOTS) return;
    if (record && !RECORD) return;
    if (SANDBOX && needs === 'fixtures') {
        results.push({ name, what, ok: true, skipped: true, note: 'skipped: needs the built-in project' });
        console.log(`skip ${name}: ${what} (skipped: needs the built-in project)`);
        return;
    }
    if (needs === 'talk-sandbox' && !(SANDBOX && existsSync(join(SANDBOX, '.talk', 'state.mjs')))) {
        results.push({ name, what, ok: true, skipped: true, note: 'skipped: needs the talk sandbox' });
        console.log(`skip ${name}: ${what} (skipped: needs the talk sandbox)`);
        return;
    }
    const result = { name, what, ok: false };
    try {
        result.note = (await run()) ?? '';
        result.ok = true;
    } catch (error) {
        result.note = String(error?.message ?? error).split('\n')[0];
    }
    result.shot = await shot(name).catch(() => undefined);
    results.push(result);
    console.log(`${result.ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${result.note ? ` (${result.note})` : ''}`);
}

async function expectText(locator, pattern) {
    await locator.first().waitFor({ timeout: 15000 });
    const text = (await locator.first().innerText()).trim();
    if (!pattern.test(text)) throw new Error(`expected ${pattern}, saw "${text.slice(0, 80)}"`);
    return text;
}

// Only this theme's pictures and results go; the other theme's stay beside them.
mkdirSync(OUT, { recursive: true });
for (const file of APPEND ? [] : readdirSync(OUT)) {
    if (file.endsWith(`.${THEME}.png`) || file === `results.${THEME}.json` || file === '_sheet.png') rmSync(join(OUT, file), { force: true });
}
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
if (RECORD) mkdirSync(RECORD, { recursive: true });

// The first-start picker only opens with no provider set, so it gets a window of its own.
if (SHOTS && !SANDBOX && (!ONLY.length || ONLY.includes('provider-picker'))) {
    const first = buildProject({ provider: null });
    try {
        await launch(first);
        await step('provider-picker', 'With no provider set, the first start asks which assistant to use', async () => {
            const picker = page.locator('.quick-input-widget');
            await expectText(picker.locator('.quick-input-title'), /Choose AI Provider/);
            await picker.locator('.monaco-list-row').first().waitFor({ timeout: 15000 });
            await capture('provider-picker', { target: picker });
            return `${await picker.locator('.monaco-list-row').count()} assistants listed`;
        }, { shots: true });
    } finally {
        await app?.close().catch(() => undefined);
        rmSync(first.root, { recursive: true, force: true });
    }
}

/** What the stand-in assistant was sent, oldest first, each with the folder its terminal ran in. */
const sentLog = ({ root }) => {
    try {
        return readFileSync(join(root, 'sent.log'), 'utf8').split('\0').filter(Boolean).map(entry => {
            const at = entry.indexOf('\t');
            return { folder: basename(entry.slice(0, at)), prompt: entry.slice(at + 1) };
        });
    } catch {
        return [];
    }
};

/** Waits for one more message to the assistant than there were, and returns it. */
async function nextSent(project, before) {
    for (let tries = 0; tries < 60; tries++) {
        const sent = sentLog(project);
        if (sent.length > before) return sent[sent.length - 1];
        await page.waitForTimeout(500);
    }
    throw new Error('nothing reached the assistant');
}

/** Runs release QA steps that need a window of their own, and opens it only when one of them was asked for. */
async function ownWindow(names, options, arrange, run) {
    if (SANDBOX || FILM_WINDOW || (ONLY.length && !names.some(name => ONLY.includes(name)))) return;
    const project = buildProject(options);
    try {
        const facts = arrange(project);
        await launch({ ...project, project: facts?.open ?? project.project }, options);
        const icon = page.locator('.activitybar a.action-label[aria-label^="SpecKit"]').first();
        await icon.click({ force: true, timeout: 120000 });
        // A click that lands while the window still starts can open nothing.
        const opened = page.locator('.activitybar .action-item.checked a.action-label[aria-label^="SpecKit"]');
        if (!(await opened.waitFor({ state: 'attached', timeout: 15000 }).then(() => true, () => false))) {
            console.log(`note ${names[0]}: the SpecKit icon needed a second click`);
            await icon.click({ force: true });
        }
        await run(project, facts);
    } catch (error) {
        // A window that never opened fails its own steps, and the rest of the run goes on.
        const note = `the window did not open: ${String(error?.message ?? error).split('\n')[0]}`;
        for (const name of names.filter(name => (!ONLY.length || ONLY.includes(name)) && !results.some(result => result.name === name))) {
            results.push({ name, what: name, ok: false, note });
            console.log(`FAIL ${name}: ${note}`);
        }
    } finally {
        await app?.close().catch(() => undefined);
        rmSync(project.root, { recursive: true, force: true });
    }
}

/** Clicks a button of the warning that names this text. */
async function answerWarning(text, button) {
    const toast = page.locator('.notifications-toasts .notification-list-item', { hasText: text }).first();
    await toast.waitFor({ timeout: 15000 });
    const said = (await toast.locator('.notification-list-item-message').innerText()).trim();
    if (button) await toast.locator('.monaco-button', { hasText: button }).first().click();
    return said;
}

await ownWindow(['restricted-notice', 'restricted-trust'], { trust: true }, () => undefined, async () => {
    await step('restricted-notice', 'An untrusted folder keeps the SpecKit icon, says what is off, and offers only Project Setup, which asks for trust', async () => {
        const text = await expectText(page.locator('.part.sidebar .welcome-view-content'), /This folder is in Restricted Mode, so SpecKit is off/);
        await page.locator('.part.sidebar .welcome-view-content .monaco-button', { hasText: 'Manage Workspace Trust' }).waitFor({ timeout: 5000 });
        for (const title of ['Bugs', 'Ideas', 'Steering']) {
            if (await pane(title).count()) throw new Error(`the ${title} pane shows in an untrusted folder`);
        }
        await page.locator('.part.titlebar').click({ position: { x: 200, y: 8 } });
        await page.keyboard.press('F1');
        await page.locator('.quick-input-widget input').fill('>SpecKit');
        await page.waitForTimeout(1200);
        // VS Code itself adds "Focus on Specs View" for every view that shows.
        const offered = (await page.locator('.quick-input-list .monaco-list-row').allInnerTexts()).filter(label => /^SpecKit( Companion)?:/.test(label.trim()) && !/^SpecKit: (Focus on |Project Setup)/.test(label.trim()));
        await page.keyboard.press('Escape');
        if (offered.length) throw new Error(`the palette offers ${offered.map(label => label.split('\n')[0]).join(', ')}`);
        await command('SpecKit: Project Setup');
        await page.locator('.notifications-toasts .notification-list-item', { hasText: 'Project setup needs a trusted folder' }).first().waitFor({ timeout: 10000 });
        await command('Notifications: Clear All Notifications');
        return text.replace(/\s+/g, ' ').slice(0, 160);
    }, { needs: 'fixtures', check: true });

    await step('restricted-trust', 'Manage Workspace Trust opens the trust page, and Trust fills the Specs list in the same window', async () => {
        await page.locator('.part.sidebar .welcome-view-content .monaco-button', { hasText: 'Manage Workspace Trust' }).click();
        const trust = page.locator('.workspace-trust-editor .monaco-button', { hasText: /^Trust$/ }).first();
        await trust.waitFor({ timeout: 15000 });
        await shot('restricted-trust-page');
        await trust.click();
        await row('Specs', 'Demo');
        await page.locator('.part.sidebar .welcome-view-content', { hasText: 'Restricted Mode' }).waitFor({ state: 'hidden', timeout: 15000 });
        await row('Bugs', 'cartTotal skips the first cart item');
        return `${await pane('Specs').locator('.monaco-list-row').count()} rows after Trust, no reload`;
    }, { needs: 'fixtures', check: true });
});

const SEVERAL = ['projects-rows', 'projects-plan-runs-there', 'projects-delete-keeps-twin', 'projects-new-spec', 'projects-builder', 'projects-folder-removed'];
const COMPANION_PROJECT = 'payments-api';
const STOCK_PROJECT = 'web-shop';

/** Two git repositories in one window, a Companion project and a stock Spec Kit one, each with its own specs/001-login. */
function addTwoProjects({ root }) {
    const folders = [COMPANION_PROJECT, STOCK_PROJECT].map(name => join(root, name));
    folders.forEach((folder, i) => {
        for (const part of ['templates', 'scripts', 'workflows', 'memory']) cpSync(join(EXTENSION, '.specify', part), join(folder, '.specify', part), { recursive: true });
        for (const skill of ['specify', 'plan', 'tasks', 'implement']) cpSync(join(EXTENSION, '.claude', 'skills', `speckit-${skill}`), join(folder, '.claude', 'skills', `speckit-${skill}`), { recursive: true });
        const login = join(folder, 'specs', '001-login');
        cpSync(join(EXTENSION, 'specs', '_00_demo-specified'), login, { recursive: true });
        const record = JSON.parse(readFileSync(join(login, '.spec-context.json'), 'utf8'));
        writeFileSync(join(login, '.spec-context.json'), JSON.stringify({ ...record, specName: 'Login', workflow: i === 0 ? 'companion' : 'speckit' }, null, 2));
        const extra = join(folder, 'specs', i === 0 ? '002-refunds' : '002-wish-list');
        cpSync(login, extra, { recursive: true });
        writeFileSync(join(extra, '.spec-context.json'), JSON.stringify({ ...record, specName: i === 0 ? 'Refunds' : 'Wish list', workflow: i === 0 ? 'companion' : 'speckit' }, null, 2));
    });
    cpSync(join(EXTENSION, 'apps', 'speckit-extension'), join(folders[0], '.specify', 'extensions', 'companion'), { recursive: true, filter: from => !/\/(tests|docs|assets|__pycache__)$/.test(from) });
    for (const folder of folders) {
        gitIn(folder, 'init');
        gitIn(folder, 'add', '-A');
        gitIn(folder, 'commit', '-m', 'Project');
    }
    const open = join(root, 'both.code-workspace');
    const openFolders = (names) => writeFileSync(open, JSON.stringify({ folders: names.map(path => ({ path })) }, null, 2));
    openFolders([COMPANION_PROJECT, STOCK_PROJECT]);
    return { open, openFolders, folders };
}

await ownWindow(['stock-add-companion'], {}, (project) => ({ open: addTwoProjects(project).folders[1] }), async () => {
    await step('stock-add-companion', 'A stock project asks once to add Companion, and Add to project sends the install command', async () => {
        await command('Notifications: Show Notifications');
        const ask = page.locator('.notifications-center .notification-list-item', { hasText: 'without SpecKit Companion' });
        await ask.first().waitFor({ timeout: 30000 });
        if ((await ask.count()) !== 1) throw new Error(`${await ask.count()} questions`);
        const buttons = (await ask.locator('.monaco-button').allInnerTexts()).map(text => text.trim()).filter(Boolean);
        await shot('stock-asks');
        await ask.locator('.monaco-button', { hasText: 'Add to project' }).click();
        // This window has no `specify`, so nothing installs: the command it would run is what the step reads.
        await terminalText(/specify extension add companion --from \S+companion\.zip/);
        await row('Bugs', "Install Spec Kit's bug extension");
        await row('Ideas', "Install Spec Kit's assess extension");
        return `asked once, with ${buttons.join(', ')}; sent the install command; Bugs and Ideas offer their install rows`;
    }, { needs: 'fixtures', check: true });
});

await ownWindow(SEVERAL, {}, addTwoProjects, async (project, { openFolders, folders: [companion, stock] }) => {
    const specs = () => pane('Specs').locator('.monaco-list-row');
    const projectRow = (name) => pane('Specs').locator('.monaco-list-row[aria-level="1"]', { hasText: name }).first();
    const openRow = async (locator, open = true) => {
        await locator.waitFor({ timeout: 15000 });
        if ((await locator.getAttribute('aria-expanded')) !== String(open)) await locator.locator('.monaco-tl-twistie').click();
        await page.waitForTimeout(500);
    };
    /** Opens one project down to its specs and closes the other, so a spec name is found under its own project. */
    const only = async (name) => {
        await openRow(projectRow(name === STOCK_PROJECT ? COMPANION_PROJECT : STOCK_PROJECT), false);
        await openRow(projectRow(name));
        await openRow(pane('Specs').locator('.monaco-list-row[aria-level="2"]', { hasText: 'Active' }).first());
    };
    const inline = async (name, action) => {
        await projectRow(name).hover();
        await projectRow(name).locator(`a.action-label[aria-label^="${action}"]`).click();
    };
    const changes = (folder) => gitIn(folder, 'status', '--porcelain').split('\n').map(line => line.slice(3)).filter(Boolean);
    const quiet = () => command('Notifications: Clear All Notifications').catch(() => undefined);

    await step('projects-rows', 'With two projects open the Specs list has one row each with its count, and a filter on a name leaves that project open', async () => {
        await projectRow(COMPANION_PROJECT).waitFor({ timeout: 30000 });
        const names = (await pane('Specs').locator('.monaco-list-row[aria-level="1"] .label-name').allInnerTexts()).map(text => text.trim());
        if (names.join('|') !== `${COMPANION_PROJECT} (2)|${STOCK_PROJECT} (2)`) throw new Error(`rows: ${names.join(', ')}`);
        await openRow(projectRow(STOCK_PROJECT));
        await pane('Specs').locator('.monaco-list-row', { hasText: 'Get Companion' }).first().waitFor({ timeout: 10000 });
        await shot('projects-rows-open');
        await pane('Specs').locator('.pane-header').hover();
        await pane('Specs').locator('.pane-header a.action-label[aria-label^="Filter"]').click();
        await page.locator('.quick-input-widget input').fill('web');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(1500);
        const left = (await pane('Specs').locator('.monaco-list-row[aria-level="1"] .label-name').allInnerTexts()).map(text => text.trim());
        const opened = await projectRow(STOCK_PROJECT).getAttribute('aria-expanded');
        await command('Clear Filter');
        await page.waitForTimeout(1000);
        if (left.length !== 1 || !left[0].startsWith(STOCK_PROJECT) || opened !== 'true') throw new Error(`filtered to ${left.join(', ')}, expanded ${opened}`);
        return names.join(', ');
    }, { needs: 'fixtures', check: true });

    await step('projects-plan-runs-there', 'Plan on a spec of the second project runs in the second project\'s folder', async () => {
        await only(STOCK_PROJECT);
        await (await row('Specs', 'Login')).click();
        await webview().locator('.step-tab').first().waitFor({ timeout: 15000 });
        const before = sentLog(project).length;
        await webview().locator('footer.actions button', { hasText: /^Run plan$/ }).click();
        const { folder, prompt } = await nextSent(project, before);
        if (folder !== STOCK_PROJECT) throw new Error(`the command ran in ${folder}`);
        if (!/plan\b/.test(prompt)) throw new Error(`sent "${prompt.slice(0, 80)}"`);
        await page.waitForTimeout(1000);
        const elsewhere = changes(companion);
        if (elsewhere.length) throw new Error(`${COMPANION_PROJECT} changed too: ${elsewhere.join(', ')}`);
        return `${prompt.split('\n')[0].slice(0, 80)} in ${folder}`;
    }, { needs: 'fixtures', check: true });

    await step('projects-delete-keeps-twin', 'Delete names the project it deletes from, and the other project keeps its spec of the same name', async () => {
        await clear();
        await only(STOCK_PROJECT);
        const login = await row('Specs', 'Login');
        await login.hover();
        await login.locator('a.action-label[aria-label^="More Actions"]').click();
        await page.locator('.context-view .monaco-menu .action-label', { hasText: /^Delete/ }).first().click();
        const asked = page.locator('.notifications-toasts .notification-list-item', { hasText: 'Delete spec' }).first();
        await asked.waitFor({ timeout: 10000 });
        await shot('projects-delete-asks');
        const said = await answerWarning('Delete spec', 'Delete');
        for (let tries = 0; tries < 20 && existsSync(join(stock, 'specs', '001-login')); tries++) await page.waitForTimeout(500);
        if (existsSync(join(stock, 'specs', '001-login'))) throw new Error('the spec is still on disk');
        if (!existsSync(join(companion, 'specs', '001-login', 'spec.md'))) throw new Error(`${COMPANION_PROJECT} lost its own 001-login`);
        if (!said.includes(STOCK_PROJECT)) throw new Error(`asked "${said}"`);
        return said;
    }, { needs: 'fixtures', check: true });

    await step('projects-new-spec', 'New Spec opens on the project of its row, keeps text and image when the project changes, and runs in the project chosen', async () => {
        await clear();
        await quiet();
        await inline(STOCK_PROJECT, 'New Spec');
        const choice = webview().locator('#projectChoices');
        await choice.waitFor({ timeout: 15000 });
        const shown = () => choice.evaluate(select => select.selectedOptions[0]?.textContent);
        for (let tries = 0; tries < 20 && !(await shown()); tries++) await page.waitForTimeout(250);
        if ((await shown()) !== STOCK_PROJECT) throw new Error(`New Spec opened on ${await shown()}`);
        const text = 'Let a customer refund part of an order.';
        await webview().locator('#specContent').fill(text);
        await webview().locator('#specContent').evaluate(async (area) => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 40;
            canvas.getContext('2d').fillRect(0, 0, 40, 40);
            const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
            const data = new DataTransfer();
            data.items.add(new File([blob], 'refund.png', { type: 'image/png' }));
            area.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
        });
        await webview().locator('.image-thumbnail').first().waitFor({ timeout: 10000 });
        const flows = () => webview().locator('#workflowChoices option').allTextContents();
        const before = (await flows()).join(', ');
        await shot('projects-new-spec-stock');
        await choice.selectOption({ label: COMPANION_PROJECT });
        await page.waitForTimeout(1500);
        const after = (await flows()).join(', ');
        await shot('projects-new-spec-companion');
        if ((await webview().locator('#specContent').inputValue()) !== text) throw new Error('the text was lost');
        if ((await webview().locator('.image-thumbnail').count()) !== 1) throw new Error('the image was lost');
        const sent = sentLog(project).length;
        await webview().locator('#submitBtn').click();
        const { folder, prompt } = await nextSent(project, sent);
        if (folder !== COMPANION_PROJECT) throw new Error(`Create Spec ran in ${folder}`);
        return `workflows "${before}" then "${after}"; ${prompt.split('\n')[0].slice(0, 60)} in ${folder}`;
    }, { needs: 'fixtures', check: true });

    await step('new-spec-workflow', 'New Spec names the workflow the project is on, and Change workflow opens the builder there', async () => {
        await clear();
        await quiet();
        const config = join(companion, '.specify', 'companion.yml');
        const saved = join(companion, '.specify', 'companion', 'workflows', 'turbo.yml');
        mkdirSync(dirname(saved), { recursive: true });
        cpSync(join(EXTENSION, 'apps/speckit-extension/workflows/presets/turbo.yml'), saved);
        writeFileSync(config, 'workflow: "turbo"\n');
        try {
            await inline(COMPANION_PROJECT, 'New Spec');
            const line = webview().locator('#workflowPitch', { hasText: 'This project is set to the turbo workflow, which is not built yet.' });
            await line.waitFor({ timeout: 15000 });
            const picked = await webview().locator('#workflowChoices').evaluate(select => select.selectedOptions[0]?.textContent);
            await shot('new-spec-workflow');
            if (picked !== 'SpecKit Companion · turbo') throw new Error(`the menu says "${picked}"`);
            await line.getByRole('button', { name: 'Change workflow' }).click();
            await webview().locator('.builder-project-name', { hasText: COMPANION_PROJECT }).waitFor({ timeout: 20000 });
            const active = (await webview().getByRole('button', { name: /^Workflow: / }).first().innerText()).trim();
            if (!active.startsWith('turbo')) throw new Error(`the builder shows "${active}"`);
            return `${picked}; the builder opens on turbo`;
        } finally {
            rmSync(config);
            rmSync(saved);
        }
    }, { needs: 'fixtures', check: true });

    await step('projects-builder', 'The Workflow Builder opens on its row\'s project, a stock project has no Build, and Build changes only the project chosen', async () => {
        await clear();
        await quiet();
        for (const folder of [companion, stock]) {
            gitIn(folder, 'add', '-A');
            gitIn(folder, 'commit', '--allow-empty', '-m', 'Before the build');
        }
        await inline(STOCK_PROJECT, 'Open Workflow Builder');
        const name = webview().locator('.builder-project-name');
        await name.waitFor({ timeout: 20000 });
        if ((await name.innerText()).trim() !== STOCK_PROJECT) throw new Error(`the builder opened on ${await name.innerText()}`);
        await page.waitForTimeout(800);
        if (await webview().locator('button', { hasText: /^Build( again)?$/ }).count()) throw new Error('a stock project offers Build');
        writeFileSync(join(companion, '.specify', 'companion.yml'), 'commands:\n  plan:\n    hooks:\n      after:\n        handoff:\n          - { type: prompt, text: "Say hello from the payments project." }\n');
        await webview().locator('.builder-project .pb-menu-trigger, .builder-project button').first().click();
        const option = webview().locator('.pb-menu-list [role^="menuitem"]', { hasText: COMPANION_PROJECT }).first();
        await option.waitFor({ timeout: 5000 });
        await shot('projects-builder-menu');
        await option.click();
        await webview().locator('.builder-project-name', { hasText: COMPANION_PROJECT }).waitFor({ timeout: 15000 });
        const build = webview().locator('button.builder-build, .builder-bar button', { hasText: /^Build$/ }).first();
        await build.waitFor({ timeout: 20000 });
        await build.click();
        await build.waitFor({ state: 'detached', timeout: 60000 });
        await page.waitForTimeout(1500);
        const own = changes(companion);
        const other = changes(stock);
        if (!own.some(file => /speckit\.companion\.plan\.md$/.test(file))) throw new Error(`the build left ${own.join(', ') || 'nothing'} in ${COMPANION_PROJECT}`);
        if (other.length) throw new Error(`the build touched ${STOCK_PROJECT}: ${other.join(', ')}`);
        return `${own.length} files changed in ${COMPANION_PROJECT}, none in ${STOCK_PROJECT}`;
    }, { needs: 'fixtures', check: true });

    await step('projects-folder-removed', 'When the chosen project leaves the window, New Spec and the Workflow Builder move to the one still open and say so, and the project rows go', async () => {
        await clear();
        await quiet();
        await inline(STOCK_PROJECT, 'Open Workflow Builder');
        await webview().locator('.builder-project-name', { hasText: STOCK_PROJECT }).waitFor({ timeout: 20000 });
        await inline(STOCK_PROJECT, 'New Spec');
        await webview().locator('#projectChoices').waitFor({ timeout: 15000 });
        await page.waitForTimeout(1000);
        openFolders([COMPANION_PROJECT]);
        const spec = await answerWarning('The new spec will go to');
        const builder = await answerWarning('The Workflow Builder shows');
        await shot('projects-folder-removed-says');
        for (const said of [spec, builder]) {
            if (!said.includes(`${STOCK_PROJECT} is no longer open`) || !said.includes(COMPANION_PROJECT)) throw new Error(`said "${said}"`);
        }
        await page.waitForTimeout(1500);
        if (await webview().locator('#projectSelector').isVisible()) throw new Error('New Spec still shows Project with one project open');
        const first = (await specs().first().locator('.label-name').innerText()).trim();
        if (/payments-api/.test(first)) throw new Error('the list still groups by project');
        return `${spec} ${builder} First row: ${first}`;
    }, { needs: 'fixtures', check: true });
});

const built = buildProject();
const { root } = built;

try {
    await launch(built);
    // A loaded machine can take well over 30s to activate the extension in a fresh window.
    await page.locator('.activitybar a.action-label[aria-label^="SpecKit"]').first().click({ force: true, timeout: 120000 });
    const sidebar = (await page.locator('.part.sidebar').boundingBox())?.width ?? 300;
    /** Drags the side bar out until the editor column is about this wide. */
    const editorWidth = async (width) => {
        const window = await page.evaluate(() => innerWidth);
        const activity = (await page.locator('.part.activitybar').boundingBox())?.width ?? 48;
        await sidebarWidth(window - activity - width);
    };

    await step('sidebar-panes', 'Specs, Bugs and Ideas each have a pane with rows', async () => {
        await row('Specs', 'Demo');
        await row('Bugs', 'cartTotal skips the first cart item');
        await row('Ideas', 'Saved filters');
        if (SHOTS) {
            const width = (await page.locator('.part.sidebar').boundingBox()).width;
            await sidebarWidth(540);
            await fitPane('Specs', 'Bugs');
            await fitPane('Bugs', 'Ideas');
            await capture('sidebar-panes', { target: [pane('Specs'), pane('Bugs'), pane('Ideas').locator('.monaco-list-row').last()] });
            await sidebarWidth(width);
        }
        const groups = await pane('Bugs').locator('.monaco-list-row').allInnerTexts();
        return groups.filter(text => /\(\d+\)/.test(text)).map(text => text.trim().split('\n')[0]).join(', ');
    }, { needs: 'fixtures' });

    await step('shot-sidebar-hover', 'Hovering a spec shows Resume and More Actions on its row, and More Actions opens its menu', async () => {
        const item = await row('Specs', 'Demo — Tasked');
        await item.hover();
        const more = item.locator('a.action-label[aria-label^="More Actions"]');
        await more.waitFor({ timeout: 5000 });
        const specs = [pane('Specs').locator('.pane-header'), pane('Specs').locator('.monaco-list-row').last()];
        await capture('sidebar-hover', { target: specs, hover: item });
        await item.hover();
        await more.click();
        try {
            const menu = page.locator('.context-view .monaco-menu').first();
            await menu.waitFor({ timeout: 5000 });
            const entries = (await menu.locator('.action-label').allInnerTexts()).map(text => text.trim()).filter(Boolean);
            if (!entries.some(entry => entry.startsWith('Set Status'))) throw new Error(`the menu lists ${JSON.stringify(entries)}`);
            await capture('sidebar-more-actions', { target: [...specs, menu], padding: 8, hover: menu.locator('.action-label').first() });
            return entries.join(', ');
        } finally {
            await page.keyboard.press('Escape');
        }
    }, { needs: 'fixtures', shots: true });

    await step('bug-story', 'A bug opens on its Story page', async () => {
        const bug = await row('Bugs', 'cartTotal skips the first cart item');
        await bug.click();
        // The first click after startup can select the row and open nothing; a second one tells that apart from a broken page.
        const opened = await page.locator('.part.editor .tab').first().waitFor({ timeout: 5000 }).then(() => true, () => false);
        if (!opened) await bug.click();
        const lead = `${await expectText(webview().locator('.rp-lead'), /Fixed and verified\./)}${opened ? '' : ' (opened on the second click)'}`;
        await capture('bug-story-verified', { target: 'editor', ratio: 3 / 2 });
        await capture('sidebar-and-story', { target: 'window' });
        return lead;
    }, { needs: 'fixtures' });

    await step('bug-report-tab', 'The Assessment tab shows the raw report', async () => {
        await webview().locator('.step-tab', { hasText: 'Assessment' }).click();
        await webview().locator('[aria-current="page"]', { hasText: 'Assessment' }).first().waitFor({ timeout: 15000 });
        await webview().locator('.rp-step').first().waitFor({ state: 'detached', timeout: 15000 });
        return expectText(webview().locator('#markdown-content h2').first(), /Report|Symptom/);
    }, { needs: 'fixtures' });

    await step('bug-test-failed', 'A bug whose test failed says the fix did not hold', async () => {
        await clear();
        await (await row('Bugs', 'promo code discount')).click();
        const lead = await expectText(webview().locator('.rp-lead'), /The fix did not hold\./);
        await capture('bug-story-failed', { target: 'editor', ratio: 3 / 2 });
        if (SHOTS) {
            await scrollTo(webview().locator('.rp-step', { hasText: 'How it was verified' }));
            await capture('bug-story-failed-checks', { target: 'editor', ratio: 3 / 2 });
        }
        return lead;
    }, { needs: 'fixtures' });

    await step('bug-next-step', 'Fix bug sends its command to the assistant', async () => {
        await webview().locator('footer.actions button', { hasText: /^Fix bug$/ }).click();
        return terminalText(/\[sent to assistant\].*speckit[-.]bug[-.]fix/);
    }, { needs: 'fixtures' });

    await step('idea-decision', 'A decided idea opens on its decision page', async () => {
        await clear();
        await (await row('Ideas', 'Saved filters')).click();
        await expectText(webview().locator('.rp-lead'), /^Go\./);
        await capture('idea-decision', { target: 'editor', ratio: 3 / 2 });
        if (SHOTS) {
            await scrollTo(webview().locator('#markdown-content :is(h2, h3)', { hasText: 'Scorecard' }));
            await capture('idea-scorecard', { target: 'editor', ratio: 3 / 2 });
        }
        return `${await webview().locator('.rp-score > li').count()} scorecard rows`;
    }, { needs: 'fixtures' });

    await step('idea-assessing', 'An idea still being assessed opens on its latest stage', async () => {
        await clear();
        await (await row('Ideas', 'Offline')).click();
        await webview().locator('.step-tab.current, .step-tab[aria-current]').first().waitFor({ timeout: 15000 });
        if (await webview().locator('.rp-lead').count()) throw new Error('a decision page showed for an undecided idea');
        await capture('idea-assessing', { target: 'editor', ratio: 16 / 9 });
        return (await webview().locator('.step-tab[disabled]').count()) + ' stages disabled';
    }, { needs: 'fixtures' });

    await step('new-bug', 'New Bug opens the create screen', async () => {
        await clear();
        await pane('Bugs').locator('.pane-header').hover();
        await pane('Bugs').locator('.pane-header a.action-label[aria-label^="New Bug"]').click();
        await webview().locator('textarea').first().waitFor({ timeout: 15000 });
        await webview().locator('textarea').first().fill('The export button does nothing on Safari.');
        await capture('new-bug', { target: 'editor' });
    }, { needs: 'fixtures' });

    await step('tasks-other-actions', 'Other actions on the Tasks tab offers Create GitHub issues', async () => {
        await clear();
        await (await row('Specs', 'Demo — Tasked')).click();
        await webview().locator('.step-tab', { hasText: 'Tasks' }).click();
        await webview().locator('footer.actions button', { hasText: 'Other actions' }).click();
        const menu = await expectText(webview().locator('.action-menu'), /Create GitHub issues/);
        await capture('tasks-other-actions', { target: 'editor', ratio: 16 / 9, anchor: 'bottom' });
        await capture('other-actions-menu', { target: [webview().locator('.action-menu'), webview().locator('footer.actions')], padding: 16 });
        return menu;
    }, { needs: 'fixtures' });

    await step('create-issues-confirm', 'Create GitHub issues asks before it sends', async () => {
        await webview().locator('.action-menu button', { hasText: 'Create GitHub issues' }).click();
        const text = await expectText(page.locator('.monaco-dialog-box'), /Create a GitHub issue for every task/);
        await capture('create-issues-confirm', { target: page.locator('.monaco-dialog-box'), padding: 40 });
        return text.split('\n')[0];
    }, { needs: 'fixtures' });

    await step('create-issues-cancel', 'Cancel sends nothing', async () => {
        await page.locator('.monaco-dialog-box .monaco-button', { hasText: 'Cancel' }).click();
        await page.locator('.monaco-dialog-box').waitFor({ state: 'detached', timeout: 5000 });
    }, { needs: 'fixtures' });

    await step('converge-button', 'A finished spec offers Converge in the footer', async () => {
        await clear();
        await (await row('Specs', 'Completed')).click();
        await (await row('Specs', 'Bugs And Ideas Panes')).click();
        const button = await expectText(webview().locator('footer.actions button', { hasText: /^Converge$/ }), /Converge/);
        await capture('converge-footer', { target: 'editor', ratio: 16 / 9, anchor: 'bottom' });
        await capture('footer-converge', { target: webview().locator('footer.actions'), padding: 10 });
        return button;
    }, { needs: 'fixtures' });

    await step('converge-sends', 'Converge sends the command and names the spec', async () => {
        await webview().locator('footer.actions button', { hasText: /^Converge$/ }).click();
        const sent = await terminalText(/\[sent to assistant\].*converge/i);
        await capture('converge-terminal', { target: page.locator('.editor-group-container').last(), ratio: 16 / 9 });
        await capture('converge-sent', { target: 'editor', ratio: 16 / 9 });
        return sent;
    }, { needs: 'fixtures' });

    await step('joined-paragraph', 'A wrapped paragraph is one paragraph with one comment button', async () => {
        await clear();
        await (await row('Specs', 'Demo — Specified')).click();
        await webview().locator('.step-tab', { hasText: 'Specification' }).click();
        const joined = webview().locator('.line[data-line-end]');
        await joined.first().waitFor({ timeout: 15000 });
        if (SHOTS) {
            await scrollTo(joined, 'center');
            await joined.first().hover();
            await capture('joined-paragraph', { target: 'editor', ratio: 16 / 9, anchor: 'bottom', keepPointer: true });
        }
        return `${await joined.count()} joined paragraph(s)`;
    }, { needs: 'fixtures' });

    await step('tasks-no-blank-band', 'No blank band above the first phase of the tasks page', async () => {
        await clear();
        await (await row('Specs', 'Demo — Tasked')).click();
        await webview().locator('.step-tab', { hasText: 'Tasks' }).click();
        await webview().locator('.lg-phase-head').first().waitFor({ timeout: 15000 });
        // The summary and the tasks file's own intro sit above the first phase; only empty space between blocks counts.
        const gap = await webview().locator('#markdown-content').evaluate((content) => {
            const blocks = [...content.children].filter((e) => e.getBoundingClientRect().height > 0);
            const end = blocks.findIndex((e) => e.matches('.lg-phase') || e.querySelector('.lg-phase-head'));
            if (end < 1) return -1;
            let widest = 0;
            for (let i = 1; i <= end; i++) widest = Math.max(widest, blocks[i].getBoundingClientRect().top - blocks[i - 1].getBoundingClientRect().bottom);
            return Math.round(widest);
        });
        if (gap < 0) throw new Error('the first phase is not a top-level block of the page');
        if (gap > 80) throw new Error(`a ${gap}px blank band sits above the first phase`);
        return `widest gap above the first phase: ${gap}px`;
    }, { needs: 'fixtures' });

    await step('report-header-line', 'A report tab opens with one line of facts, not a bullet list', async () => {
        await clear();
        await (await row('Bugs', 'cartTotal skips the first cart item')).click();
        await webview().locator('.step-tab', { hasText: 'Assessment' }).click();
        await webview().locator('[aria-current="page"]', { hasText: 'Assessment' }).first().waitFor({ timeout: 15000 });
        await webview().locator('.rp-step').first().waitFor({ state: 'detached', timeout: 15000 });
        const line = await expectText(webview().locator('#markdown-content .rp-strip'), /Valid[\s\S]*High severity[\s\S]*Oct 1, 2026 · pasted text/);
        const body = await webview().locator('#markdown-content').innerText();
        if (/Slug\s*:/.test(body)) throw new Error('the slug bullet is still shown');
        await capture('report-header', { target: 'editor', ratio: 16 / 9 });
        return line;
    }, { needs: 'fixtures' });

    await step('answer-open-question', 'An open question has an Answer button', async () => {
        const question = webview().locator('.rp-question').first();
        await question.scrollIntoViewIfNeeded();
        await expectText(question.locator('.rp-question__answer'), /^Answer$/);
        await question.locator('.rp-question__answer').click();
        await webview().locator('textarea').first().fill('No. The wrong totals never reached an order: checkout recomputes them on the server.');
        if (SHOTS) {
            await scrollTo(webview().locator('.rp-question'), 'center');
            await capture('answer-open-question', { target: 'editor' });
        }
    }, { needs: 'fixtures' });

    await step('answer-sends', 'Sending an answer asks the assistant to fill in that one report, not to re-run the stage', async () => {
        await webview().locator('.editor-add', { hasText: 'Send' }).click();
        await expectText(webview().locator('.rp-question__sent'), /Sent\. Waiting for the document to be updated/);
        return terminalText(/\[sent to assistant\] Update\b/);
    }, { needs: 'fixtures' });

    for (const tab of ['Overview', 'Specification', 'Plan', 'Tasks']) {
        await step(`shot-tab-${tab.toLowerCase()}`, `The ${tab} tab of the tasked demo spec is on screen`, async () => {
            await clear();
            await (await row('Specs', 'Demo — Tasked')).click();
            const entry = webview().locator(tab === 'Overview' ? '.rail-overview' : '.step-tab', { hasText: tab }).first();
            await entry.click();
            await webview().locator('[aria-current="page"]', { hasText: tab }).first().waitFor({ timeout: 15000 });
            await page.waitForTimeout(1200);
            await capture(`tab-${tab.toLowerCase()}`, { target: 'editor', ratio: 16 / 9 });
        }, { needs: 'fixtures', shots: true });
    }

    await step('shot-rich-specs', 'Finished specs from this repository: the stories as cards, the tasks with their files, the Overview, and a fuller sidebar', async () => {
        for (const spec of ['597-activation-funnel', '599-pipeline-doctor', '606-living-spec-validation', '609-living-spec-navigation', '620-converge-step', '634-stock-hooks-only']) {
            cpSync(join(EXTENSION, 'specs', spec), join(built.project, 'specs', spec), { recursive: true });
        }
        await clear();
        const completed = await row('Specs', 'Completed');
        if ((await completed.getAttribute('aria-expanded')) === 'false') await completed.click();
        await (await row('Specs', 'Capture Plain SpecKit Runs')).click();
        const open = async (tab) => {
            await webview().locator(tab === 'Overview' ? '.rail-overview' : '.step-tab', { hasText: tab }).first().click();
            await webview().locator('[aria-current="page"]', { hasText: tab }).first().waitFor({ timeout: 15000 });
            await page.waitForTimeout(1200);
        };
        await open('Specification');
        await scrollTo(webview().locator('h2', { hasText: /User (Scenarios|stories)/ }), 'start', 24);
        await page.waitForTimeout(300);
        await capture('rich-spec-stories', { target: 'editor', ratio: 16 / 9 });
        await scrollTo(webview().locator('.lg-sp-scn'), 'start', 130);
        await page.waitForTimeout(300);
        await capture('rich-spec-scenarios', { target: 'editor', ratio: 16 / 9 });
        // One component per crop, for the docs page that maps each markdown part to what the viewer draws.
        const part = async (name, target) => {
            await command('Notifications: Clear All Notifications').catch(() => undefined);
            await scrollTo(Array.isArray(target) ? target[0] : target, 'start', 24);
            await page.waitForTimeout(300);
            await capture(name, { target, padding: 16, within: 'editor' });
        };
        const story = webview().locator('.lg-sp-story').first();
        await part('file-story-card', [story.locator('.lg-sp-lane'), story.locator('.lg-sp-test')]);
        await part('file-scenarios', story.locator('.lg-sp-scn').first());
        const reqs = webview().locator('.lg-sp-req');
        await part('file-requirements', [reqs.first(), reqs.nth(3)]);
        await open('Tasks');
        await scrollTo(webview().locator('.lg-phase[data-phase="1"]'), 'start', 24);
        await page.waitForTimeout(300);
        await capture('rich-spec-tasks', { target: 'editor', ratio: 16 / 9 });
        const phases = webview().locator('.lg-phase-head');
        await part('file-phases', [phases.first(), phases.nth(4)]);
        await webview().locator('.step-child:text-is("Research")').first().click();
        const decision = webview().locator('.lg-decision').nth(1);
        await decision.waitFor({ timeout: 15000 });
        const turned = decision.locator('details.lg-turned summary').first();
        if (await turned.count()) await turned.click();
        await part('file-decision', decision);
        await open('Overview');
        await scrollTo(webview().locator('.dossier-intent'), 'start', 60);
        await page.waitForTimeout(300);
        await capture('rich-overview', { target: 'editor', ratio: 16 / 9 });
        const verified = webview().locator('.dossier-section[aria-label="Checks"]').first();
        if (await verified.isVisible().catch(() => false)) {
            await scrollTo(verified, 'start', 24);
            await page.waitForTimeout(300);
            await capture('rich-overview-verified', { target: 'editor', ratio: 16 / 9 });
        }
        // The side bar is too short for every pane's rows at once, so each pane goes in its own picture, all at one width.
        const settings = join(built.user, 'User', 'settings.json');
        const before = readFileSync(settings, 'utf8');
        const constitution = join(built.project, '.specify', 'memory', 'constitution.md');
        if (!existsSync(constitution)) {
            mkdirSync(dirname(constitution), { recursive: true });
            writeFileSync(constitution, '# Teamboard Constitution\n\n## Core Principles\n\n### I. Tests come first\nEvery change ships with a test that fails without it.\n');
        }
        // The Steering pane lists what a real project carries: spec-kit's templates and scripts, the provider's steering file and its skills.
        for (const folder of ['templates', 'scripts']) cpSync(join(EXTENSION, '.specify', folder), join(built.project, '.specify', folder), { recursive: true });
        writeFileSync(join(built.project, 'CLAUDE.md'), '# Teamboard\n\nRun the tests before every commit.\n');
        for (const skill of ['speckit-specify', 'speckit-plan', 'speckit-tasks', 'speckit-implement']) {
            if (existsSync(join(EXTENSION, '.claude', 'skills', skill))) cpSync(join(EXTENSION, '.claude', 'skills', skill), join(built.project, '.claude', 'skills', skill), { recursive: true });
        }
        writeFileSync(settings, JSON.stringify({ ...JSON.parse(before), 'speckit.views.steering.visible': true }, null, 2));
        const width = (await page.locator('.part.sidebar').boundingBox()).width;
        try {
            await pane('Steering').waitFor({ timeout: 15000 });
            await sidebarWidth(400);
            const panes = ['Specs', 'Bugs', 'Ideas', 'Steering'];
            const alone = async (title, name) => {
                await setPanes(panes.filter(other => other !== title), false);
                await setPanes([title], true);
                await capture(name, { target: [pane(title).locator('.pane-header'), pane(title).locator('.monaco-list-row').last()] });
            };
            await alone('Specs', 'rich-sidebar-specs');
            await alone('Bugs', 'rich-sidebar-bugs');
            await alone('Ideas', 'rich-sidebar-ideas');
            await setPanes(panes.filter(other => other !== 'Steering'), false);
            await setPanes(['Steering'], true);
            // Open the groups a reader cares about; the User group stays shut because it reads the real home folder.
            for (const label of ['Companion', 'Claude Code', 'Project', 'Skills', 'SpecKit Project Files', 'Templates']) {
                const item = pane('Steering').locator('.monaco-list-row', { has: page.locator(`.label-name:text-is("${label}")`) }).first();
                if (!(await item.isVisible().catch(() => false))) continue;
                if ((await item.getAttribute('aria-expanded')) === 'false') {
                    await item.click();
                    await page.keyboard.press('ArrowRight');
                    await page.waitForTimeout(600);
                }
            }
            await capture('rich-sidebar-steering', { target: [pane('Steering').locator('.pane-header'), pane('Steering').locator('.monaco-list-row').last()] });
        } finally {
            await setPanes(['Steering'], false).catch(() => undefined);
            await setPanes(['Specs', 'Bugs', 'Ideas'], true).catch(() => undefined);
            await sidebarWidth(width);
            writeFileSync(settings, before);
        }
        return 'rich-spec-stories, rich-spec-scenarios, rich-spec-tasks, rich-overview, rich-overview-verified, rich-sidebar-specs, rich-sidebar-bugs, rich-sidebar-ideas, rich-sidebar-steering';
    }, { needs: 'fixtures', shots: true });

    await step('shot-overview-regions', 'Each region of a finished run\'s Overview is on the page', async () => {
        await clear();
        // The list draws only the rows on screen, so the Specs pane gets the whole side bar while the row is found.
        await setPanes(['Bugs', 'Ideas'], false);
        const completed = await row('Specs', 'Completed');
        if ((await completed.getAttribute('aria-expanded')) === 'false') await completed.click();
        await (await row('Specs', 'Profile photo upload')).click();
        await setPanes(['Bugs', 'Ideas'], true);
        await webview().locator('.rail-overview').first().click();
        const regions = {
            'overview-intent': '.dossier-intent',
            'overview-timing': '.dossier-timing',
            'overview-expectations': '.dossier-section[aria-label="Scope"]',
            'overview-verified': '.dossier-section[aria-label="Checks"]',
            'overview-decisions': '.dossier-section[aria-label="Decisions"]',
            'overview-coverage': '.dossier-section[aria-label="Requirements"]',
            'overview-run-log': '.dossier-log',
        };
        // The floating action bar sits over the foot of the page, so it is out of these pictures.
        const footer = webview().locator('footer.actions').first();
        await footer.evaluate(element => { element.style.visibility = 'hidden'; });
        for (const [name, selector] of Object.entries(regions)) {
            const region = webview().locator(selector).first();
            await region.waitFor({ timeout: 15000 });
            if (name === 'overview-run-log') await region.locator('summary').first().click();
            await scrollTo(region, 'start', 24);
            await page.waitForTimeout(300);
            // The log runs past the window, so its picture ends on a whole task line.
            const target = name === 'overview-run-log' ? [region.locator('summary').first(), region.locator('.phases-events__group .timeline-entry').nth(3)] : region;
            await capture(name, { target, padding: 16, within: 'editor' });
        }
        await footer.evaluate(element => { element.style.visibility = ''; });
        return Object.keys(regions).join(', ');
    }, { needs: 'fixtures', shots: true });

    // One spec walked through a run, a step at a time: each state is the picture on that step's docs page.
    const WALK = [
        { state: 'specified', tab: 'Specification', footer: /Run plan/, crop: 'footer-next-plan', page: 'step-specify' },
        { state: 'planned', tab: 'Plan', footer: /Run tasks/, crop: 'footer-next-tasks', page: 'step-plan' },
        { state: 'tasked', tab: 'Tasks', footer: /Run implement/, crop: 'footer-next-implement', page: 'step-tasks' },
        { state: 'implementing', tab: 'Tasks', footer: /Step running/, crop: 'footer-step-running', page: 'step-implement' },
    ];
    const walkFolder = join(built.project, 'specs', '042-profile-photo-upload');
    const openWalk = async (state, tab, options) => {
        await clear();
        writeTeamboardRun(EXTENSION, walkFolder, state, options);
        await page.waitForTimeout(2500);
        await (await row('Specs', 'Profile photo upload')).click();
        const entry = webview().locator('.step-tab', { hasText: tab }).first();
        await entry.click();
        await webview().locator('[aria-current="page"]', { hasText: tab }).first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(1500);
    };
    for (const { state, tab, footer, crop, page: name } of WALK) {
        await step(`shot-${name}`, `A run at ${state} shows its ${tab} tab and what the footer offers next`, async () => {
            await openWalk(state, tab);
            await capture(`${name}-window`, { target: 'window' });
            await capture(name, { target: 'editor', ratio: 16 / 9 });
            await capture(`${name}-foot`, { target: 'editor', ratio: 16 / 9, anchor: 'bottom' });
            const text = await expectText(webview().locator('footer.actions'), footer);
            await capture(crop, { target: webview().locator('footer.actions'), padding: 10 });
            return text.replace(/\s+/g, ' ');
        }, { needs: 'fixtures', shots: true });
    }

    await step('film-tasks-ticking', 'A run ticking along: the Tasks tab repaints as the assistant ticks one task after another', async () => {
        await openWalk('tasked', 'Tasks');
        const tasks = join(walkFolder, 'tasks.md');
        const phase = webview().locator('.lg-phase').first();
        await phase.waitFor({ timeout: 15000 });
        return film('tasks-ticking', 'The Tasks tab of a run that is under way. Nothing is ticked when it opens; then three tasks are finished one at a time, and each checkbox fills in while the count beside the title climbs from none of six to three of six, with nobody touching the window.', async (recording) => {
            for (const id of ['T001', 'T002', 'T003']) {
                tickTask(tasks, id);
                await recording.hold(1.6);
            }
        });
    }, { needs: 'fixtures', record: true });

    // Plan blocks: three real plans from the Conduit runs (apps/vscode/tests/fixtures/plan-blocks), each card shot on its own, then three short films of a reader clicking through them.
    const PLAN_SPECS = { favorites: ['001-offline-favorites', 'Offline Favorites'], drafts: ['002-article-drafts', 'Article Drafts and Review'], race: ['003-feed-tag-race', 'Feed always matches the selected tag'], filters: ['004-saved-filters', 'Saved filters'] };
    // Wide and tall enough that the tallest card (a state with its screen under it) fits above the footer.
    const PLAN_WINDOW = { width: 1440, height: 1000 };
    let planSpecsAdded = false;
    const sidebarShown = () => page.locator('.part.sidebar').isVisible();
    /** Opens one of the plan-block specs on its Plan tab, with the side bar closed so the viewer has the window. */
    const openPlan = async (which) => {
        const [folder, title] = PLAN_SPECS[which];
        if (!planSpecsAdded) {
            for (const [name] of Object.values(PLAN_SPECS)) cpSync(join(EXTENSION, 'apps', 'vscode', 'tests', 'fixtures', 'plan-blocks', name), join(built.project, 'specs', name), { recursive: true });
            planSpecsAdded = true;
            await page.waitForTimeout(2500);
        }
        await clear();
        if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
        await (await row('Specs', title)).click();
        await webview().locator('.step-tab', { hasText: 'Plan' }).first().click();
        await webview().locator('.step-tab[aria-current="page"]', { hasText: 'Plan' }).waitFor({ timeout: 15000 });
        await webview().locator('#markdown-content h2').first().waitFor({ timeout: 15000 });
        if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
        await resize(PLAN_WINDOW);
        await page.waitForTimeout(1200);
    };
    /** Puts the window back the way every later step expects it. */
    const closePlan = async () => {
        await resize(SHOT_WINDOW);
        if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
    };
    const planCard = (kind, text) => webview().locator(`#markdown-content .${kind}-card`, { hasText: text }).first();
    // The pointer leaving the window does not reach the webview, so a line keeps its hover (and its comment button) unless the pointer rests on the header first.
    const restPointer = async () => {
        await webview().locator('.spec-header').first().hover({ position: { x: 4, y: 4 } });
        await page.mouse.move(2, 2);
    };
    /** A card scrolled to the top of the page, ready to shoot or film. */
    const showCard = async (card) => {
        await card.waitFor({ timeout: 15000 }).catch(() => { throw new Error(`no card on the page: ${card}`); });
        await scrollTo(card, 'start', 24);
        await restPointer();
        await page.waitForTimeout(500);
    };
    /** A card's crop: its own box with a little of the page around it, never under the footer. */
    const cardShot = async (name, card, padding = 16) => {
        await capture(`_full-${name}`, { target: 'window' });
        const footer = await webview().locator('footer.actions').boundingBox().catch(() => null);
        const box = await card.boundingBox();
        if (footer && box.y + box.height + 16 > footer.y) throw new Error(`the ${name} card runs under the footer`);
        await capture(name, { target: card, padding });
    };
    const pickState = async (card, name) => {
        await card.locator('.states-state', { has: webview().locator(`.states-name:text-is("${name}")`) }).click();
        await restPointer();
        await card.locator('.states-caption strong', { hasText: name }).waitFor({ timeout: 5000 });
    };

    await step('shot-plan-blocks', 'Each plan block draws as its card: the calls, the states with one picked, the screen, a code pin, and a state that shows its screen', async () => {
        try {
            await openPlan('favorites');
            const calls = planCard('calls', 'Offline favorite');
            await showCard(calls);
            await cardShot('plan-blocks-calls', calls, 12);
            const states = planCard('states', 'Waiting change');
            await showCard(states);
            await pickState(states, 'Sending');
            await cardShot('plan-blocks-states-picked', states);
            await capture('plan-blocks-window', { target: 'window' });
            const screen = planCard('screen', 'Header');
            await showCard(screen);
            await cardShot('plan-blocks-screen', screen);

            await openPlan('race');
            const code = planCard('code', 'article.api.ts');
            await showCard(code);
            await expectText(code.locator('.code-pin'), /keeps the old key/);
            // The calls card above sits close, so a tighter margin keeps its edge out.
            await cardShot('plan-blocks-code-pin', code, 10);

            await openPlan('drafts');
            const status = planCard('states', 'article status');
            await showCard(status);
            await pickState(status, 'InReview');
            await status.locator('.states-shown').waitFor({ timeout: 5000 });
            await cardShot('plan-blocks-state-shows-screen', status);
            return 'six pictures';
        } finally {
            await closePlan();
        }
    }, { needs: 'fixtures', shots: true });

    await step('shot-review-parts', 'The plan\'s option cards draw each diagram as a picture, a thumbnail opens full width, and a skipped hand check keeps its reason', async () => {
        try {
            await openPlan('filters');
            const card = webview().locator('#markdown-content .sk-dc').first();
            await showCard(card);
            for (const option of ['A', 'B', 'C']) await card.locator(`[data-dc-thumb="${option}"] .mermaid svg .node`).first().waitFor({ timeout: 15000 }).catch(() => { throw new Error(`option ${option}'s thumbnail has no drawn diagram`); });
            const smallest = await card.locator('.sk-dc-thumb .nodeLabel').evaluateAll(labels => Math.min(...labels.map(label => label.getBoundingClientRect().height)));
            if (smallest < 9) throw new Error(`a thumbnail label is only ${Math.round(smallest)}px high`);
            await cardShot('review-options', card);
            await card.locator('[data-dc-thumb="A"]').click();
            await card.locator('[data-dc-body] .mermaid svg').waitFor({ timeout: 5000 });
            const opened = card.locator('.sk-dc-opened');
            await showCard(opened);
            await cardShot('review-options-opened', opened);

            await webview().locator('.step-tab', { hasText: 'Specification' }).first().click();
            const review = webview().locator('#markdown-content .sk-rf').first();
            await showCard(review);
            await cardShot('review-decisions', review);

            await webview().locator('.doc-rail button, .step-child', { hasText: 'Verify' }).first().click();
            const list = webview().locator('#markdown-content .sk-vc').first();
            await list.waitFor({ timeout: 15000 });
            await list.locator('[data-step="3"] [data-vc-result="skip"]').click();
            await list.locator('.sk-answer-slot .editor-textarea').fill('No team filter exists on this board yet.');
            await list.locator('.sk-answer-slot .editor-add').click();
            await list.locator('.sk-vc-note--skip', { hasText: 'No team filter' }).waitFor({ timeout: 10000 });
            const written = readFileSync(join(built.project, 'specs', '004-saved-filters', 'verify.md'), 'utf8');
            if (!/## Skipped\n\n- \*\*Step 3:\*\* No team filter/.test(written)) throw new Error('verify.md does not hold the skip and its reason');
            await showCard(list);
            await cardShot('review-verify-skipped', list);
            return 'four pictures';
        } finally {
            await closePlan();
        }
    }, { needs: 'fixtures', shots: true });

    await step('shot-tall', 'In a narrow window as tall as the screen: the viewer, the tasks, each Overview region and each plan block, without the page\'s top bar', async () => {
        for (const spec of ['597-activation-funnel', '599-pipeline-doctor', '606-living-spec-validation', '609-living-spec-navigation', '620-converge-step', '634-stock-hooks-only']) {
            cpSync(join(EXTENSION, 'specs', spec), join(built.project, 'specs', spec), { recursive: true });
            // The tests a run's coverage names exist, so the Coverage region reads as it did in this repository.
            const context = JSON.parse(readFileSync(join(built.project, 'specs', spec, '.spec-context.json'), 'utf8'));
            for (const file of new Set(Object.values(context.coverage ?? {}).flatMap(entry => entry.tests ?? []).map(test => String(test).split('::')[0]))) {
                mkdirSync(dirname(join(built.project, file)), { recursive: true });
                if (!existsSync(join(built.project, file))) writeFileSync(join(built.project, file), '');
            }
        }
        const area = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().workAreaSize);
        // About 860px of editor: narrow enough for a portrait page, wide enough that the Overview keeps its two columns.
        const tall = async () => {
            await resize({ width: 920, height: area.height });
            await page.waitForTimeout(800);
            const editor = await page.locator('.part.editor').boundingBox();
            if (Math.abs(editor.width - 860) > 20) await resize({ width: Math.min(area.width, 920 + 860 - Math.round(editor.width)), height: area.height });
            await page.waitForTimeout(800);
        };
        // The header, the document rail and the floating footer go, so the page shows only the document.
        const bare = (hidden) => webview().locator('main.content-area').evaluate((main, hide) => {
            for (const el of document.querySelectorAll('header.page-chrome, .spec-header, nav.doc-rail, footer.actions, .compact-nav')) el.style.display = hide ? 'none' : '';
        }, hidden);
        const frame = page.locator('iframe.webview.ready').last();
        const names = [];
        try {
            await clear();
            if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
            const completed = await row('Specs', 'Completed');
            if ((await completed.getAttribute('aria-expanded')) === 'false') await completed.click();
            await (await row('Specs', 'Capture Plain SpecKit Runs')).click();
            await tall();
            const open = async (tab) => {
                await webview().locator(tab === 'Overview' ? '.rail-overview' : '.step-tab', { hasText: tab }).first().click();
                await webview().locator('[aria-current="page"]', { hasText: tab }).first().waitFor({ timeout: 15000 });
                await page.waitForTimeout(1200);
            };
            await open('Specification');
            await scrollTo(webview().locator('h2', { hasText: /User (Scenarios|stories)/ }), 'start', 24);
            await page.waitForTimeout(300);
            await capture('tall-viewer', { target: 'editor' });
            names.push('tall-viewer');

            await open('Tasks');
            await bare(true);
            await scrollTo(webview().locator('.lg-phase[data-phase="1"]'), 'start', 16);
            await page.waitForTimeout(300);
            await capture('tall-tasks', { target: frame });
            names.push('tall-tasks');
            await bare(false);

            await open('Overview');
            await bare(true);
            const regions = {
                'tall-overview-intent': ['.dossier-intent', '.dossier-timing'],
                'tall-overview-expectations': ['.dossier-section[aria-label="Scope"]'],
                'tall-overview-verified': ['.dossier-section[aria-label="Checks"]'],
                'tall-overview-decisions': ['.dossier-section[aria-label="Decisions"]'],
                'tall-overview-coverage': ['.dossier-section[aria-label="Requirements"]'],
            };
            for (const [name, selectors] of Object.entries(regions)) {
                const parts = selectors.map(selector => webview().locator(selector).first());
                if (!(await parts[0].isVisible().catch(() => false))) continue;
                await scrollTo(parts[0], 'start', 24);
                await page.waitForTimeout(300);
                await capture(name, { target: parts, padding: 16, within: 'editor' });
                names.push(name);
            }
            await bare(false);

            // Each plan block with the heading it sits under, when that heading is close enough to share the screen.
            const blocks = [['favorites', 'states', 'Waiting change', 'tall-block-states', 'Sending'], ['favorites', 'calls', 'Offline favorite', 'tall-block-calls'], ['favorites', 'screen', 'Header', 'tall-block-screen'], ['race', 'code', 'article.api.ts', 'tall-block-code']];
            for (const [plan, kind, text, name, state] of blocks) {
                await openPlan(plan);
                await tall();
                const card = planCard(kind, text);
                await card.waitFor({ timeout: 15000 });
                if (state) {
                    await showCard(card);
                    await pickState(card, state);
                }
                await bare(true);
                const reach = await card.evaluate((el, room) => {
                    document.querySelectorAll('[data-shot-head]').forEach(node => node.removeAttribute('data-shot-head'));
                    for (let node = el; node && node !== document.body; node = node.parentElement) {
                        for (let before = node.previousElementSibling; before; before = before.previousElementSibling) {
                            if (/^H[2-4]$/.test(before.tagName)) {
                                const gap = el.getBoundingClientRect().bottom - before.getBoundingClientRect().top;
                                if (gap > room) return 0;
                                before.setAttribute('data-shot-head', '');
                                return gap;
                            }
                        }
                    }
                    return 0;
                }, area.height * 0.8);
                const head = webview().locator('[data-shot-head]');
                const parts = reach ? [head, card] : [card];
                await scrollTo(parts[0], 'start', 24);
                await page.mouse.move(2, 2);
                await page.waitForTimeout(500);
                await capture(name, { target: parts, padding: 16, within: 'editor' });
                names.push(name);
                await bare(false);
            }
        } finally {
            await closePlan();
        }
        return names.join(', ');
    }, { needs: 'fixtures', shots: true });

    // The scripted demo tour: one real window walked through slowly, with a beat logged for every click so the video can push in on it.
    // The tour fills the screen: VS Code maximised, so the extension has the room a person gives it.
    const TOUR_WINDOW = { ...(await app.evaluate(({ screen }) => screen.getPrimaryDisplay().workAreaSize)), maximize: true };
    const TOUR_SPECS = ['597-activation-funnel', '599-pipeline-doctor', '606-living-spec-validation', '609-living-spec-navigation', '620-converge-step', '634-stock-hooks-only'];
    let tourReady = false;
    /** The finished specs from this repository, and a copy of every file a 634 task names, so a file chip opens real code. */
    const tourFixture = async () => {
        if (tourReady) return;
        for (const spec of TOUR_SPECS) cpSync(join(EXTENSION, 'specs', spec), join(built.project, 'specs', spec), { recursive: true });
        const named = new Set([...readFileSync(join(EXTENSION, 'specs', '634-stock-hooks-only', 'tasks.md'), 'utf8').matchAll(/`((?:apps|\.specify)\/[A-Za-z0-9_./-]+\.[a-z]+)`/g)].map(m => m[1]));
        for (const file of named) {
            const from = join(EXTENSION, file);
            if (!existsSync(from)) continue;
            mkdirSync(dirname(join(built.project, file)), { recursive: true });
            cpSync(from, join(built.project, file));
        }
        tourReady = true;
        await page.waitForTimeout(2500);
    };
    /** A film whose body logs beats: what was clicked, when, and where on the window (as fractions), written to events.json beside the frames. */
    const tourFilm = (name, what, body) => film(name, what, async (recording) => {
        const beats = [];
        const view = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
        const beat = async (label, locator) => {
            const box = locator ? await locator.first().boundingBox().catch(() => null) : null;
            beats.push({ beat: label, frame: recording.frames, second: Math.round((recording.frames / 12) * 10) / 10,
                ...(box ? { x: +((box.x + box.width / 2) / view.width).toFixed(4), y: +((box.y + box.height / 2) / view.height).toFixed(4) } : {}) });
        };
        await body(recording, beat);
        writeFileSync(join(RECORD, name, 'events.json'), `${JSON.stringify(beats, null, 2)}\n`);
    // The capture box is the window at the first frame, so a split or a panel opening later never changes the frame size.
    }, { clip: async () => { const v = await page.evaluate(() => ({ width: innerWidth, height: innerHeight })); return { x: 0, y: 0, width: v.width, height: v.height }; } });
    /** Hover, let the hover state show, log the beat, click, then hold on the result. */
    const tourClick = async (recording, beat, locator, label, hold = 2) => {
        await locator.first().hover();
        await recording.hold(0.5);
        await beat(label, locator);
        await locator.first().click();
        await recording.hold(hold);
    };
    /** Scrolls the page under the locator for a fixed number of frames at the recorded speed. */
    const tourScroll = async (recording, inside, frames) => {
        for (let k = 0; k < frames; k++) {
            const left = await inside.first().evaluate((element, by) => {
                let scroller = element.parentElement;
                while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
                scroller ??= document.scrollingElement;
                scroller.scrollBy({ top: by, behavior: 'instant' });
                return Math.round(scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
            }, SCROLL_PX_PER_FRAME);
            await recording.frame();
            if (left <= 0) return;
        }
    };
    /** Types a line the way a person would, two characters a frame. */
    const tourType = async (recording, field, text) => {
        await field.first().click();
        for (let k = 0; k < text.length; k += 2) {
            await page.keyboard.type(text.slice(k, k + 2));
            await recording.frame();
        }
    };
    /** A rail entry by its exact label: the Overview, a step tab, or one of a step's files. */
    const railEntry = (name) => name === 'Overview'
        ? webview().locator('.rail-overview').first()
        : webview().locator(`.step-tab:has(.step-label:text-is("${name}")), .step-child:text-is("${name}")`).first();
    const tourSpec = 'Capture Plain SpecKit Runs';
    const tourWindow = async () => {
        await tourFixture();
        await clear();
        if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
        await resize(TOUR_WINDOW);
        await setPanes(['Bugs', 'Ideas'], false);
        await setPanes(['Specs'], true);
        await sidebarWidth(360);
        const completed = await row('Specs', 'Completed');
        if ((await completed.getAttribute('aria-expanded')) === 'false') await completed.click();
        await page.waitForTimeout(800);
    };
    const tourDone = async () => {
        await resize(SHOT_WINDOW);
        await setPanes(['Specs', 'Bugs', 'Ideas'], true).catch(() => undefined);
    };

    await step('film-tour-sidebar', 'Tour: the Specs pane lists every spec with its status, and a spec opens into its documents', async () => {
        await tourWindow();
        try {
            return await tourFilm('tour-sidebar', 'The SpecKit side bar in VS Code: the Specs pane lists active and completed specs, each with when it last moved and which assistant ran it. One completed spec is hovered, then opened into its documents: Specification, Plan, Tasks and the files under them.', async (recording, beat) => {
                await recording.hold(2);
                const spec = await row('Specs', tourSpec);
                await spec.hover();
                await beat('hover a completed spec', spec);
                await recording.hold(2.5);
                await beat('expand it', spec.locator('.monaco-tl-twistie'));
                await spec.locator('.monaco-tl-twistie').click();
                await recording.hold(3);
            });
        } finally {
            await tourDone();
        }
    }, { needs: 'fixtures', record: true });

    await step('film-tour-rail', 'Tour: a spec opens on its Overview, then the rail walks every document it wrote', async () => {
        await tourWindow();
        try {
            return await tourFilm('tour-rail', 'A finished spec opened from the side bar. It lands on its Overview, then the rail on the left walks every document the run wrote: the specification with its user stories, the requirements checklist, the plan, the data model, the research notes and the tasks, each scrolled a little to show what it holds.', async (recording, beat) => {
                await recording.hold(1);
                const spec = await row('Specs', tourSpec);
                await beat('open the spec', spec);
                await spec.click();
                await webview().locator('.dossier-intent').first().waitFor({ timeout: 15000 });
                await recording.hold(3);
                const content = webview().locator('#markdown-content');
                for (const [name, frames] of [['Specification', 70], ['Requirements', 30], ['Plan', 60], ['Data Model', 30], ['Research', 30], ['Tasks', 36]]) {
                    const entry = railEntry(name);
                    if (!(await entry.isVisible().catch(() => false))) continue;
                    await tourClick(recording, beat, entry, `open ${name}`, 1.5);
                    await tourScroll(recording, content, frames);
                    await recording.hold(1);
                }
            });
        } finally {
            await tourDone();
        }
    }, { needs: 'fixtures', record: true });

    await step('film-tour-file-link', 'Tour: a file chip on a task opens that file in an editor beside the spec', async () => {
        await tourWindow();
        try {
            await (await row('Specs', tourSpec)).click();
            await railEntry('Tasks').click();
            await webview().locator('.lg-phase').first().waitFor({ timeout: 15000 });
            if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
            await page.waitForTimeout(800);
            return await tourFilm('tour-file-link', 'The Tasks page of a finished spec. A file chip under a task is clicked and the real file opens in a VS Code editor tab next to the spec, then the spec tab is picked again.', async (recording, beat) => {
                await recording.hold(1.5);
                const chip = webview().locator('.file-ref[data-filename*="before-step"]').first();
                await tourClick(recording, beat, chip, 'open the file the task changed', 0.8);
                const groups = page.locator('.editor-group-container');
                if ((await groups.count()) > 1) {
                    const first = await groups.first().boundingBox();
                    const second = await groups.nth(1).boundingBox();
                    const y = first.y + first.height / 2;
                    await drag({ x: second.x, y }, { x: first.x + first.width * 0.5, y });
                }
                await recording.hold(3.5);
                const back = page.locator('.tab', { hasText: 'Spec:' }).first();
                await beat('back to the spec', back);
                await back.click();
                await recording.hold(2);
            });
        } finally {
            await clear();
            if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
            await tourDone();
        }
    }, { needs: 'fixtures', record: true });

    await step('film-tour-comment', 'Tour: write a note on a line, add it, write a second, then Refine sends both to the assistant', async () => {
        if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
        await setPanes(['Specs'], true);
        await openWalk('specified', 'Specification');
        if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
        await resize(TOUR_WINDOW);
        await command('View: Zoom In');
        await page.waitForTimeout(1200);
        try {
            const heading = webview().locator('h2', { hasText: 'Why this exists' }).first();
            await scrollTo(heading, 'start', 40);
            await page.waitForTimeout(600);
            return await tourFilm('tour-comment', 'A spec open in the viewer, zoomed in so the words read. A line is hovered, its plus button opens a comment box, a note is typed and added, and it lands under the line as Pending. A second note goes on the next line the same way. The footer then reads Refine (2); Refine is clicked and the notes are sent to the assistant in the terminal below.', async (recording, beat) => {
                await recording.hold(1.5);
                const notes = [
                    ['Teamboard shows a grey placeholder', 'Say where: the directory, the profile page, or both.'],
                    ['Members want to put their own photo there', 'Name who approves a photo, or say nobody does.'],
                ];
                for (const [where, note] of notes) {
                    const line = webview().locator('.line', { hasText: where }).first();
                    await line.hover();
                    await beat('hover the line', line);
                    await recording.hold(1);
                    await tourClick(recording, beat, line.locator('.line-add-btn'), 'open a comment', 1);
                    const editor = webview().locator('.inline-editor').first();
                    await editor.waitFor({ timeout: 10000 });
                    await beat('type the note', editor.locator('.editor-textarea'));
                    await tourType(recording, editor.locator('.editor-textarea'), note);
                    await recording.hold(1);
                    await tourClick(recording, beat, editor.locator('.editor-add'), 'add the comment', 2.5);
                }
                const refine = webview().locator('#refine-submit-btn');
                await refine.waitFor({ timeout: 10000 });
                await refine.hover();
                await recording.hold(1.2);
                await beat('refine sends both notes', refine);
                await refine.click();
                await recording.hold(0.6);
                // The assistant opens as an editor beside the spec; give it half the window so its lines read.
                await page.locator('.xterm-rows').last().waitFor({ timeout: 15000 }).catch(() => undefined);
                await page.waitForTimeout(600);
                const groups = page.locator('.editor-group-container');
                if ((await groups.count()) > 1) {
                    const first = await groups.first().boundingBox();
                    const second = await groups.nth(1).boundingBox();
                    const y = first.y + first.height / 2;
                    await drag({ x: second.x, y }, { x: first.x + first.width * 0.52, y });
                }
                await beat('sent to the assistant', page.locator('.xterm-rows').last());
                await recording.hold(4.5);
            });
        } finally {
            await command('View: Reset Zoom');
            await clear();
            if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
            await tourDone();
        }
    }, { needs: 'fixtures', record: true });

    await step('film-tour-overview', 'Tour: a finished run\'s Overview read from top to bottom', async () => {
        await tourWindow();
        try {
            await (await row('Specs', tourSpec)).click();
            await webview().locator('.dossier-intent').first().waitFor({ timeout: 15000 });
            if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
            // The Overview's own no-rail layout, so the content column takes the editor; the chrome above and the footer go too.
            await webview().locator('.shell-grid').first().evaluate(grid => {
                grid.classList.add('shell-grid--no-rail');
                for (const el of document.querySelectorAll('header.page-chrome, .spec-header, nav.doc-rail, footer.actions, .compact-nav')) el.style.setProperty('display', 'none', 'important');
            });
            await page.waitForTimeout(800);
            return await tourFilm('tour-overview', 'The Overview of a finished run, scrolled from top to bottom: what was asked, how long each step took, the approach and size, the fence around the work, every check with the command it ran, the decisions with what they rejected, and the requirement to task to test coverage.', async (recording, beat) => {
                await recording.hold(2);
                await beat('read the run', webview().locator('.dossier-intent'));
                await recordScroll(recording, webview().locator('#markdown-content, .dossier').first());
                await recording.hold(2.5);
            });
        } finally {
            await webview().locator('.shell-grid').first().evaluate(grid => {
                grid.classList.remove('shell-grid--no-rail');
                for (const el of document.querySelectorAll('header.page-chrome, .spec-header, nav.doc-rail, footer.actions, .compact-nav')) el.style.removeProperty('display');
            }).catch(() => undefined);
            await tourDone();
        }
    }, { needs: 'fixtures', record: true });

    await step('film-tour-builder', 'Tour: the Workflow Builder shows the pipeline as nodes and opens a phase menu', async () => {
        await clear();
        await resize(TOUR_WINDOW);
        if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
        try {
            await command('Open Workflow Builder');
            await webview().locator('.pb-step').first().waitFor({ timeout: 20000 });
            await page.waitForTimeout(1200);
            return await tourFilm('tour-builder', 'The Workflow Builder: the spec-kit pipeline laid out as columns of nodes, specify to implement, with the hooks around them. A phase menu is opened to show what can be added there, then closed, and one node is picked to show its settings.', async (recording, beat) => {
                await recording.hold(2.5);
                const menu = webview().locator('button.pb-phase-name[aria-haspopup="menu"]').first();
                await tourClick(recording, beat, menu, 'open a phase menu', 2.5);
                await page.keyboard.press('Escape');
                await recording.hold(1);
                const node = webview().locator('.pb-step').nth(2);
                await tourClick(recording, beat, node, 'pick a node', 3);
            });
        } finally {
            await clear();
            if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
            await tourDone();
        }
    }, { needs: 'fixtures', record: true });

    await step('shot-builder-board', 'The Workflow Builder draws this project\'s pipeline wide, with a node open, and narrow', async () => {
        await clear();
        const hadSidebar = await sidebarShown();
        if (hadSidebar) await command('View: Toggle Primary Side Bar Visibility');
        try {
            await command('Open Workflow Builder');
            await webview().locator('.pb-step, .stock-board, .builder').first().waitFor({ timeout: 20000 });
            await page.waitForTimeout(1200);
            await capture('builder-board', { target: 'editor' });
            const node = webview().locator('.pb-node').first();
            if (await node.isVisible().catch(() => false)) {
                await node.click();
                await page.waitForTimeout(600);
                await capture('builder-node-open', { target: 'editor' });
                await page.keyboard.press('Escape');
            }
            if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
            await editorWidth(360);
            await page.waitForTimeout(800);
            await capture('builder-narrow', { target: 'editor' });
            return `${await webview().locator('.pb-step').count()} steps, ${await webview().locator('.pb-node').count()} nodes`;
        } finally {
            await sidebarWidth(sidebar);
            if (!hadSidebar && (await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
            await clear();
        }
    }, { shots: true });

    await step('shot-builder-flow', 'The Workflow Builder one step at a time: the Default workflow, Add to specify, a node picked, an instruction typed, the hook on the board, and a node\'s instructions in the side column', async () => {
        await clear();
        const hadSidebar = await sidebarShown();
        if (hadSidebar) await command('View: Toggle Primary Side Bar Visibility');
        await resize({ width: 1120, height: 760 });
        const view = webview();
        const modal = view.locator('.pb-modal');
        // Light is the published set, so only another theme says its name.
        // A few skills of the project's own; run it with --home <empty folder>, or the picker lists the real home folder's skills too.
        for (const [skill, about] of [['api-review', 'Checks a change against our API rules.'], ['house-style', 'Names, folders and tests the way this team writes them.'], ['release-notes', 'Writes the line a user reads about a change.']]) {
            mkdirSync(join(built.project, '.claude', 'skills', skill), { recursive: true });
            writeFileSync(join(built.project, '.claude', 'skills', skill, 'SKILL.md'), `---\nname: ${skill}\ndescription: ${about}\n---\n\n${about}\n`);
        }
        const flow = (name) => capture(`builder-flow-${name}${THEME === 'light' ? '' : `-${THEME}`}`, { target: 'editor' });
        try {
            await command('Open Workflow Builder');
            await view.locator('.pb-step').first().waitFor({ timeout: 20000 });
            const tip = view.getByRole('button', { name: 'Got it' });
            if (await tip.isVisible().catch(() => false)) await tip.click();
            await page.waitForTimeout(800);
            await flow('1-open');
            await view.locator('.pb-lane-add').first().click();
            await modal.waitFor({ timeout: 5000 });
            await flow('2-add');
            await modal.locator('.pb-modal-mode', { hasText: 'Node' }).click();
            await modal.locator('.pb-modal-results [role="option"]').first().click();
            await flow('3-choose');
            await modal.locator('.pb-modal-mode', { hasText: 'Hook' }).click();
            await modal.locator('[role="radio"][aria-label="Instruction"]').click();
            await modal.locator('textarea.pb-modal-area').fill('Read docs/product.md first, and use its names for things.');
            await flow('4-prompt');
            await modal.locator('.pb-action--primary').click();
            await modal.waitFor({ state: 'detached', timeout: 8000 });
            await view.locator('.pb-hook', { hasText: 'Read docs/product.md' }).first().waitFor({ timeout: 8000 });
            await flow('5-see');
            await view.locator('.pb-node-main', { hasText: 'Draft the spec' }).first().click();
            await flow('6-node');
            await view.locator('.pb-popover').getByRole('button', { name: 'Edit node' }).first().click();
            await view.locator('.pb-side').waitFor({ timeout: 8000 });
            await flow('7-sidebar');
            return 'seven pictures';
        } finally {
            await clear();
            await resize(SHOT_WINDOW);
            if (hadSidebar && !(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
        }
    }, { needs: 'fixtures', shots: true });

    /** Films one card, cut to the card and the room it grows into, and writes each beat's frame and card box (frame pixels) to events.json. */
    const filmCard = async (name, what, card, grow, body) => {
        const events = [];
        let recording;
        const note = async (beat) => {
            const box = await card.boundingBox();
            const clip = recording.clip;
            const scale = 2;
            events.push({ beat, frame: recording.frames, second: Math.round((recording.frames / 12) * 10) / 10, card: { x: Math.round((box.x - clip.x) * scale), y: Math.round((box.y - clip.y) * scale), width: Math.round(box.width * scale), height: Math.round(box.height * scale) } });
        };
        const facts = await film(name, what, async (r) => {
            recording = r;
            await body(r, note);
        }, {
            clip: async () => {
                const box = await card.boundingBox();
                const footer = await webview().locator('footer.actions').boundingBox().catch(() => null);
                const pad = 16;
                // A short margin under the card, so the next block on the page stays out of the frame.
                const bottom = Math.min(box.y + box.height + grow + pad / 2, footer ? footer.y - 4 : Infinity);
                return { x: Math.round(box.x - pad), y: Math.round(box.y - pad), width: Math.round(box.width + pad * 2), height: Math.round(bottom - (box.y - pad)) };
            },
        });
        writeFileSync(join(RECORD, name, 'events.json'), `${JSON.stringify(events, null, 2)}\n`);
        return facts;
    };

    await step('film-plan-states', 'A reader clicks through the Waiting change states, and each one shows its sentence and its ways out', async () => {
        try {
            await openPlan('favorites');
            const states = planCard('states', 'Waiting change');
            await showCard(states);
            // Each state's ways out make the card a different height, so the frame is sized to the tallest and the pick goes back to the start.
            const picks = ['Queued', 'Sending', 'Sent', 'Dropped'];
            const heights = [];
            for (const name of picks) {
                await pickState(states, name);
                heights.push((await states.boundingBox()).height);
            }
            await pickState(states, 'Queued');
            const grow = Math.max(...heights) - (await states.boundingBox()).height;
            return await filmCard('plan-states', 'The states card from a real plan for offline favorites. A reader picks Queued, then Sending, then Sent, then Dropped; each pick highlights the box and its outgoing arrows, and the sentence under the diagram changes to say what that state means and where it can go next.', states, grow, async (recording, note) => {
                await note('Queued, the start state, picked');
                await recording.hold(0.5);
                for (const name of picks) {
                    await pickState(states, name);
                    await note(`${name} picked`);
                    await recording.hold(name === 'Sending' ? 2.6 : 2);
                }
            });
        } finally {
            await closePlan();
        }
    }, { needs: 'fixtures', record: true });

    await step('film-plan-calls', 'A reader strikes one call from the Offline favorite card and leaves a comment on another', async () => {
        try {
            await openPlan('favorites');
            const calls = planCard('calls', 'Offline favorite');
            await showCard(calls);
            const rowOf = name => calls.locator('.calls-row', { has: webview().locator(`.calls-name:text-is("${name}")`) }).first();
            return await filmCard('plan-calls', 'The calls card from a real plan for offline favorites. A reader strikes the enqueue call, which turns the row struck through, then opens a comment on the isNetworkError row, types a short question and adds it, so the comment sits under that row.', calls, 190, async (recording, note) => {
                await note('the card as written');
                await recording.hold(1.5);
                const enqueue = rowOf('enqueue()');
                await enqueue.hover();
                await recording.hold(0.6);
                await enqueue.locator('.calls-strike').click();
                await calls.locator('.calls-row--struck').waitFor({ timeout: 5000 });
                await restPointer();
                await note('enqueue struck');
                await recording.hold(2);
                const network = rowOf('isNetworkError()');
                const line = network.locator('xpath=ancestor::div[contains(@class,"line")][1]');
                await network.hover();
                await recording.hold(0.6);
                await line.locator('.line-add-btn').click();
                const box = line.locator('.editor-textarea');
                await box.waitFor({ timeout: 5000 });
                await note('comment box open');
                await recording.hold(0.8);
                // Two letters a frame: a quick typist, and the film stays short.
                const words = 'Which errors count as no response?';
                for (let at = 0; at < words.length; at += 2) {
                    await page.keyboard.type(words.slice(at, at + 2));
                    await recording.frame();
                }
                await recording.hold(0.8);
                await line.locator('.editor-add').click();
                await restPointer();
                await page.waitForTimeout(300);
                await note('comment added');
                await recording.hold(2.4);
            });
        } finally {
            await closePlan();
        }
    }, { needs: 'fixtures', record: true });

    await step('film-plan-state-screen', 'On the drafts plan, picking a state shows its screen under the card, and picking another takes it away', async () => {
        try {
            await openPlan('drafts');
            const status = planCard('states', 'article status');
            await showCard(status);
            // Measured with the screen showing, so the film's frame holds the card at its tallest.
            await pickState(status, 'InReview');
            const tall = (await status.boundingBox()).height;
            await pickState(status, 'Draft');
            const short = (await status.boundingBox()).height;
            return await filmCard('plan-state-screen', 'The states card for an article\'s status, from a real plan for drafts and review. A reader picks Draft, then InReview, and the Edit article screen for that state appears under the diagram; picking Approved takes the screen away again.', status, tall - short, async (recording, note) => {
                await note('Draft picked');
                await recording.hold(1.5);
                for (const name of ['InReview', 'Approved']) {
                    await pickState(status, name);
                    await page.waitForTimeout(150);
                    await note(`${name} picked`);
                    await recording.hold(name === 'InReview' ? 3 : 2);
                }
            });
        } finally {
            await closePlan();
        }
    }, { needs: 'fixtures', record: true });

    await step('shot-review-comments','A spec with one pending and one applied comment shows both cards and Refine (1) in the footer', async () => {
        const at = new Date(Date.now() - 60000).toISOString();
        const comment = (id, line, blockText, text, status) => ({ id, doc: 'spec', anchor: { heading: 'Why this exists', blockText, line }, comment: text, status, createdAt: at });
        await openWalk('specified', 'Specification', { comments: [
            comment('ref-walk-1', 9, 'Teamboard shows a grey placeholder where every face should be.', 'Say where: the directory, the profile page, or both.', 'applied'),
            comment('ref-walk-2', 11, 'Members want to put their own photo there, without filing a ticket.', 'Name who approves a photo, or say nobody does.', 'pending'),
        ] });
        await capture('review-comments-window', { target: 'window' });
        await capture('review-comments', { target: 'editor', ratio: 16 / 9 });
        const text = await expectText(webview().locator('#refine-submit-btn'), /Refine \(1\)/);
        await capture('footer-refine', { target: webview().locator('footer.actions'), padding: 10 });
        // A third comment half written: the editor that the line's + button opens, left unsaved.
        const line = webview().locator('.line', { hasText: 'Members want to put their own photo there' }).first();
        await line.hover();
        await line.locator('.line-add-btn').first().click();
        const editor = webview().locator('.inline-editor').first();
        await editor.waitFor({ timeout: 10000 });
        await editor.locator('.editor-textarea').fill('Say what happens to the old photo when a member uploads a new one.');
        await page.waitForTimeout(400);
        await capture('comment-editor', { target: [webview().locator('h2', { hasText: 'Why this exists' }).first(), editor], padding: 16, within: 'editor', keepPointer: true });
        await page.keyboard.press('Escape');
        return text;
    }, { needs: 'fixtures', shots: true });

    await step('shot-other-worktree', 'A spec from another worktree names that worktree, keeps its comment and offers no Refine or other action', async () => {
        const branch = 'feat/profile-photo';
        const other = join(dirname(built.project), 'other-worktree');
        const git = (...args) => execFileSync('git', ['-C', built.project, ...args], { stdio: 'pipe' });
        git('worktree', 'add', '-b', branch, other);
        try {
            const at = new Date(Date.now() - 60000).toISOString();
            writeTeamboardRun(EXTENSION, join(other, 'specs', '043-photo-in-another-worktree'), 'specified', { comments: [
                { id: 'ref-other-1', doc: 'spec', anchor: { heading: 'Why this exists', blockText: 'Members want to put their own photo there, without filing a ticket.', line: 11 }, comment: 'Name who approves a photo.', status: 'pending', createdAt: at },
            ] });
            await clear();
            await pane('Specs').locator('.pane-header').hover();
            await pane('Specs').locator('.pane-header a.action-label[aria-label^="Refresh"]').click();
            await page.waitForTimeout(2500);
            await pane('Specs').locator('.monaco-list-row', { hasText: branch }).first().click();
            await webview().locator('.step-tab', { hasText: 'Specification' }).first().click();
            const text = await expectText(webview().locator('#read-only-banner'), new RegExp(branch));
            await webview().locator('.inline-comment', { hasText: 'Name who approves' }).first().waitFor({ timeout: 10000 });
            const offered = await webview().locator('#refine-submit-btn, footer.actions, .line-add-btn, .comments-run-btn').filter({ visible: true }).count();
            if (offered) throw new Error(`${offered} actions show on a spec this window cannot change`);
            await capture('other-worktree', { target: 'editor', ratio: 16 / 9 });
            return text.replace(/\s+/g, ' ');
        } finally {
            await clear();
            git('worktree', 'remove', '--force', other);
            git('branch', '-D', branch);
        }
    }, { needs: 'fixtures', shots: true });

    await step('shot-changed-since-review', 'A spec edited after its review says so on the page, its tab and its sidebar row, and Mark reviewed clears all three', async () => {
        await clear();
        writeTeamboardRun(EXTENSION, walkFolder, 'planned');
        const recordFile = join(walkFolder, '.spec-context.json');
        const reviews = { spec: { fingerprint: 'the text before this one', at: new Date(Date.now() - 86400000).toISOString() } };
        writeFileSync(recordFile, JSON.stringify({ ...JSON.parse(readFileSync(recordFile, 'utf8')), reviews }, null, 2));
        await page.waitForTimeout(2500);
        const spec = await row('Specs', 'Profile photo upload');
        await spec.click();
        const tab = webview().locator('.step-tab', { hasText: 'Specification' }).first();
        await tab.click();
        if ((await spec.getAttribute('aria-expanded')) === 'false') await spec.locator('.monaco-tl-twistie').click();
        const banner = webview().locator('#changed-since-review-banner');
        const marks = [banner, tab.locator('.stale-badge'), pane('Specs').locator('.monaco-list-row', { hasText: 'Changed since review' }).first()];
        const all = (state) => Promise.all(marks.map(mark => mark.waitFor({ state, timeout: 15000 })));
        await all('visible');
        await banner.locator('button').click();
        await all('detached');

        appendFileSync(join(walkFolder, 'spec.md'), '\nA line added after the review.\n');
        await all('visible');
        const text = await expectText(banner, /Changed since review.*Last reviewed/s);
        await capture('changed-since-review', { target: 'window' });
        await banner.locator('button').click();
        await all('detached');
        return text.replace(/\s+/g, ' ');
    }, { needs: 'fixtures', shots: true });

    await step('shot-new-spec', 'New Spec opens the create screen with the workflow, the brief, and Auto beside Create Spec', async () => {
        await clear();
        await pane('Specs').locator('.pane-header').hover();
        await pane('Specs').locator('.pane-header a.action-label[aria-label^="New Spec"]').click();
        await webview().locator('#specContent').waitFor({ timeout: 15000 });
        await webview().locator('#specContent').fill('Let a member upload a profile photo from their own profile page, and reject a file that is too large with the reason.');
        await page.waitForTimeout(800);
        await capture('new-spec-window', { target: 'window' });
        await capture('new-spec', { target: 'editor', ratio: 16 / 9 });
        const actions = webview().locator('footer.spec-editor-actions');
        const text = await expectText(actions, /Create spec/);
        await capture('new-spec-actions', { target: actions, padding: 10 });
        return text.replace(/\s+/g, ' ');
    }, { needs: 'fixtures', shots: true });

    // Talk pictures: the Conduit talk sandbox (speckit-sandboxes, recipe conduit) seeded with three real Companion runs.
    // Its .talk/state.mjs puts the Article Draft Autosave spec at any step of its recorded run.
    const AUTOSAVE = 'Article Draft Autosave';
    const autosaveFolder = () => join(built.project, 'specs', '003-article-draft-autosave');
    const talkState = (state) => execFileSync('node', [join(built.project, '.talk', 'state.mjs'), state], { stdio: 'pipe' });
    /** Opens a spec from the Specs pane, opening any closed lifecycle group first, then the tab asked for. */
    const openTalkSpec = async (title, tab) => {
        await clear();
        await setPanes(['Specs'], true);
        for (let tries = 0; tries < 6; tries++) {
            const closed = pane('Specs').locator('.monaco-list-row[aria-expanded="false"]');
            if (!(await closed.count())) break;
            await closed.first().click();
            await page.waitForTimeout(300);
        }
        await (await row('Specs', title)).click();
        const entry = tab === 'Overview' ? webview().locator('.rail-overview') : webview().locator('.step-tab', { hasText: tab });
        await entry.first().click();
        await webview().locator('[aria-current="page"]', { hasText: tab }).first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(1500);
    };
    /** Puts the autosave spec at a step and waits for the sidebar to pick it up. */
    const walkAutosave = async (state, extra) => {
        await clear();
        talkState(state);
        if (extra) extra(autosaveFolder());
        await page.waitForTimeout(2500);
    };
    const resetTalk = () => {
        talkState('completed');
        execFileSync('git', ['-C', built.project, 'checkout', '--', 'specs'], { stdio: 'pipe' });
    };
    const withComments = (comments) => (folder) => {
        const file = join(folder, '.spec-context.json');
        const context = JSON.parse(readFileSync(file, 'utf8'));
        context.reviewComments = comments;
        writeFileSync(file, JSON.stringify(context, null, 2));
    };
    // The viewer anchors a comment only when its block's first line equals the rendered line, so the text is read from plan.md as it stands.
    const planComments = (folder, status) => {
        const lines = readFileSync(join(folder, 'plan.md'), 'utf8').split('\n');
        const at = new Date(Date.now() - 60000).toISOString();
        return PLAN_NOTES.map(([id, starts, heading, text]) => {
            const index = lines.findIndex(line => line.startsWith(starts));
            if (index < 0) throw new Error(`plan.md has no line starting "${starts}"`);
            return { id, doc: 'plan', anchor: { heading, blockText: lines[index], line: index + 1 }, comment: text, status, createdAt: at };
        });
    };
    const PLAN_NOTES = [
        ['talk-1', 'The editor autosaves title, description, body, and tags', 'Summary', 'Two tabs open on the same article: say which draft wins.'],
        ['talk-2', 'No violations; Complexity Tracking is omitted.', 'Constitution Check', 'Name the test that proves a draft never lands in another article.'],
        ['talk-3', '**Structure Decision**: One new entity slice', 'Project Structure', 'Say what happens when localStorage is full.'],
    ];
    /** What Refine leaves behind, written in place: each answer under its block, each comment marked applied. */
    const refinePlan = (folder) => {
        const file = join(folder, 'plan.md');
        let text = readFileSync(file, 'utf8');
        for (const [after, sentence] of PLAN_ANSWERS) {
            if (!text.includes(after)) throw new Error(`plan.md has no "${after.slice(0, 40)}"`);
            text = text.replace(after, after + sentence);
        }
        writeFileSync(file, text);
        withComments(planComments(folder, 'applied'))(folder);
    };
    const talkWindow = async () => {
        await resize({ maximize: true });
        // A toast (e.g. "SpecKit detected! Configure your project principles") would sit over the footer.
        await command('Notifications: Clear All Notifications').catch(() => undefined);
        if (!(await sidebarShown())) await command('View: Toggle Primary Side Bar Visibility');
    };
    /** One picture per commented line: the line with its comment card under it. */
    const commentShots = async (prefix) => {
        // A Summary folds its later sentences; open it so an answer written there shows.
        await webview().locator('.pl-summary details.pl-more').evaluateAll((folds) => folds.forEach((fold) => { fold.open = true; }));
        const lines = webview().locator('.line.has-refinement');
        const count = await lines.count();
        for (let i = 0; i < count; i++) {
            await scrollTo(lines.nth(i), 'center');
            await page.mouse.move(2, 2);
            await page.waitForTimeout(400);
            await capture(`${prefix}-${i + 1}`, { target: lines.nth(i), padding: 20, within: 'editor' });
        }
        return count;
    };
    // What the assistant wrote back after Refine: one sentence under each commented block.
    const PLAN_ANSWERS = [
        ['the persistence the request asks for is a property the existing store already has.', ' With two tabs open on the same article, the last write wins; drafts are never merged.'],
        ['No violations; Complexity Tracking is omitted.', ' Isolation is proven in `update-article.test.tsx`: a draft saved for one slug never appears under another.'],
        ['no new pages, widgets, or API endpoints.', ' When `localStorage` is full, the save fails quietly and the form keeps working; nothing is lost on screen.'],
    ];

    await step('talk-new-spec', 'Talk: New Spec with the autosave request typed in, on the Conduit sandbox', async () => {
        await talkWindow();
        await clear();
        await pane('Specs').locator('.pane-header').hover();
        await pane('Specs').locator('.pane-header a.action-label[aria-label^="New Spec"]').click();
        await webview().locator('#specContent').waitFor({ timeout: 15000 });
        await webview().locator('#specContent').fill('Stop the article editor from losing work when the writer navigates away. Save the title, description, body and tags as they change, restore them on return, offer a Discard draft control, and clear the draft once the article is published or updated.');
        await page.waitForTimeout(800);
        await command('Notifications: Clear All Notifications').catch(() => undefined);
        await page.waitForTimeout(400);
        await capture('talk-new-spec-window', { target: 'window' });
        await capture('talk-new-spec', { target: 'editor', ratio: 16 / 9 });
        // The New Spec screen left open stops every later step from finding its webview.
        await clear();
        return 'talk-new-spec, talk-new-spec-window';
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-spec', 'Talk: the autosave spec after specify, its stories and scenarios as the viewer draws them', async () => {
        await talkWindow();
        try {
            await walkAutosave('specified');
            await openTalkSpec(AUTOSAVE, 'Specification');
            await capture('talk-spec-window', { target: 'window' });
            await capture('talk-spec', { target: 'editor', ratio: 16 / 9 });
            await scrollTo(webview().locator('h2', { hasText: /User (Scenarios|stories)/ }), 'start', 24);
            await capture('talk-spec-stories', { target: 'editor', ratio: 16 / 9 });
            await scrollTo(webview().locator('.lg-sp-scn'), 'start', 130);
            await capture('talk-spec-scenarios', { target: 'editor', ratio: 16 / 9 });
            await capture('talk-spec-scenarios-window', { target: 'window' });
            const footer = webview().locator('footer.actions');
            if (await footer.first().isVisible().catch(() => false)) await capture('talk-footer-next-plan', { target: footer, padding: 10 });
            return 'talk-spec, talk-spec-stories, talk-spec-scenarios';
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-plan-comments', 'Talk: three review comments on the autosave plan, and Refine (3) in the footer', async () => {
        await talkWindow();
        try {
            await talkWindow();
            await walkAutosave('planned', (folder) => withComments(planComments(folder, 'pending'))(folder));
            await openTalkSpec(AUTOSAVE, 'Plan');
            await capture('talk-plan-comments-window', { target: 'window' });
            const shown = await commentShots('talk-plan-comment');
            if (shown !== 3) throw new Error(`${shown} of 3 comments sit on their lines`);
            const text = await expectText(webview().locator('#refine-submit-btn'), /Refine \(3\)/);
            await capture('talk-footer-refine', { target: webview().locator('footer.actions'), padding: 10 });
            return text;
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-comment-flow', 'Talk: one review comment written on the autosave plan, from the plain plan to the saved card, every picture the same window', async () => {
        await talkWindow();
        try {
            await walkAutosave('planned');
            await openTalkSpec(AUTOSAVE, 'Plan');
            await page.mouse.move(2, 2);
            await capture('talk-comment-plan-window', { target: 'window' });
            const line = webview().locator('.line', { hasText: PLAN_NOTES[0][1] }).first();
            await line.hover();
            await page.waitForTimeout(500);
            await capture('talk-comment-hover-window', { target: 'window', keepPointer: true });
            await line.locator('.line-add-btn').first().click();
            const editor = webview().locator('.inline-editor').first();
            await editor.waitFor({ timeout: 10000 });
            await editor.locator('.editor-textarea').fill(PLAN_NOTES[0][3]);
            await page.waitForTimeout(500);
            await capture('talk-comment-editor-window', { target: 'window', keepPointer: true });
            await editor.locator('.editor-add').click();
            const text = await expectText(webview().locator('#refine-submit-btn'), /Refine \(1\)/);
            await page.mouse.move(2, 2);
            await page.waitForTimeout(500);
            await capture('talk-comment-saved-window', { target: 'window' });
            return text;
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-plan-refined', 'Talk: the same plan after Refine, each comment applied and answered in the plan', async () => {
        await talkWindow();
        try {
            await walkAutosave('planned', refinePlan);
            await talkWindow();
            await openTalkSpec(AUTOSAVE, 'Plan');
            await capture('talk-plan-refined-window', { target: 'window' });
            const shown = await commentShots('talk-plan-refined');
            if (shown !== 3) throw new Error(`${shown} of 3 applied comments sit on their lines`);
            return `${shown} applied comments, each with its answer`;
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-refine-sent', 'Talk: Refine pressed on the three plan comments, and the prompt the assistant receives', async () => {
        await talkWindow();
        try {
            await walkAutosave('planned', (folder) => withComments(planComments(folder, 'pending'))(folder));
            await openTalkSpec(AUTOSAVE, 'Plan');
            const refine = webview().locator('#refine-submit-btn');
            await expectText(refine, /Refine \(3\)/);
            await refine.click();
            const sent = await terminalText(/\[sent to assistant\]/);
            await page.waitForTimeout(800);
            await capture('talk-refine-sent-window', { target: 'window' });
            // The whole terminal group, top to bottom: the prompt's three refinements sit below its preamble.
            await capture('talk-refine-sent', { target: page.locator('.editor-group-container').last() });
            return sent;
        } finally {
            await clear();
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-spec-requirements','Talk: the autosave spec\'s requirements once tasks exist, each traced to the task that builds it', async () => {
        await talkWindow();
        try {
            await walkAutosave('tasked');
            await openTalkSpec(AUTOSAVE, 'Specification');
            await scrollTo(webview().locator('.lg-sp-req'), 'start', 150);
            await capture('talk-spec-requirements', { target: 'editor', ratio: 16 / 9 });
            return 'talk-spec-requirements';
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-run', 'Talk: the autosave run at tasks and mid-implement, three of eight tasks ticked', async () => {
        await talkWindow();
        try {
            await walkAutosave('tasked');
            await openTalkSpec(AUTOSAVE, 'Tasks');
            await capture('talk-tasks', { target: 'editor', ratio: 16 / 9 });
            await capture('talk-footer-next-implement', { target: webview().locator('footer.actions'), padding: 10 });
            await walkAutosave('implementing');
            await openTalkSpec(AUTOSAVE, 'Tasks');
            await capture('talk-implementing-window', { target: 'window' });
            await capture('talk-implementing', { target: 'editor', ratio: 16 / 9 });
            const text = await expectText(webview().locator('footer.actions'), /Step running|running/i);
            await capture('talk-footer-running', { target: webview().locator('footer.actions'), padding: 10 });
            return text.replace(/\s+/g, ' ');
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    // The run as four stills a deck cross-fades: tasks.md and .spec-context.json change between stills,
    // every phase and wave is held open and the task count pinned to one spot,
    // so between stills only the ticks, the counts, the badge and the footer move.
    await step('talk-run-stills', 'Talk: the autosave Tasks tab at 0, 3 and 8 of 8, then Implemented with Converge, at one scroll position', async () => {
        await talkWindow();
        const contextFile = () => join(autosaveFolder(), '.spec-context.json');
        const tasksFile = () => join(autosaveFolder(), 'tasks.md');
        const read = (state) => { talkState(state); return { context: readFileSync(contextFile(), 'utf8'), tasks: readFileSync(tasksFile(), 'utf8') }; };
        try {
            // A done task with a summary grows a line under it and pushes the rows below down; without one every row keeps its place.
            const quiet = (text) => { const context = JSON.parse(text); delete context.task_summaries; return context; };
            const implementing = read('implementing');
            const completed = read('completed');
            const run = quiet(completed.context);
            // 8 of 8 ticked while T008 still runs: the history stops before T008's completion, which would close the step.
            const beforeT008 = run.history.findIndex(entry => entry.task === 'T008');
            const allTicked = { ...run, history: run.history.slice(0, beforeT008), currentStep: 'implement', status: 'implementing', currentTask: 'T008', last_action: 'T007 completed' };
            // Implemented: the whole run recorded, not yet marked complete, so the footer offers Converge.
            const implemented = { ...run, status: 'implemented', last_action: 'implement completed' };
            const tasked = read('tasked');
            const open = tasked.tasks.replaceAll('- [x] **', '- [ ] **');
            await walkAutosave('tasked', (folder) => writeFileSync(join(folder, 'tasks.md'), open));
            await openTalkSpec(AUTOSAVE, 'Tasks');
            const write = async (context, tasks) => {
                writeFileSync(contextFile(), JSON.stringify(context, null, 2));
                if (tasks) writeFileSync(tasksFile(), tasks);
            };
            // A file change redraws the tasks without the running one; a tab switch inside the viewer redraws them in full.
            const tab = async (name) => {
                await webview().locator('.step-tab', { hasText: name }).first().click();
                await webview().locator('[aria-current="page"]', { hasText: name }).first().waitFor({ timeout: 15000 });
                await page.waitForTimeout(1000);
            };
            const settle = async (pattern) => {
                await page.waitForTimeout(2500);
                await tab('Plan');
                await tab('Tasks');
                await webview().locator('details.lg-phase, details.lg-wave').evaluateAll((folds) => folds.forEach((fold) => { fold.open = true; }));
                await scrollTo(webview().getByText(/\d of 8 tasks done/).first(), 'start', 16);
                await page.waitForTimeout(500);
                if (pattern) await expectText(webview().locator('body'), pattern);
            };
            const still = async (name) => {
                await capture(`${name}-window`, { target: 'window' });
                await capture(name, { target: 'editor' });
            };
            await settle(/0 of 8/);
            await still('talk-run-0of8');
            await write(quiet(implementing.context), implementing.tasks);
            await settle(/3 of 8/);
            await expectText(webview().locator('.lg-live--running'), /1 running/);
            await still('talk-run-3of8');
            await write(allTicked, completed.tasks);
            await settle(/8 of 8/);
            await still('talk-run-8of8');
            await write(implemented);
            await settle(/Converge/);
            await still('talk-run-implemented');
            return 'talk-run-0of8, talk-run-3of8, talk-run-8of8, talk-run-implemented';
        } finally {
            await clear();
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-overview','Talk: each region of the finished autosave run\'s Overview, and the Reading Time run sized simple', async () => {
        await talkWindow();
        await openTalkSpec(AUTOSAVE, 'Overview');
        await capture('talk-overview-window', { target: 'window' });
        await capture('talk-overview', { target: 'editor', ratio: 16 / 9 });
        const regions = {
            'talk-overview-intent': '.dossier-intent',
            'talk-overview-timing': '.dossier-timing',
            'talk-overview-expectations': '.dossier-section[aria-label="Scope"]',
            'talk-overview-verified': '.dossier-section[aria-label="Checks"]',
            'talk-overview-decisions': '.dossier-section[aria-label="Decisions"]',
            'talk-overview-coverage': '.dossier-section[aria-label="Requirements"]',
            'talk-overview-run-log': '.dossier-log',
        };
        const footer = webview().locator('footer.actions').first();
        await footer.evaluate(element => { element.style.visibility = 'hidden'; });
        const missing = [];
        for (const [name, selector] of Object.entries(regions)) {
            const region = webview().locator(selector).first();
            if (!(await region.isVisible().catch(() => false))) { missing.push(name); continue; }
            if (name === 'talk-overview-run-log') await region.locator('summary').first().click();
            await scrollTo(region, 'start', 24);
            await page.waitForTimeout(300);
            const target = name === 'talk-overview-run-log' ? [region.locator('summary').first(), region.locator('.phases-events__group .timeline-entry').nth(5)] : region;
            await capture(name, { target, padding: 16, within: 'editor' });
        }
        await footer.evaluate(element => { element.style.visibility = ''; });
        await openTalkSpec('Reading Time', 'Overview');
        await capture('talk-simple-overview', { target: 'editor', ratio: 16 / 9 });
        await openTalkSpec('Reading Time', 'Plan');
        await capture('talk-simple-plan', { target: 'editor', ratio: 16 / 9 });
        return missing.length ? `no region for ${missing.join(', ')}` : 'every region';
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-plan-blocks', 'Talk: the Offline Queue plan draws its call paths, its states with one picked, and its screen', async () => {
        await talkWindow();
        try {
            await openTalkSpec('Offline queue', 'Plan');
            if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
            await resize({ maximize: true });
            await page.waitForTimeout(1200);
            const calls = planCard('calls', 'Offline favorite');
            await showCard(calls);
            await cardShot('talk-plan-calls', calls, 12);
            await capture('talk-plan-blocks-window', { target: 'window' });
            const states = planCard('states', 'Waiting change');
            await showCard(states);
            await pickState(states, 'Sending');
            await cardShot('talk-plan-states', states);
            const screen = planCard('screen', 'Header');
            await showCard(screen);
            await cardShot('talk-plan-screen', screen);
            return 'talk-plan-calls, talk-plan-states, talk-plan-screen';
        } finally {
            await talkWindow();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-sidebar', 'Talk: the Specs pane on Conduit, and a spec\'s More Actions menu', async () => {
        await talkWindow();
        await clear();
        await setPanes(['Specs'], true);
        for (let tries = 0; tries < 6; tries++) {
            const closed = pane('Specs').locator('.monaco-list-row[aria-expanded="false"]');
            if (!(await closed.count())) break;
            await closed.first().click();
            await page.waitForTimeout(300);
        }
        const specs = [pane('Specs').locator('.pane-header'), pane('Specs').locator('.monaco-list-row').last()];
        await capture('talk-sidebar', { target: specs, padding: 8 });
        const item = await row('Specs', AUTOSAVE);
        await item.hover();
        const more = item.locator('a.action-label[aria-label^="More Actions"]');
        await more.waitFor({ timeout: 5000 });
        await more.click();
        try {
            const menu = page.locator('.context-view .monaco-menu').first();
            await menu.waitFor({ timeout: 5000 });
            await capture('talk-more-actions', { target: [...specs, menu], padding: 8, hover: menu.locator('.action-label').first() });
            return (await menu.locator('.action-label').allInnerTexts()).map(text => text.trim()).filter(Boolean).join(', ');
        } finally {
            await page.keyboard.press('Escape');
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-sidebar-panes', 'Talk: each sidebar pane on Conduit alone at one width: Specs, Bugs, Ideas and Steering', async () => {
        await talkWindow();
        await clear();
        const settings = join(built.user, 'User', 'settings.json');
        const before = readFileSync(settings, 'utf8');
        writeFileSync(settings, JSON.stringify({ ...JSON.parse(before), 'speckit.views.steering.visible': true }, null, 2));
        const panes = ['Specs', 'Bugs', 'Ideas', 'Steering'];
        try {
            await pane('Steering').waitFor({ timeout: 15000 });
            for (const title of panes) {
                await setPanes(panes.filter(other => other !== title), false);
                await setPanes([title], true);
                for (let tries = 0; tries < 8; tries++) {
                    const closed = pane(title).locator('.monaco-list-row[aria-expanded="false"]').filter({ hasNotText: 'User' });
                    if (!(await closed.count())) break;
                    await closed.first().click();
                    await page.keyboard.press('ArrowRight');
                    await page.waitForTimeout(400);
                }
                await page.mouse.move(2, 2);
                await capture(`talk-sidebar-${title.toLowerCase()}`, { target: [pane(title).locator('.pane-header'), pane(title).locator('.monaco-list-row').last()], padding: 8 });
            }
            return panes.map(title => `talk-sidebar-${title.toLowerCase()}`).join(', ');
        } finally {
            await setPanes(['Steering'], false).catch(() => undefined);
            await setPanes(['Specs', 'Bugs', 'Ideas'], true).catch(() => undefined);
            writeFileSync(settings, before);
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('talk-film-ticking', 'Talk film: the autosave run mid-implement, T004 to T008 ticking one at a time until 8 of 8', async () => {
        await talkWindow();
        try {
            await walkAutosave('implementing');
            await openTalkSpec(AUTOSAVE, 'Tasks');
            if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
            await page.waitForTimeout(1200);
            const tasks = join(autosaveFolder(), 'tasks.md');
            const content = webview().locator('#markdown-content').first();
            return await tourFilm('talk-tasks-ticking', 'The Tasks tab of the Article Draft Autosave run while implement runs: three tasks are done, then T004 to T008 tick one at a time while the header count climbs to 8 of 8, with nobody touching the window.', async (recording, beat) => {
                await recording.hold(1.5);
                for (const id of ['T004', 'T005', 'T006', 'T007', 'T008']) {
                    const item = webview().locator('li, .task-item', { hasText: id }).first();
                    await item.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' })).catch(() => undefined);
                    await recording.hold(0.6);
                    tickTask(tasks, id);
                    await beat(`${id} done`, item);
                    await recording.hold(1.4);
                }
                await content.evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
                await recording.hold(2.5);
            });
        } finally {
            resetTalk();
            await talkWindow();
        }
    }, { needs: 'talk-sandbox', record: true });

    await step('talk-film-refine', 'Talk film: three comments on the plan, Refine sends them, and the plan comes back answered', async () => {
        await talkWindow();
        try {
            await walkAutosave('planned', (folder) => withComments(planComments(folder, 'pending'))(folder));
            await openTalkSpec(AUTOSAVE, 'Plan');
            if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
            await page.waitForTimeout(1200);
            const first = webview().locator('.line.has-refinement').first();
            await scrollTo(first, 'center', -120);
            return await tourFilm('talk-refine', 'The autosave plan with three pending review comments. The page scrolls past each one, Refine (3) is clicked and the comments go to the assistant, then the plan is rewritten in place: an answer appears under each commented block and each comment turns Applied.', async (recording, beat) => {
                await recording.hold(1.5);
                await beat('three comments pending', first);
                await tourScroll(recording, first, 40);
                await recording.hold(1);
                const refine = webview().locator('#refine-submit-btn');
                await tourClick(recording, beat, refine, 'Refine (3) sends the comments', 1.5);
                // The stand-in assistant only prints; the plan it would write is put in place here, as Refine leaves it.
                await page.locator('.xterm-rows').last().waitFor({ timeout: 15000 }).catch(() => undefined);
                await recording.hold(2);
                await beat('sent to the assistant', page.locator('.xterm-rows').last());
                refinePlan(autosaveFolder());
                await webview().locator('.line.has-refinement', { hasText: 'APPLIED' }).first().waitFor({ timeout: 15000 }).catch(() => undefined);
                await scrollTo(webview().locator('.line.has-refinement').first(), 'center', -120);
                await recording.hold(1.5);
                await beat('answered and applied', webview().locator('.line.has-refinement').first());
                await tourScroll(recording, webview().locator('.line.has-refinement').first(), 40);
                await recording.hold(2.5);
            });
        } finally {
            resetTalk();
            await talkWindow();
        }
    }, { needs: 'talk-sandbox', record: true });

    await step('talk-builder','Talk: the Workflow Builder board for the Conduit project', async () => {
        await talkWindow();
        await clear();
        if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
        await resize({ maximize: true });
        try {
            await command('Open Workflow Builder');
            await webview().locator('.pb-step').first().waitFor({ timeout: 20000 });
            await page.waitForTimeout(1500);
            await capture('talk-builder', { target: 'editor' });
            await capture('talk-builder-window', { target: 'window' });
            return `${await webview().locator('.pb-step').count()} nodes`;
        } finally {
            await clear();
            await talkWindow();
        }
    }, { needs: 'talk-sandbox', shots: true });

    // Feature clips: whole-window pictures, each saved with <name>.rects.json, the measured box of every part a clip points at (window CSS px), so a clip never guesses a coordinate.
    /** The box around every locator given, in window CSS px, cut to the editor or the window. */
    const unionBox = async (locators, within) => {
        const boxes = [];
        for (const locator of locators) {
            const box = await locator.first().boundingBox().catch(() => null);
            if (box) boxes.push(box);
        }
        if (!boxes.length) return null;
        let [x, y] = [Math.min(...boxes.map(b => b.x)), Math.min(...boxes.map(b => b.y))];
        let [r, b] = [Math.max(...boxes.map(o => o.x + o.width)), Math.max(...boxes.map(o => o.y + o.height))];
        if (within) {
            const area = await page.locator(`.part.${within}`).first().boundingBox();
            x = Math.max(x, area.x); y = Math.max(y, area.y);
            r = Math.min(r, area.x + area.width); b = Math.min(b, area.y + area.height);
        }
        return [x, y, r - x, b - y].map(Math.round);
    };
    /** A sentence inside a paragraph, measured as text: anything with a boundingBox(), in window CSS px. */
    const sentence = (text) => ({
        first: () => ({
            boundingBox: async () => {
                const block = webview().locator('p, li, div', { hasText: text }).last();
                const outer = await block.boundingBox();
                const inner = await block.evaluate((element, wanted) => {
                    const own = element.getBoundingClientRect();
                    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
                    let all = '';
                    const nodes = [];
                    while (walker.nextNode()) { nodes.push([walker.currentNode, all.length]); all += walker.currentNode.textContent; }
                    const at = all.indexOf(wanted);
                    if (at < 0) return null;
                    const find = (offset) => { const hit = nodes.findLast(([, start]) => start <= offset); return [hit[0], offset - hit[1]]; };
                    const range = document.createRange();
                    range.setStart(...find(at));
                    range.setEnd(...find(at + wanted.length - 1));
                    range.setEnd(range.endContainer, range.endOffset + 1);
                    const r = range.getBoundingClientRect();
                    return { x: r.x - own.x, y: r.y - own.y, width: r.width, height: r.height };
                }, text);
                return outer && inner ? { x: outer.x + inner.x, y: outer.y + inner.y, width: inner.width, height: inner.height } : null;
            },
        }),
    });
    /** Saves the window as <name>.png and the boxes of `parts` ({ key: locator | [locators] }) as <name>.rects.json. */
    const clipShot = async (name, parts, within = 'editor') => {
        await capture(name, { target: 'window' });
        const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
        const rects = {};
        const missing = [];
        for (const [key, part] of Object.entries(parts)) {
            const box = await unionBox(Array.isArray(part) ? part : [part], part.within ?? within);
            if (box && box[2] > 0 && box[3] > 0) rects[key] = box; else missing.push(key);
        }
        if (SHOTS) writeFileSync(join(SHOTS, `${name}.rects.json`), JSON.stringify({ window: [view.width, view.height], scale: SCALE, rects }, null, 2));
        if (missing.length) throw new Error(`${name}: nothing on screen for ${missing.join(', ')}`);
        return name;
    };

    await step('clip-review', 'Clip: the plan with three pending comments, the same plan after Refine, and the Specs pane, each with the boxes the review clip points at', async () => {
        await talkWindow();
        const comment = () => webview().locator('.line.has-refinement').first();
        try {
            await walkAutosave('planned', (folder) => withComments(planComments(folder, 'pending'))(folder));
            await openTalkSpec(AUTOSAVE, 'Plan');
            await scrollTo(comment(), 'center', 80);
            await page.waitForTimeout(500);
            await clipShot('clip-review-pending', {
                comment: comment().locator('.line-comment-slot'),
                commentLine: comment(),
                refine: webview().locator('#refine-submit-btn'),
            });
            await walkAutosave('planned', refinePlan);
            await talkWindow();
            await openTalkSpec(AUTOSAVE, 'Plan');
            await webview().locator('.pl-summary details.pl-more').evaluateAll((folds) => folds.forEach((fold) => { fold.open = true; }));
            await scrollTo(comment(), 'center', 80);
            await page.waitForTimeout(500);
            await clipShot('clip-review-applied', {
                comment: comment().locator('.line-comment-slot'),
                answer: sentence(PLAN_ANSWERS[0][1].trim()),
            });
            await clipShot('clip-review-sidebar', {
                specs: [pane('Specs').locator('.pane-header'), pane('Specs').locator('.monaco-list-row').last()],
            }, 'sidebar');
            return 'clip-review-pending, clip-review-applied, clip-review-sidebar';
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-run', 'Clip: the autosave run at tasks, then mid-implement, with the boxes of the rail, the tasks, the timing and the footer', async () => {
        await talkWindow();
        try {
            await walkAutosave('tasked', (folder) => {
                // The sandbox's tasks.md is the finished one; before Implement nothing is ticked.
                const file = join(folder, 'tasks.md');
                writeFileSync(file, readFileSync(file, 'utf8').replaceAll('- [x]', '- [ ]'));
            });
            await openTalkSpec(AUTOSAVE, 'Tasks');
            await clipShot('clip-run-tasked', {
                rail: [webview().locator('.rail-overview'), webview().locator('.step-tab').last()],
                footer: webview().locator('footer.actions'),
            });
            await walkAutosave('implementing');
            await openTalkSpec(AUTOSAVE, 'Tasks');
            const done = webview().locator('li, .task-item').filter({ has: webview().locator('input[type="checkbox"]:checked, .task-done, [data-done="true"]') });
            await clipShot('clip-run-implementing', {
                rail: [webview().locator('.rail-overview'), webview().locator('.step-tab').last()],
                progress: [webview().locator('.lg-tasks-summary'), webview().locator('.lg-tasks-header .lg-bar')],
                tasks: webview().locator('.lg-next').first(),
                footer: webview().locator('footer.actions'),
            });
            return `${await done.count()} done task rows matched`;
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-overview', 'Clip: the finished autosave run\'s Overview scrolled to each region, each picture with that region\'s box', async () => {
        await talkWindow();
        // A finished spec that first opens on its Overview can draw the Specification with no Overview entry in the rail,
        // so the spec is opened on Tasks and the Overview is chosen from the rail once it is there.
        await openTalkSpec(AUTOSAVE, 'Tasks');
        await webview().locator('.rail-overview').first().click({ timeout: 15000 });
        await webview().locator('.dossier-intent').first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(1000);
        const regions = {
            intent: '.dossier-intent',
            timing: '.dossier-timing',
            expectations: '.dossier-section[aria-label="Scope"]',
            verified: '.dossier-section[aria-label="Checks"]',
            decisions: '.dossier-section[aria-label="Decisions"]',
            coverage: '.dossier-section[aria-label="Requirements"]',
        };
        const footer = webview().locator('footer.actions').first();
        await footer.evaluate(element => { element.style.visibility = 'hidden'; });
        const saved = [];
        try {
            for (const [key, selector] of Object.entries(regions)) {
                const region = webview().locator(selector).first();
                if (!(await region.isVisible().catch(() => false))) continue;
                await scrollTo(region, 'start', 24);
                await page.waitForTimeout(400);
                // A tall region is pointed at by its heading and first rows, so the zoom stays readable.
                const firstRows = { decisions: '.dossier-decision', coverage: '.dossier-coverage__row' }[key];
                const part = firstRows ? [region.locator('.dossier-section__head'), region.locator(firstRows).nth(key === 'coverage' ? 2 : 1)] : region;
                saved.push(await clipShot(`clip-overview-${key}`, { region: part }));
            }
        } finally {
            await footer.evaluate(element => { element.style.visibility = ''; });
        }
        if (saved.length < 4) throw new Error(`only ${saved.length} regions on the page`);
        return saved.join(', ');
    }, { needs: 'talk-sandbox', shots: true });

    /** Opens a spec on its Overview by way of Tasks: a finished spec that first opens on its Overview can draw the Specification with no Overview entry in the rail. */
    const openOverview = async (title) => {
        await openTalkSpec(title, 'Tasks');
        await webview().locator('.rail-overview').first().click({ timeout: 15000 });
        await webview().locator('.dossier-intent').first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(1000);
    };
    /** Runs `body` with the viewer's footer hidden, so it never covers a region of the Overview. */
    const withoutFooter = async (body) => {
        const footer = webview().locator('footer.actions').first();
        await footer.evaluate(element => { element.style.visibility = 'hidden'; }).catch(() => undefined);
        try { return await body(); } finally { await footer.evaluate(element => { element.style.visibility = ''; }).catch(() => undefined); }
    };
    const section = (label) => webview().locator(`.dossier-section[aria-label="${label}"]`).first();
    const specsRows = () => pane('Specs').locator('.monaco-list-row');
    /** The rail from its Overview entry (or first step) to its last step, without the empty column under it. */
    const railSteps = () => [webview().locator('.rail-overview'), webview().locator('.step-tab').first(), webview().locator('.step-tab').last()];
    /** Opens every closed row of the Specs pane, groups and specs alike. */
    const openSpecsTree = async () => {
        await setPanes(['Specs'], true);
        for (let tries = 0; tries < 8; tries++) {
            const closed = pane('Specs').locator('.monaco-list-row[aria-expanded="false"]');
            if (!(await closed.count())) break;
            // The twistie opens a row in place; a click on a spec's name would open the spec instead.
            await closed.first().locator('.monaco-tl-twistie').click();
            await page.waitForTimeout(300);
        }
    };

    await step('clip-coverage', 'Clip: the coverage table of the finished autosave run, with its first rows, one row and that row\'s tasks', async () => {
        await talkWindow();
        await openOverview(AUTOSAVE);
        return withoutFooter(async () => {
            const coverage = section('Requirements');
            await scrollTo(coverage, 'start', 24);
            await page.waitForTimeout(400);
            const row = coverage.locator('.dossier-coverage__row').nth(1);
            return clipShot('clip-coverage', {
                table: [coverage.locator('.dossier-section__head'), coverage.locator('.dossier-coverage__row').nth(2)],
                row,
                tasks: row.locator('.dossier-coverage__tasks'),
            });
        });
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-inline-comments', 'Clip: a pending comment on the autosave plan, collapsed, then open with its Refine, Edit and Delete', async () => {
        await talkWindow();
        const comment = () => webview().locator('.line.has-refinement').first();
        try {
            await walkAutosave('planned', (folder) => withComments(planComments(folder, 'pending'))(folder));
            await openTalkSpec(AUTOSAVE, 'Plan');
            await scrollTo(comment(), 'center', 80);
            await page.waitForTimeout(500);
            await clipShot('clip-inline-collapsed', { comment: comment().locator('.comment-disclosure'), line: comment() });
            await comment().locator('.comment-disclosure').first().click();
            await comment().locator('.comment-actions').first().waitFor({ timeout: 5000 });
            // The open card grows downward, so the page is moved until the whole card is in view.
            await scrollTo(comment(), 'center', -60);
            await page.mouse.move(2, 2);
            await page.waitForTimeout(500);
            return await clipShot('clip-inline-open', {
                card: comment().locator('.line-comment-slot'),
                actions: comment().locator('.comment-actions'),
            });
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    // A custom workflow, written into the sandbox's workspace settings for the steps that need one and removed after.
    const DISCUSS_FIRST = {
        name: 'discuss-first',
        displayName: 'Discuss First',
        description: 'Talk the shape through before any document is written.',
        steps: [
            { name: 'discussion', label: 'Discussion', command: 'speckit.discuss' },
            { name: 'specify', command: 'speckit.specify' },
            { name: 'plan', command: 'speckit.plan' },
            { name: 'tasks', command: 'speckit.tasks' },
            { name: 'implement', command: 'speckit.implement' },
        ],
    };
    const withCustomWorkflow = async (body) => {
        const file = join(built.project, '.vscode', 'settings.json');
        const before = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify({ ...(before ? JSON.parse(before) : {}), 'speckit.customWorkflows': [DISCUSS_FIRST] }, null, 4) + '\n');
        await page.waitForTimeout(1500);
        try { return await body(file); } finally {
            if (before === undefined) rmSync(file, { force: true }); else writeFileSync(file, before);
        }
    };

    await step('clip-make-it-yours', 'Clip: a custom workflow in the workspace settings, and the Workflow Builder board', async () => {
        await talkWindow();
        await clear();
        return withCustomWorkflow(async () => {
            // Quick Open puts the file in an ordinary tab; the settings command opens a modal editor over the window.
            await page.locator('.part.titlebar').click({ position: { x: 200, y: 8 } });
            await page.keyboard.press('Meta+P');
            await page.locator('.quick-input-widget input').fill('.vscode/settings.json');
            await page.locator('.quick-input-list .monaco-list-row').first().waitFor({ timeout: 10000 });
            await page.keyboard.press('Enter');
            const line = (text) => page.locator('.part.editor .view-line', { hasText: text }).first();
            await line('speckit.customWorkflows').waitFor({ timeout: 15000 });
            await page.waitForTimeout(800);
            await clipShot('clip-make-settings', {
                workflow: [line('speckit.customWorkflows'), line('"description"')],
                steps: [line('"steps"'), line('speckit.specify')],
            });
            await clear();
            if (await sidebarShown()) await command('View: Toggle Primary Side Bar Visibility');
            try {
                await command('Open Workflow Builder');
                await webview().locator('.pb-step').first().waitFor({ timeout: 20000 });
                await page.waitForTimeout(1500);
                return await clipShot('clip-make-builder', {
                    board: [webview().locator('.pb-step').first(), webview().locator('.pb-step').last()],
                    step: webview().locator('.pb-node', { hasText: 'Draft the spec' }),
                });
            } finally {
                await clear();
                await talkWindow();
            }
        });
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-own-workflow', 'Clip: New Spec with the custom workflow picked and its description, then a spec on that workflow and its rail', async () => {
        await talkWindow();
        try {
            return await withCustomWorkflow(async () => {
                await clear();
                await pane('Specs').locator('.pane-header').hover();
                await pane('Specs').locator('.pane-header a.action-label[aria-label^="New Spec"]').click();
                const picker = webview().locator('#workflowChoices');
                await picker.waitFor({ timeout: 15000 });
                await picker.selectOption('discuss-first');
                await webview().locator('#workflowPitch:not([hidden])').waitFor({ timeout: 5000 });
                await webview().locator('#specContent').fill('Stop the article editor from losing work when the writer navigates away.');
                await page.waitForTimeout(800);
                await clipShot('clip-own-picker', { picker: webview().locator('.workflow-row'), pitch: webview().locator('#workflowPitch') });
                await clear();
                await walkAutosave('specified', (folder) => {
                    const file = join(folder, '.spec-context.json');
                    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), workflow: 'discuss-first' }, null, 2));
                });
                await openTalkSpec(AUTOSAVE, 'Specification');
                return await clipShot('clip-own-rail', {
                    rail: [webview().locator('.step-tab').first(), webview().locator('.step-tab').last()],
                    discussion: webview().locator('.step-tab', { hasText: 'Discussion' }),
                });
            });
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-spec-viewer', 'Clip: the autosave Specification at its requirements, with the page outline and the rail', async () => {
        await talkWindow();
        await openTalkSpec(AUTOSAVE, 'Specification');
        const reqs = webview().locator('.lg-sp-req');
        await scrollTo(reqs.first(), 'start', 90);
        await page.waitForTimeout(500);
        return clipShot('clip-spec-viewer', {
            requirements: [reqs.nth(0), reqs.nth(3)],
            toc: webview().locator('#spec-toc'),
            rail: railSteps(),
        });
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-specs-sidebar', 'Clip: the Specs pane with every group and spec open, beside the autosave Overview', async () => {
        await talkWindow();
        await openOverview(AUTOSAVE);
        await openSpecsTree();
        const after = (text) => specsRows().filter({ hasText: text });
        // Only the autosave spec stays open, so the other specs read as one row each.
        for (const other of ['Offline Queue', 'Reading Time']) {
            const row = after(other).first();
            if ((await row.getAttribute('aria-expanded')) === 'true') await row.locator('.monaco-tl-twistie').click();
        }
        await page.locator('.part.titlebar').click({ position: { x: 200, y: 8 } });
        await page.mouse.move(2, 2);
        await page.waitForTimeout(400);
        return clipShot('clip-specs-sidebar', {
            spec: [after(AUTOSAVE).first(), after('Tasks').first()],
            others: [after('Offline Queue').first(), after('Reading Time').first()],
            group: specsRows().first(),
        }, 'sidebar');
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-step-rail', 'Clip: the rail and the footer on the autosave spec after specify, then mid-implement', async () => {
        await talkWindow();
        try {
            await walkAutosave('specified');
            await openTalkSpec(AUTOSAVE, 'Specification');
            await clipShot('clip-rail-specified', { rail: railSteps(), footer: webview().locator('footer.actions') });
            await walkAutosave('implementing');
            await openTalkSpec(AUTOSAVE, 'Tasks');
            return await clipShot('clip-rail-implementing', { rail: railSteps(), footer: webview().locator('footer.actions') });
        } finally {
            resetTalk();
        }
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-workflow-documents', 'Clip: the finished autosave Tasks page, with the Plan step and its documents, the rail, the first phases and the outline', async () => {
        await talkWindow();
        await openTalkSpec(AUTOSAVE, 'Tasks');
        const plan = webview().locator('.step-tab-group', { hasText: 'Plan' }).first();
        return clipShot('clip-workflow-documents', {
            plan,
            rail: railSteps(),
            phases: [webview().locator('.lg-phase').nth(0), webview().locator('.lg-phase').nth(1)],
            toc: webview().locator('#spec-toc'),
        });
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-overview-engine', 'Clip: the top of the finished autosave Overview, its run facts and timing, then its run log open', async () => {
        await talkWindow();
        await openOverview(AUTOSAVE);
        return withoutFooter(async () => {
            await clipShot('clip-engine-top', {
                facts: webview().locator('.run-strip'),
                timing: webview().locator('.dossier-timing'),
            });
            const log = webview().locator('.dossier-log').first();
            await log.locator('summary').first().click();
            await scrollTo(log, 'start', 24);
            await page.waitForTimeout(500);
            return clipShot('clip-engine-log', { log: [log.locator('summary').first(), log.locator('.activity-feed').first()] });
        });
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-overview-readme', 'Clip: the finished autosave Overview at its approach and working area, its fence, and its first checks', async () => {
        await talkWindow();
        await openOverview(AUTOSAVE);
        return withoutFooter(async () => {
            const approach = webview().locator('.dossier-intent__approach').first();
            await scrollTo(approach, 'start', 120);
            await page.waitForTimeout(400);
            await clipShot('clip-readme-approach', { approach, context: webview().locator('.dossier-intent__context').first() });
            const fence = webview().locator('.dossier-fence-grid').first();
            await scrollTo(fence, 'start', 120);
            await page.waitForTimeout(400);
            await clipShot('clip-readme-fence', { scope: webview().locator('.dossier-fence--scope').first(), out: webview().locator('.dossier-fence--out').first() });
            const verified = section('Checks');
            await scrollTo(verified, 'start', 24);
            await page.waitForTimeout(400);
            return clipShot('clip-readme-verified', { checks: [verified.locator('.dossier-section__head'), verified.locator('.dossier-evidence__row').nth(1)] });
        });
    }, { needs: 'talk-sandbox', shots: true });

    await step('clip-write-only-specs', 'Clip: the finished specs in the Specs pane beside an Overview, its intent, and its first decisions', async () => {
        await talkWindow();
        await openOverview(AUTOSAVE);
        return withoutFooter(async () => {
            await clipShot('clip-written-top', {
                completed: Object.assign([specsRows().filter({ hasText: 'Completed' }).first(), specsRows().filter({ hasText: 'Reading Time' }).first()], { within: 'sidebar' }),
                intent: webview().locator('.dossier-intent__statement').first(),
            });
            const decisions = section('Decisions');
            await scrollTo(decisions, 'start', 24);
            await page.waitForTimeout(400);
            return clipShot('clip-written-decisions', { decisions: [decisions.locator('.dossier-section__head'), decisions.locator('.dossier-decision').nth(1)] });
        });
    }, { needs: 'talk-sandbox', shots: true });

    await step('shot-hero-sidebar', 'The stills build-hero-loops.mjs moves the pointer over: a spec, a bug and the Steering view beside the side bar', async () => {
        await clear();
        const settings = join(built.user, 'User', 'settings.json');
        const before = readFileSync(settings, 'utf8');
        const width = (await page.locator('.part.sidebar').boundingBox()).width;
        mkdirSync(join(built.project, '.specify', 'memory'), { recursive: true });
        writeFileSync(join(built.project, '.specify', 'memory', 'constitution.md'), '# Teamboard Constitution\n\n### I. Tests come first\n');
        writeFileSync(settings, JSON.stringify({ ...JSON.parse(before), 'speckit.views.steering.visible': true }, null, 2));
        try {
            await pane('Steering').waitFor({ timeout: 15000 });
            // 1000 by 625 between the title bar and the status bar, which is the loop's frame.
            await resize({ width: 1000, height: 682 });
            await sidebarWidth(300);
            await setPanes(['Steering'], false);
            const done = await row('Specs', 'Completed');
            if ((await done.getAttribute('aria-expanded')) === 'false') await done.locator('.monaco-tl-twistie').click();
            await page.waitForTimeout(500);
            await fitPane('Specs', 'Bugs');
            await fitPane('Bugs', 'Ideas');
            const spec = await row('Specs', 'Profile Photo Upload');
            const bug = await row('Bugs', 'cartTotal skips the first cart item');
            await spec.click();
            await webview().locator('.dossier-intent').first().waitFor({ timeout: 15000 });
            await page.waitForTimeout(800);
            const steering = pane('Steering').locator('.pane-header');
            await clipShot('hero-sidebar-spec', { spec, bug, steering }, 'sidebar');
            // Two webviews are open from here on, so the tab says which page shows.
            const showing = (text) => page.locator('.part.editor .tab.active', { hasText: text }).first().waitFor({ timeout: 15000 });
            await bug.click();
            await showing('Bug');
            await page.waitForTimeout(1500);
            await clipShot('hero-sidebar-bug', { spec, bug }, 'sidebar');
            await spec.click();
            await showing('Spec:');
            await setPanes(['Bugs', 'Ideas'], false);
            await setPanes(['Steering'], true);
            const group = await row('Steering', 'SpecKit Project Files');
            if ((await group.getAttribute('aria-expanded')) === 'false') await group.locator('.monaco-tl-twistie').click();
            const constitution = await row('Steering', 'Constitution');
            await page.waitForTimeout(600);
            return await clipShot('hero-sidebar-steering', { constitution, steering }, 'sidebar');
        } finally {
            await setPanes(['Steering'], false).catch(() => undefined);
            await setPanes(['Specs', 'Bugs', 'Ideas'], true).catch(() => undefined);
            writeFileSync(settings, before);
            await resize(SHOT_WINDOW);
            await sidebarWidth(width);
            await clear();
        }
    }, { needs: 'fixtures', shots: true });

    await step('shot-steering-constitution', 'With a written constitution, the Steering view lists it under SpecKit Project Files', async () => {
        await clear();
        const settings = join(built.user, 'User', 'settings.json');
        const before = readFileSync(settings, 'utf8');
        mkdirSync(join(built.project, '.specify', 'memory'), { recursive: true });
        writeFileSync(join(built.project, '.specify', 'memory', 'constitution.md'), [
            '# Teamboard Constitution', '', '## Core Principles', '',
            '### I. Tests come first', 'Every change ships with a test that fails without it.', '',
            '### II. Keep it simple', 'No new dependency when the standard library does the job.', '',
            '### III. Never lose a member\'s data', 'A write that replaces something keeps the old copy until the new one is confirmed.', '',
            '## Governance', '', 'A plan that breaks a principle says so and says why.', '',
            '**Version**: 1.0.0 | **Ratified**: 2026-05-12', '',
        ].join('\n'));
        writeFileSync(settings, JSON.stringify({ ...JSON.parse(before), 'speckit.views.steering.visible': true }, null, 2));
        try {
            await pane('Steering').waitFor({ timeout: 15000 });
            await setPanes(['Specs', 'Bugs', 'Ideas'], false);
            await setPanes(['Steering'], true);
            const constitution = await row('Steering', 'Constitution');
            await constitution.click();
            await page.waitForTimeout(1200);
            await capture('steering-constitution-window', { target: 'window' });
            await capture('steering-constitution', { target: [pane('Steering').locator('.pane-header'), pane('Steering').locator('.monaco-list-row').last()] });
            return (await pane('Steering').locator('.monaco-list-row .label-name').allInnerTexts()).join(', ');
        } finally {
            writeFileSync(settings, before);
            await page.waitForTimeout(800);
            await setPanes(['Specs', 'Bugs', 'Ideas'], true).catch(() => undefined);
        }
    }, { needs: 'fixtures', shots: true });

    await step('shot-settings', 'Settings filtered to the extension lists its settings, and speckit.aiProvider opens as one dropdown', async () => {
        await clear();
        // The picture shows the defaults, so the one setting this run turned off is put back while Settings is open.
        const settings = join(built.user, 'User', 'settings.json');
        const before = readFileSync(settings, 'utf8');
        const { 'speckit.notifications.stepComplete': _off, ...defaults } = JSON.parse(before);
        writeFileSync(settings, JSON.stringify(defaults, null, 2));
        await command('View: Toggle Primary Side Bar Visibility');
        try {
            await command('Preferences: Open Settings (UI)');
            const editor = page.locator('.settings-editor');
            await editor.locator('.setting-item-contents').first().waitFor({ timeout: 15000 });
            const search = async (query) => {
                await editor.locator('.suggest-input-container').first().click();
                await page.keyboard.press('ControlOrMeta+A');
                await page.keyboard.type(query);
                await page.waitForTimeout(2500);
            };
            await search('@ext:alfredoperez.speckit-companion');
            const provider = editor.locator('.setting-item-contents[data-key="speckit.aiProvider"]');
            await provider.first().waitFor({ timeout: 15000 });
            await capture('settings-list', { target: 'editor', ratio: 16 / 9 });
            await search('speckit.aiProvider');
            await provider.first().waitFor({ timeout: 15000 });
            await provider.first().locator('select').click();
            const list = page.locator('.monaco-select-box-dropdown-container');
            await list.first().waitFor({ timeout: 8000 });
            await page.waitForTimeout(600);
            await capture('settings-provider-window', { target: 'window', keepPointer: true });
            await capture('settings-provider', { target: [provider, list], padding: 16, keepPointer: true });
            const count = await list.locator('.monaco-list-row').count();
            await page.keyboard.press('Escape');
            return `${count} assistants in the dropdown`;
        } finally {
            await page.keyboard.press('Escape').catch(() => undefined);
            await command('View: Toggle Primary Side Bar Visibility');
            writeFileSync(settings, before);
        }
    }, { shots: true });

    /** A sidebar row by its depth: 1 a group, 2 a spec, 3 a document, 4 a related document. */
    const rowAt = async (level, text) => {
        const item = pane('Specs').locator(`.monaco-list-row[aria-level="${level}"]`, { hasText: text }).first();
        await item.waitFor({ timeout: 15000 });
        return item;
    };
    /** Expands a sidebar row when it is closed. */
    const expand = async (item) => {
        if ((await item.getAttribute('aria-expanded')) === 'false') await item.locator('.monaco-tl-twistie').click();
        await page.waitForTimeout(300);
    };
    /** Names are shown in Title Case, so comparisons ignore case. */
    const says = (text, name) => text.toLowerCase().includes(name.toLowerCase());
    /** Opens a demo spec from the Specs pane, on the document named, or on whatever it lands on. */
    const openSpec = async (name, tab) => {
        await (await rowAt(2, name)).click();
        await webview().locator('.step-tab').first().waitFor({ timeout: 15000 });
        if (tab) {
            await webview().locator('.step-tab', { has: webview().locator(`.step-label:text-is("${tab}")`) }).first().click();
            await webview().locator('.step-tab[aria-current="page"]', { hasText: tab }).waitFor({ timeout: 15000 });
        }
    };
    /** The rail entry the viewer is on, without its check mark. */
    const current = async () => (await webview().locator('[aria-current="page"]').first().innerText()).replace(/\s+/g, ' ').replace(/^[✓✔]\s*/, '').trim();
    /** No editor, the Specs pane alone with every row closed and Active open, so a row is found by its own spec and never under another. */
    const freshSpecs = async () => {
        await clear();
        await setPanes(['Bugs', 'Ideas'], false);
        for (let tries = 0; tries < 12; tries++) {
            const open = pane('Specs').locator('.monaco-list-row[aria-level="2"][aria-expanded="true"]');
            if (!(await open.count())) break;
            await open.first().locator('.monaco-tl-twistie').click();
            await page.waitForTimeout(200);
        }
        await expand(await rowAt(1, 'Active'));
    };
    /** The viewer header's title plus its spec-name chip, which carries the name when the document's own heading leads. */
    const headerName = async () => (await webview().locator('.spec-header-main').first().innerText()).replace(/\s+/g, ' ').trim();
    /** How many editor tabs are open. */
    const tabCount = () => page.locator('.editor-group-container .tab').count();
    /** The specs the Specs pane lists under a group, by expanding it and reading the rows down to the next group. */
    const specsUnder = async (group) => {
        const header = await row('Specs', group);
        if ((await header.getAttribute('aria-expanded')) === 'false') await header.click();
        await page.waitForTimeout(400);
        return pane('Specs').locator('.monaco-list-row').evaluateAll((rows, name) => {
            const names = [];
            let inside = false;
            for (const row of rows) {
                const level = row.getAttribute('aria-level');
                const label = row.querySelector('.label-name')?.textContent?.trim() ?? '';
                if (level === '1') { inside = label.startsWith(name); continue; }
                if (inside && level === '2') names.push(label);
            }
            return names;
        }, group);
    };
    /** The header, the rail and the footer fit the column: nothing cut off by a box that cannot scroll, nothing past the window's edge, no sideways page scroll. A strip that scrolls sideways on purpose is reported, not failed. */
    const noOverflow = () => webview().locator('body').evaluate(body => {
        const wide = [];
        const scrolls = [];
        for (const selector of ['.spec-header', '.doc-rail', 'footer.actions']) {
            const element = body.querySelector(selector);
            if (!element) { wide.push(`${selector} is not on the page`); continue; }
            const box = element.getBoundingClientRect();
            const scrollable = /auto|scroll/.test(getComputedStyle(element).overflowX);
            if (box.right > innerWidth + 1) wide.push(`${selector} past the window edge`);
            if (element.scrollWidth > element.clientWidth + 1) (scrollable ? scrolls : wide).push(selector);
            if (scrollable) continue;
            for (const button of element.querySelectorAll('button')) {
                const own = button.getBoundingClientRect();
                if (!own.width || !own.height) continue;
                if (own.right > box.right + 1 || own.left < box.left - 1) wide.push(`${selector} button "${button.textContent.trim().slice(0, 20)}"`);
            }
        }
        if (document.documentElement.scrollWidth > innerWidth + 1) wide.push('the page scrolls sideways');
        if (innerWidth > 520) wide.push('the viewer was never narrowed');
        return { wide, scrolls, width: innerWidth };
    });

    if (!SANDBOX && !FILM_WINDOW) {
        addDemoSpecs(built.project);
        await page.waitForTimeout(2500);
    }

    await step('narrow-panel-spec', 'A narrow viewer on Specification keeps its header, rail and footer inside the column', async () => {
        await clear();
        await setPanes(['Bugs', 'Ideas'], false);
        await editorWidth(440);
        await openSpec('Demo — Tasked', 'Specification');
        await page.waitForTimeout(600);
        const { wide, scrolls, width } = await noOverflow();
        if (wide.length) throw new Error(`overflows at ${width}px: ${wide.join(', ')}`);
        return `${width}px column${scrolls.length ? `, ${scrolls.join(' and ')} scrolls sideways` : ''}`;
    }, { needs: 'fixtures', check: true });

    await step('narrow-panel-tasks', 'A narrow viewer on Tasks keeps its header, rail and footer inside the column', async () => {
        try {
            await editorWidth(440);
            await openSpec('Demo — Tasked', 'Tasks');
            await page.waitForTimeout(600);
            const { wide, scrolls, width } = await noOverflow();
            if (wide.length) throw new Error(`overflows at ${width}px: ${wide.join(', ')}`);
            return `${width}px column${scrolls.length ? `, ${scrolls.join(' and ')} scrolls sideways` : ''}`;
        } finally {
            await sidebarWidth(sidebar);
        }
    }, { needs: 'fixtures', check: true });

    await step('builder-phase-menu', 'A phase menu of the Workflow Builder opens and closes', async () => {
        await clear();
        await command('Open Workflow Builder');
        await webview().locator('.pb-step').first().waitFor({ timeout: 20000 });
        await webview().locator('button.pb-phase-name[aria-haspopup="menu"]').first().click();
        const items = webview().locator('[role="menu"] [role="menuitem"]');
        await items.first().waitFor({ timeout: 5000 });
        const count = await items.count();
        await webview().locator('[role="menu"] [role="menuitem"]:focus').waitFor({ timeout: 5000 });
        await page.keyboard.press('Escape');
        await webview().locator('[role="menu"]').first().waitFor({ state: 'detached', timeout: 5000 });
        return `${count} entries`;
    }, { needs: 'fixtures', check: true });

    await step('project-setup', 'Project setup opens from the palette, every tab opens, and Escape closes it', async () => {
        await command('SpecKit: Project Setup');
        const box = webview().locator('.pb-ss[role="dialog"]');
        await box.waitFor({ timeout: 20000 });
        try {
            const tabs = box.locator('[role="tab"]');
            await box.getByText('Reading the project').waitFor({ state: 'detached', timeout: 30000 });
            if ((await tabs.count()) !== 6) throw new Error(`${await tabs.count()} tabs; this step needs \`specify\` on the machine`);
            for (let i = 0; i < 6; i++) {
                await tabs.nth(i).click();
                await page.waitForTimeout(700);
                if ((await tabs.nth(i).getAttribute('aria-selected')) !== 'true') throw new Error(`tab ${i + 1} did not open`);
                await shot(`project-setup-${i + 1}`);
            }
            return (await tabs.allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim()).join(', ');
        } finally {
            await page.keyboard.press('Escape');
            await box.waitFor({ state: 'detached', timeout: 5000 });
        }
    }, { needs: 'fixtures', check: true });

    await step('builder-add-step', 'Add step opens the new-step form, and Cancel leaves the board as it was', async () => {
        const before = await webview().locator('.pb-step').count();
        await webview().locator('.pb-add-step').last().click();
        const cancel = webview().locator('.pb-modal .pb-modal-cancel').first();
        await cancel.waitFor({ timeout: 5000 });
        await cancel.click();
        await page.waitForTimeout(400);
        const after = await webview().locator('.pb-step').count();
        if (after !== before) throw new Error(`${before} steps before, ${after} after Cancel`);
        return `${before} steps, form opened and cancelled`;
    }, { needs: 'fixtures', check: true });

    await step('builder-narrow', 'At about 330px the builder stacks in one column with its step heads pinned', async () => {
        await editorWidth(330);
        await page.waitForTimeout(600);
        const facts = await webview().locator('.builder').evaluate(root => ({
            width: root.getBoundingClientRect().width,
            body: getComputedStyle(root.querySelector('.builder-body')).flexDirection,
            head: getComputedStyle(root.querySelector('.pb-step-head')).position,
            sideways: document.documentElement.scrollWidth > innerWidth + 1,
        }));
        if (facts.body !== 'column') throw new Error(`the body is a ${facts.body} row at ${Math.round(facts.width)}px`);
        if (facts.head !== 'sticky') throw new Error(`step heads are ${facts.head}, not sticky`);
        if (facts.sideways) throw new Error('the board scrolls sideways');
        return `${Math.round(facts.width)}px, one column, heads sticky`;
    }, { needs: 'fixtures', check: true });

    await step('builder-move-to-phase', 'Move… in a node popover moves a free node to another phase and the status says so', async () => {
        try {
            const nodes = webview().locator('.pb-node-main');
            const count = await nodes.count();
            for (let i = 0; i < count; i++) {
                await nodes.nth(i).click();
                const pop = webview().locator('.pb-popover').first();
                if (!(await pop.waitFor({ timeout: 3000 }).then(() => true, () => false))) continue;
                await pop.locator('button.pb-pop-more').click();
                const move = webview().locator('[role="menuitem"]', { hasText: 'Move…' }).first();
                if (!(await move.waitFor({ timeout: 2000 }).then(() => true, () => false))) { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); continue; }
                await move.click();
                const places = pop.locator('.pb-move-place:not([aria-disabled])').filter({ hasText: /^To phase / });
                if (await places.count() === 0) { await page.keyboard.press('Escape'); continue; }
                const fits = await pop.evaluate(element => {
                    const box = element.getBoundingClientRect();
                    return box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1 && box.bottom <= innerHeight + 1;
                });
                if (!fits) throw new Error('the popover spills outside the panel');
                const label = (await places.first().locator('.pb-move-label').innerText()).trim();
                const phase = label.replace(/^To phase /, '').replace(/, (first|last)$/, '');
                await places.first().click();
                const said = webview().locator('.builder-status-text, .builder-bar-status .builder-bar-text', { hasText: `moved to ${phase} in ` });
                await said.first().waitFor({ timeout: 4000 });
                return (await said.first().innerText()).trim();
            }
            throw new Error('no free node with a phase to move to on the board');
        } finally {
            await sidebarWidth(sidebar);
            await clear();
        }
    }, { needs: 'fixtures', check: true });

    await step('qa-builder-redesign', 'The redesigned Workflow Builder, walked moment by moment on any project: a Companion board or a stock Spec Kit board', async () => {
        const view = webview();
        const moments = [];
        let order = 0;
        /** Runs one moment and captures it whatever happens; a missing element is noted and the walk goes on. */
        const moment = async (name, run, target = 'editor') => {
            const label = `qa-${String(++order).padStart(2, '0')}-${name}`;
            const entry = { name: label, ok: false };
            try {
                entry.note = (await run()) ?? '';
                entry.ok = !/MISSING|FAIL/.test(entry.note);
            } catch (error) {
                const message = String(error?.message ?? error).split('\n')[0];
                entry.note = /^MISSING/.test(message) ? message : `FAIL: ${message}`;
            }
            await capture(label, { target: typeof target === 'function' ? await target().catch(() => 'editor') : target }).catch(() => capture(label, { target: 'editor' }).catch(() => undefined));
            moments.push(entry);
            console.log(`  ${entry.ok ? 'ok  ' : 'MISS'} ${label}${entry.note ? ` (${entry.note})` : ''}`);
        };
        /** Waits for an element, or throws "MISSING: <what>". */
        const need = async (locator, what, timeout = 6000) => {
            if (!(await locator.first().waitFor({ timeout }).then(() => true, () => false))) throw new Error(`MISSING: ${what}`);
            return locator.first();
        };
        const gone = (locator, timeout = 4000) => locator.first().waitFor({ state: 'detached', timeout }).then(() => true, () => false);
        const text = async (locator) => (await locator.first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        const tag = basename(SANDBOX ?? 'fixtures');

        await clear();
        await command('View: Close Primary Side Bar').catch(() => undefined);
        await command('Open Workflow Builder');
        await need(view.locator('.pb-step, .builder--stock, .pb-sl'), 'the builder board', 25000);
        await page.waitForTimeout(800);
        const stock = await view.locator('.builder--stock').count() > 0;

        if (stock) {
            await moment('stock-board', async () => {
                const lanes = await view.locator('.pb-sl').count();
                if (!lanes) return 'MISSING: stock lanes (.pb-sl)';
                return `${lanes} lanes, ${await view.locator('.pb-sh-row').count()} hook rows, workflow "${await text(view.locator('.builder-workflow'))}"`;
            });
            const skill = process.env.QA_SKILL ?? `qa-house-note-${Date.now() % 10000}`;
            await moment('stock-add-modal', async () => {
                const add = await need(view.locator('.pb-edge-add--stock.pb-edge-add--after'), '+ after on a stock step');
                const where = await add.getAttribute('aria-label');
                await add.click();
                const modal = await need(view.locator('.pb-modal.pb-sh'), 'the stock add-hook modal');
                await modal.locator('input.pb-modal-text--mono').fill(skill);
                await modal.locator('input.pb-modal-text').nth(1).fill(process.env.QA_INSTRUCTION ?? `Write the ${skill} house note`);
                return `"${await text(modal.locator('.pb-modal-title'))}" from "${where}"`;
            }, async () => view.locator('.pb-modal.pb-sh'));
            await moment('stock-hook-added', async () => {
                const modal = view.locator('.pb-modal.pb-sh');
                if (!(await modal.count())) return 'MISSING: the stock add-hook modal to submit';
                await modal.locator('.pb-action--primary').click();
                if (!(await gone(modal))) return `FAIL: the modal stayed open (${await text(modal.locator('.pb-field-problem'))})`;
                const row = await need(view.locator('.pb-sh-row', { hasText: skill }), `a hook row for ${skill}`, 8000);
                const written = readFileSync(join(SANDBOX, '.specify', 'extensions.yml'), 'utf8').includes(skill);
                if (!written) return `FAIL: the row shows but extensions.yml has no ${skill}`;
                return `row "${await text(row)}", written to extensions.yml`;
            });
            await moment('stock-hook-popover', async () => {
                const open = await need(view.locator('.pb-sh-row', { hasText: skill }).locator('.pb-sh-open'), 'the new hook row');
                await open.click();
                const pop = await need(view.locator('.pb-popover'), 'the hook popover');
                return `"${await text(pop.locator('.pb-pop-title'))}", actions: ${(await pop.locator('.pb-pop-actions button').allInnerTexts()).map(s => s.trim()).join(', ')}`;
            });
            await moment('stock-hook-popover-esc', async () => {
                await page.keyboard.press('Escape');
                return (await gone(view.locator('.pb-popover'))) ? 'closed' : 'FAIL: Escape left the popover open';
            });
            await moment('stock-documents', async () => {
                const doc = await need(view.locator('button.pb-sb-doc'), 'a document under Documents');
                const file = await text(doc);
                await doc.click();
                const modal = await need(view.locator('.pb-modal.pb-sd'), 'the Documents modal');
                return `opened on "${file}": ${await text(modal.locator('.pb-sd-file'))}`;
            });
            await moment('stock-documents-close', async () => {
                await page.keyboard.press('Escape');
                return (await gone(view.locator('.pb-modal.pb-sd'))) ? 'closed' : 'FAIL: Escape left Documents open';
            });
            await page.locator('.activitybar a.action-label[aria-label^="SpecKit"]').first().click({ force: true });
            await editorWidth(380);
            await moment('stock-narrow', async () => {
                const sideways = await view.locator('body').evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
                return `${await view.locator('body').evaluate(() => innerWidth)}px${sideways ? ', FAIL: the board scrolls sideways' : ''}`;
            });
            await moment('stock-narrow-popover', async () => {
                await (await need(view.locator('.pb-sh-open'), 'a hook row')).click();
                const pop = await need(view.locator('.pb-popover'), 'the hook popover');
                return (await pop.getAttribute('class')).includes('pb-popover--sheet') ? 'a bottom sheet' : 'FAIL: not a sheet at 380px';
            });
            await page.keyboard.press('Escape');
        } else {
            // QA_NODE, QA_SKILL and QA_INSTRUCTION stage the walk for a picture: which node, which skill, what instruction.
            const firstGroup = process.env.QA_NODE
                ? view.locator('.pb-node-group', { has: view.locator('.pb-node-name', { hasText: process.env.QA_NODE }) }).first()
                : view.locator('.pb-node-group').first();
            const card = firstGroup.locator('.pb-card').first();
            const nodeName = async () => text(card.locator('.pb-node-name'));
            await moment('board', async () => {
                const lanes = await view.locator('.pb-step').count();
                const nodes = await view.locator('.pb-node').count();
                const hooks = await view.locator('.pb-card-slot .pb-hook').count();
                const bar = await view.locator('.builder-bar').count();
                return `${lanes} lanes, ${nodes} nodes, ${hooks} hooks inside cards, workflow "${await text(view.locator('.builder-workflow-current'))}"${bar ? `, bar: ${await text(view.locator('.builder-bar-says'))}` : ''}`;
            });
            await moment('popover', async () => {
                await (await need(view.locator('.pb-node-main'), 'a node card')).click();
                const pop = await need(view.locator('.pb-popover'), 'the node popover');
                return `"${await text(pop.locator('.pb-pop-title'))}", ${await pop.locator('.pb-pop-actions button').count()} actions`;
            });
            await moment('popover-esc', async () => {
                await page.keyboard.press('Escape');
                return (await gone(view.locator('.pb-popover'))) ? 'closed' : 'FAIL: Escape left the popover open';
            });
            let skill = '';
            await moment('add-before-modal', async () => {
                const name = await nodeName();
                await firstGroup.hover();
                await (await need(firstGroup.locator('.pb-edge-add--before'), `+ before on ${name}`)).click();
                const modal = await need(view.locator('.pb-modal'), 'the add modal');
                const title = await text(modal.locator('.pb-modal-title'));
                const input = await need(modal.locator('input.pb-modal-input'), 'the skill search');
                await input.fill(process.env.QA_SKILL ?? 're');
                await page.waitForTimeout(300);
                let rows = modal.locator('.pb-modal-results [role="option"]');
                if (!(await rows.count())) { await input.fill(''); await page.waitForTimeout(300); rows = modal.locator('.pb-modal-results [role="option"]'); }
                const count = await rows.count();
                return `title "${title}" (node "${name}"), ${count} skill rows for "re"${/before/i.test(title) && title.includes(name) ? '' : `; FAIL: the title does not name "before ${name}"`}`;
            }, async () => view.locator('.pb-modal'));
            await moment('add-skill', async () => {
                const modal = view.locator('.pb-modal');
                if (!(await modal.count())) return 'MISSING: the add modal';
                const rows = modal.locator('.pb-modal-results [role="option"]');
                if (!(await rows.count())) return 'MISSING: a skill row to pick';
                const row = process.env.QA_SKILL ? rows.filter({ has: view.locator('.pb-modal-row-name', { hasText: new RegExp(`^\\s*${process.env.QA_SKILL}\\s*$`) }) }).first() : rows.first();
                skill = await text(row.locator('.pb-modal-row-name'));
                await row.click();
                await (await need(modal.locator('.pb-action--primary:not([disabled])'), 'an enabled Add')).click();
                if (!(await gone(modal))) return `FAIL: the modal stayed open after Add ("${await text(modal.locator('.pb-live'))}")`;
                await page.waitForTimeout(800);
                const inCard = await card.locator('.pb-card-slot--before .pb-hook').count();
                return `added "${skill}", ${inCard} hook row(s) before the node${inCard ? '' : '; FAIL: no row inside the card'}`;
            });
            const instruction = process.env.QA_INSTRUCTION ?? `QA ${tag}: check the CHANGELOG names this change.`;
            await moment('add-instruction', async () => {
                await firstGroup.hover();
                await (await need(firstGroup.locator('.pb-edge-add--after'), '+ after on the node')).click();
                const modal = await need(view.locator('.pb-modal'), 'the add modal');
                await (await need(modal.locator('[role="radio"][aria-label="Instruction"]'), 'the Instruction kind')).click();
                await (await need(modal.locator('textarea.pb-modal-area'), 'the instruction field')).fill(instruction);
                return `"${await text(modal.locator('.pb-modal-title'))}", instruction typed`;
            }, async () => view.locator('.pb-modal'));
            await moment('card-hooks', async () => {
                const modal = view.locator('.pb-modal');
                if (await modal.count()) {
                    await modal.locator('.pb-action--primary').click();
                    if (!(await gone(modal))) return `FAIL: the instruction modal stayed open ("${await text(modal.locator('.pb-live'))}")`;
                }
                await page.waitForTimeout(800);
                const before = await card.locator('.pb-card-slot--before .pb-hook').count();
                const after = await card.locator('.pb-card-slot--after .pb-hook').count();
                const statuses = (await card.locator('.pb-hook-status').allInnerTexts()).map(s => s.trim()).filter(Boolean);
                const problems = [];
                if (!before) problems.push('no skill row before');
                if (!after) problems.push('no instruction row after');
                return `${before} before, ${after} after; statuses: ${statuses.join(' / ') || 'none shown'}${problems.length ? `; FAIL: ${problems.join(', ')}` : ''}`;
            }, async () => card);
            await moment('build-bar', async () => {
                const bar = await need(view.locator('.builder-bar'), 'the build bar', 8000);
                return `"${await text(bar.locator('.builder-bar-says'))}", buttons: ${(await bar.locator('.builder-bar-actions button').allInnerTexts()).join(', ')}`;
            });
            await moment('review', async () => {
                const bar = view.locator('.builder-bar');
                await (await need(bar.locator('.builder-bar-actions button', { hasText: 'Review' }), 'Review on the bar')).click();
                const list = await need(bar.locator('.builder-bar-review'), 'the review list');
                return (await list.locator('.builder-bar-row').allInnerTexts()).map(s => s.replace(/\s+/g, ' ').trim()).join(' | ').slice(0, 300);
            });
            await moment('build', async () => {
                const bar = view.locator('.builder-bar');
                await (await need(bar.locator('button', { hasText: /^Build$/ }), 'Build on the bar')).click();
                const seen = [];
                for (let tries = 0; tries < 60; tries++) {
                    const headline = await text(view.locator('.builder-bar--built, .builder-bar-headline'));
                    if (headline && seen[seen.length - 1] !== headline) seen.push(headline);
                    if (await view.locator('.builder-bar--built, .builder-bar--failed').count()) break;
                    // Between the redraw and the report the bar is briefly gone; give the report a moment.
                    if (!(await view.locator('.builder-bar').count()) && tries > 8 && seen.includes('gone')) break;
                    if (!(await view.locator('.builder-bar').count()) && !seen.includes('gone')) seen.push('gone');
                    await page.waitForTimeout(250);
                }
                const built = await view.locator('.builder-bar--built').count();
                const failed = await view.locator('.builder-bar--failed').count();
                return `${built ? '' : 'FAIL: never said Built; '}${failed ? 'FAIL: the build failed; ' : ''}bar went: ${seen.join(' → ') || 'nothing'}; header "${await text(view.locator('.builder-state'))}"`;
            });
            await moment('lane-add-node', async () => {
                await page.keyboard.press('Escape');
                await (await need(view.locator('.pb-lane-add'), '"Add to <step>" on a lane')).click();
                const modal = await need(view.locator('.pb-modal'), 'the add modal from the lane');
                await (await need(modal.locator('.pb-modal-mode', { hasText: 'Node' }), 'the Node mode')).click();
                await page.waitForTimeout(300);
                return `"${await text(modal.locator('.pb-modal-title'))}": ${await modal.locator('.pb-modal-results [role="option"]').count()} nodes on offer`;
            }, async () => view.locator('.pb-modal'));
            await moment('lane-add-step', async () => {
                const modal = view.locator('.pb-modal');
                if (!(await modal.count())) return 'MISSING: the add modal';
                await (await need(modal.locator('.pb-modal-mode', { hasText: 'Step' }), 'the Step mode')).click();
                await page.waitForTimeout(300);
                const fields = (await modal.locator('.pb-modal-field-label').allInnerTexts()).join(', ');
                await modal.locator('.pb-modal-cancel').click();
                await page.waitForTimeout(200);
                const closed = !(await view.locator('.pb-modal').count());
                return `fields: ${fields}${closed ? ', Cancel closed it' : '; FAIL: Cancel left it open'}`;
            }, async () => (await view.locator('.pb-modal').count()) ? view.locator('.pb-modal') : 'editor');
            await moment('move', async () => {
                await (await need(view.locator('.pb-node--movable .pb-node-main'), 'a node that can move')).click();
                const pop = await need(view.locator('.pb-popover'), 'the node popover');
                await (await need(pop.locator('button.pb-pop-more'), 'More in the popover')).click();
                await (await need(view.locator('[role="menuitem"]', { hasText: 'Move…' }), 'Move… under More')).click();
                const places = pop.locator('.pb-move-place');
                const refused = pop.locator('.pb-move-place--refused');
                return `${await places.count()} places, ${await refused.count()} refused; first: "${await text(places.first())}"`;
            });
            await page.keyboard.press('Escape');
            await gone(view.locator('.pb-popover'));
            await moment('document', async () => {
                const writer = view.locator('.pb-node-main', { has: view.locator('.pb-writes:not(.pb-writes--sometimes)') });
                await (await need(writer, 'a node that writes a file')).click();
                const pop = await need(view.locator('.pb-popover'), 'the popover of a writing node');
                await (await need(pop.locator('.pb-pop-doc'), 'the Document link in the popover')).click();
                const modal = await need(view.locator('.pb-modal.pb-dm'), 'the document modal');
                return `"${await text(modal.locator('.pb-modal-title'))}" · ${await text(modal.locator('.pb-modal-where'))}`;
            });
            await moment('document-close', async () => {
                await page.keyboard.press('Escape');
                const closed = await gone(view.locator('.pb-modal.pb-dm'));
                await page.keyboard.press('Escape');
                await gone(view.locator('.pb-popover'));
                return closed ? 'closed' : 'FAIL: Escape left the document modal open';
            });
            await moment('workflows', async () => {
                await (await need(view.locator('button.builder-workflow-current'), 'the workflow name in the header')).click();
                const list = await need(view.locator('.pb-menu-list'), 'the workflow list');
                return (await list.locator('[role^="menuitem"]').allInnerTexts()).map(s => s.replace(/\s+/g, ' ').trim()).join(' | ');
            });
            await page.keyboard.press('Escape');
            await page.locator('.activitybar a.action-label[aria-label^="SpecKit"]').first().click({ force: true });
            await editorWidth(380);
            await page.waitForTimeout(600);
            await moment('narrow-board', async () => {
                const facts = await view.locator('body').evaluate(() => ({ width: innerWidth, sideways: document.documentElement.scrollWidth > innerWidth + 1 }));
                return `${facts.width}px${facts.sideways ? '; FAIL: the board scrolls sideways' : ''}`;
            });
            await moment('narrow-popover', async () => {
                await (await need(view.locator('.pb-node-main'), 'a node')).click();
                const pop = await need(view.locator('.pb-popover'), 'the node popover');
                return (await pop.getAttribute('class')).includes('pb-popover--sheet') ? 'a bottom sheet' : 'FAIL: not a sheet at 380px';
            });
            await page.keyboard.press('Escape');
            await gone(view.locator('.pb-popover'));
            await moment('narrow-add-modal', async () => {
                const group = view.locator('.pb-node-group').first();
                await group.hover();
                await (await need(group.locator('.pb-edge-add--before'), '+ before on a node')).click();
                const modal = await need(view.locator('.pb-modal'), 'the add modal');
                const box = await modal.boundingBox();
                const width = await view.locator('body').evaluate(() => innerWidth);
                return `"${await text(modal.locator('.pb-modal-title'))}", ${Math.round(box?.width ?? 0)}px wide in ${width}px`;
            });
            await page.keyboard.press('Escape');
        }
        await sidebarWidth(sidebar);
        await clear();
        mkdirSync(OUT, { recursive: true });
        writeFileSync(join(OUT, `qa-builder-redesign.${tag}.json`), JSON.stringify(moments, null, 2));
        const missed = moments.filter(entry => !entry.ok);
        if (missed.length) throw new Error(`${missed.length} of ${moments.length} moments failed: ${missed.map(entry => `${entry.name}: ${entry.note}`).join('; ')}`);
        return `${moments.length} moments`;
    }, { shots: true });

    await step('nav-links', 'The Links section opens the plan, the tasks, a far heading, another spec and a source file', async () => {
        await freshSpecs();
        await openSpec('Demo — Links', 'Specification');
        const link = (text) => webview().locator('#markdown-content a', { hasText: text }).first();
        await link('Approach').click();
        await webview().locator('.step-tab[aria-current="page"]', { hasText: 'Plan' }).waitFor({ timeout: 15000 });
        await webview().locator('#markdown-content :is(h2, h3)', { hasText: 'Approach' }).first().waitFor({ timeout: 15000 });
        await webview().locator('.step-tab', { hasText: 'Specification' }).first().click();
        await link('Tasks').click();
        await webview().locator('.step-tab[aria-current="page"]', { hasText: 'Tasks' }).waitFor({ timeout: 15000 });
        await webview().locator('.step-tab', { hasText: 'Specification' }).first().click();
        await link('Far heading').waitFor({ timeout: 15000 });
        await link('Far heading').click();
        await page.waitForTimeout(800);
        const far = await webview().locator('#markdown-content :is(h2, h3)', { hasText: 'Far heading' }).first().evaluate(heading => {
            const top = heading.getBoundingClientRect().top;
            return top >= 0 && top < innerHeight;
        });
        if (!far) throw new Error('Far heading did not scroll into view');
        const href = await link('Web link').getAttribute('href');
        if (!/^https:\/\/speckit-companion\.dev/.test(href ?? '')) throw new Error(`the web link points at ${href}`);
        await link('Other spec').click();
        await page.waitForTimeout(1500);
        const other = await headerName();
        if (!/Demo — Planned/.test(other)) throw new Error(`Other spec opened "${other}"`);
        await page.locator('.tab', { hasText: '_07_links-demo' }).first().click();
        await link('Source file').click();
        await page.locator('.tab', { hasText: 'App.tsx' }).first().waitFor({ timeout: 15000 });
        const groups = await page.locator('.editor-group-container').count();
        await page.locator('.tab', { hasText: '_07_links-demo' }).first().click();
        await link('Source file').click();
        await page.waitForTimeout(800);
        if ((await page.locator('.editor-group-container').count()) !== groups) throw new Error('a second click on Source file opened another split');
        if ((await page.locator('.tab', { hasText: 'App.tsx' }).count()) !== 1) throw new Error('App.tsx opened twice');
        return `plan, tasks, far heading, Demo — Planned, App.tsx beside the viewer in ${groups} groups`;
    }, { needs: 'fixtures', check: true });

    await step('nav-missing-file', 'A file chip for a path that is not in the project warns once and opens nothing', async () => {
        await freshSpecs();
        await openSpec('Demo — Links', 'Specification');
        await command('Notifications: Clear All Notifications').catch(() => undefined);
        await page.waitForTimeout(500);
        const tabs = await page.locator('.tab').count();
        try {
            await webview().locator('#markdown-content .file-ref[data-filename="src/gone/Gone.tsx"]').first().click();
            const toast = page.locator('.notifications-toasts .notification-list-item', { hasText: 'File not found in project: Gone.tsx' });
            await toast.first().waitFor({ timeout: 15000 });
            await page.waitForTimeout(1500);
            if ((await toast.count()) !== 1) throw new Error(`${await toast.count()} warnings`);
            if ((await page.locator('.tab').count()) !== tabs) throw new Error('a tab opened for a file that does not exist');
            return 'one warning naming Gone.tsx, no tab opened';
        } finally {
            await command('Notifications: Clear All Notifications').catch(() => undefined);
        }
    }, { needs: 'fixtures', check: true });

    await step('nav-empty-record', 'A spec with no recorded activity titles its tab with the document it shows', async () => {
        await freshSpecs();
        await openSpec('Demo — Empty record');
        await page.waitForTimeout(800);
        const title = (await page.locator('.tab.active .label-name').first().innerText()).trim();
        if (/Overview$/.test(title)) throw new Error(`the tab reads "${title}"`);
        if (!/ - Specification$/.test(title)) throw new Error(`the tab reads "${title}"`);
        return title;
    }, { needs: 'fixtures', check: true });

    await step('nav-n1', 'Active, Completed and Archived each hold the specs they should', async () => {
        await freshSpecs();
        const active = await specsUnder('Active');
        const completed = await specsUnder('Completed');
        const archived = await specsUnder('Archived');
        const has = (list, name) => list.some(label => says(label, name));
        const expect = (list, name, where) => { if (!has(list, name)) throw new Error(`${name} is not under ${where}`); };
        expect(archived, 'Demo archived', 'Archived');
        expect(completed, 'Demo — Living Specs', 'Completed');
        for (const name of ['Demo — Specified', 'Demo — Planned', 'Demo — Tasked', 'Demo related docs']) expect(active, name, 'Active');
        if (has(active, 'Demo archived') || has(completed, 'Demo archived')) throw new Error('Demo archived is listed outside Archived');
        return `${active.length} active, ${completed.length} completed, ${archived.length} archived`;
    }, { needs: 'fixtures', check: true });

    await step('nav-n2', 'Each spec name opens that spec, on its Overview when it has a run record', async () => {
        const landed = [];
        for (const name of ['Demo — Specified', 'Demo — Planned', 'Demo — Tasked', 'Demo — Living Specs', 'Demo related docs', 'Demo archived']) {
            await freshSpecs();
            await openSpec(name);
            const shown = await headerName();
            if (!says(shown, name)) throw new Error(`clicking ${name} opened "${shown}"`);
            const on = await current();
            if (on !== 'Overview') throw new Error(`${name} landed on ${on}, not its Overview`);
            landed.push(name);
        }
        await clear();
        await openSpec('Demo — Empty record');
        const on = await current();
        if (on === 'Overview') throw new Error('the empty record landed on an Overview it cannot show');
        return `${landed.length} on Overview, the empty record on ${on}`;
    }, { needs: 'fixtures', check: true });

    await step('nav-n3', 'Spec, Plan and Tasks under one spec switch the same viewer tab', async () => {
        await freshSpecs();
        await expand(await rowAt(2, 'Demo — Tasked'));
        for (const doc of ['Specification', 'Plan', 'Tasks']) {
            await (await rowAt(3, doc)).click();
            await webview().locator('.step-tab[aria-current="page"]', { hasText: doc }).waitFor({ timeout: 15000 });
            if ((await tabCount()) !== 1) throw new Error(`${await tabCount()} tabs after clicking ${doc}`);
        }
        return 'one tab, three documents';
    }, { needs: 'fixtures', check: true });

    await step('nav-n4', 'Related docs open inside their spec and the rail highlights them under their step', async () => {
        await freshSpecs();
        await expand(await rowAt(2, 'Demo related docs'));
        await expand(await rowAt(3, 'Specification'));
        await expand(await rowAt(3, 'Plan'));
        const opened = [];
        for (const doc of ['Research', 'Data Model', 'Requirements']) {
            await (await rowAt(4, doc)).click();
            await webview().locator('[aria-current="page"]', { hasText: doc }).first().waitFor({ timeout: 15000 });
            if (!says(await headerName(), 'Demo related docs')) throw new Error(`${doc} opened outside its spec`);
            if ((await tabCount()) !== 1) throw new Error(`${await tabCount()} tabs after ${doc}`);
            opened.push(doc);
        }
        return opened.join(', ');
    }, { needs: 'fixtures', check: true });

    await step('nav-n5', 'Two specs make two tabs, and a spec name lands on its Overview', async () => {
        await freshSpecs();
        await openSpec('Demo — Planned', 'Plan');
        await openSpec('Demo — Tasked', 'Tasks');
        if ((await tabCount()) !== 2) throw new Error(`${await tabCount()} tabs for two specs`);
        await (await row('Specs', 'Demo — Planned')).click();
        await page.waitForTimeout(800);
        const name = await headerName();
        const on = await current();
        if (!says(name, 'Demo — Planned') || on !== 'Overview') throw new Error(`landed on ${name} / ${on}`);
        return `2 tabs, Demo — Planned on Overview`;
    }, { needs: 'fixtures', check: true });

    await step('nav-n6', 'Rapid switching ends on the last spec clicked with its own content', async () => {
        await freshSpecs();
        for (const name of ['Demo — Specified', 'Demo — Planned', 'Demo — Tasked', 'Demo related docs']) {
            await (await row('Specs', name)).click();
            await page.waitForTimeout(400);
        }
        await page.waitForTimeout(2000);
        const name = await headerName();
        if (!says(name, 'Demo related docs')) throw new Error(`the focused tab shows "${name}"`);
        const tab = (await page.locator('.tab.active .label-name').first().innerText()).trim();
        if (!tab.includes('_04_demo-related-docs')) throw new Error(`the focused tab is "${tab}"`);
        // Only this spec has a Research document, so its rail proves the page under the header is its own.
        await webview().locator('.doc-rail', { hasText: 'Research' }).first().waitFor({ timeout: 5000 });
        return `${name}, rail lists Research`;
    }, { needs: 'fixtures', check: true });

    await step('nav-n7', 'Clicking every rail entry changes only the document, and the tab names the one showing', async () => {
        await freshSpecs();
        await openSpec('Demo — Tasked');
        const badge = () => webview().locator('.spec-header-badges').first().innerText();
        const footer = async () => (await webview().locator('footer.actions button.primary').first().innerText()).trim();
        const before = [await badge(), await footer()];
        if (!before[1]) throw new Error('the footer names no step');
        const titled = async (label) => {
            const tab = page.locator('.tab.active .label-name').first();
            for (let tries = 0; tries < 25; tries++) {
                if ((await tab.innerText()).trim().endsWith(`- ${label}`)) return;
                await page.waitForTimeout(200);
            }
            throw new Error(`the tab reads "${(await tab.innerText()).trim()}" with ${label} showing`);
        };
        const entries = await webview().locator('.step-tab:not([disabled]) .step-label').allInnerTexts();
        if (!entries.length) throw new Error('the rail lists no document to click');
        for (const entry of entries) {
            await webview().locator('.step-tab', { has: webview().locator(`.step-label:text-is("${entry.trim()}")`) }).first().click();
            await webview().locator('.step-tab[aria-current="page"]', { hasText: entry.trim() }).waitFor({ timeout: 15000 });
            await titled(entry.trim());
        }
        await webview().locator('.rail-overview').first().click();
        await page.waitForTimeout(600);
        await titled('Overview');
        const after = [await badge(), await footer()];
        if (before[0] !== after[0]) throw new Error(`the badge changed from "${before[0]}" to "${after[0]}"`);
        if (before[1] !== after[1]) throw new Error(`the footer step changed from "${before[1]}" to "${after[1]}"`);
        return `${entries.length} entries, badge "${before[0].trim()}" and "${before[1]}" unchanged`;
    }, { needs: 'fixtures', check: true });

    await step('nav-n8', 'A missing plan is a disabled rail entry that opens nothing', async () => {
        await freshSpecs();
        await openSpec('Demo — Specified');
        const plan = webview().locator('.step-tab', { has: webview().locator('.step-label:text-is("Plan")') }).first();
        await plan.waitFor({ timeout: 15000 });
        if (!(await plan.isDisabled())) throw new Error('the Plan entry is enabled with no plan.md');
        const tooltip = await plan.getAttribute('title');
        if (!tooltip) throw new Error('the disabled Plan entry has no tooltip');
        const before = await current();
        await plan.click({ force: true });
        await page.waitForTimeout(600);
        if ((await current()) !== before) throw new Error('clicking the disabled Plan entry changed the document');
        if ((await tabCount()) !== 1) throw new Error('clicking the disabled Plan entry opened a tab');
        return `disabled, tooltip "${tooltip ?? ''}"`;
    }, { needs: 'fixtures', check: true });

    await step('nav-n9', 'A change on disk re-renders the open document in place', async () => {
        await freshSpecs();
        await openSpec('Demo — Planned', 'Plan');
        appendFileSync(join(built.project, 'specs', '_01_demo-planned', 'plan.md'), '\n- extra line\n');
        await webview().locator('#markdown-content', { hasText: 'extra line' }).waitFor({ timeout: 15000 });
        if ((await current()) !== 'Plan' || (await tabCount()) !== 1) throw new Error('the viewer left the Plan or opened a tab');
        return 'extra line shown on Plan, one tab';
    }, { needs: 'fixtures', check: true });

    await step('nav-n10', 'A new document shows up in the rail and the sidebar without a refresh', async () => {
        await freshSpecs();
        await expand(await rowAt(2, 'Demo — Planned'));
        await openSpec('Demo — Planned', 'Specification');
        cpSync(join(built.project, 'specs', '_02_demo-tasked', 'tasks.md'), join(built.project, 'specs', '_01_demo-planned', 'tasks.md'));
        await webview().locator('.step-tab:not([disabled])', { has: webview().locator('.step-label:text-is("Tasks")') }).first().waitFor({ timeout: 15000 });
        await pane('Specs').locator('.monaco-list-row[aria-level="3"]', { hasText: 'Tasks' }).first().waitFor({ timeout: 15000 });
        return 'Tasks in the rail and under the spec';
    }, { needs: 'fixtures', check: true });

    await step('nav-n11', 'A deleted document says it is gone', async () => {
        await freshSpecs();
        await expand(await rowAt(2, 'Demo related docs'));
        await expand(await rowAt(3, 'Plan'));
        await (await rowAt(4, 'Research')).click();
        await webview().locator('[aria-current="page"]', { hasText: 'Research' }).first().waitFor({ timeout: 15000 });
        rmSync(join(built.project, 'specs', '_04_demo-related-docs', 'research.md'));
        const banner = await expectText(webview().locator('#removed-doc-banner'), /moved or deleted/);
        const body = await webview().locator('#markdown-content').innerText();
        if (/keep storage in localStorage/.test(body)) throw new Error('the deleted research is still shown');
        return banner.replace(/\s+/g, ' ');
    }, { needs: 'fixtures', check: true });

    await step('nav-n12', 'A renamed spec folder closes its tab and reopens from the new row', async () => {
        await freshSpecs();
        await openSpec('Demo — Tasked', 'Tasks');
        renameSync(join(built.project, 'specs', '_02_demo-tasked'), join(built.project, 'specs', '_02_demo-renamed'));
        await page.locator('.tab', { hasText: /moved/ }).first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(1500);
        await (await rowAt(2, 'Demo — Tasked')).click();
        await page.locator('.tab', { hasText: '_02_demo-renamed' }).first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(800);
        const name = await headerName();
        if (!says(name, 'Demo — Tasked')) throw new Error(`the renamed spec opened as "${name}"`);
        if (await webview().locator('.empty-state:visible').count()) throw new Error('the renamed spec opened on a stale panel');
        return 'old tab marked moved, renamed spec opened';
    }, { needs: 'fixtures', check: true });

    await step('nav-n13', 'A spec marked completed moves to Completed and its open tab follows', async () => {
        await freshSpecs();
        await openSpec('Demo related docs');
        const file = join(built.project, 'specs', '_04_demo-related-docs', '.spec-context.json');
        writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), status: 'completed' }, null, 2));
        const moved = async () => (await specsUnder('Completed')).some(label => says(label, 'Demo related docs'));
        for (let tries = 0; tries < 30 && !(await moved()); tries++) await page.waitForTimeout(500);
        if (!(await moved())) throw new Error('Demo related docs did not move to Completed');
        await expectText(webview().locator('.spec-header-badges'), /Completed/i);
        await (await rowAt(2, 'Demo related docs')).click();
        await page.waitForTimeout(600);
        if (!says(await headerName(), 'Demo related docs') || (await tabCount()) !== 1) throw new Error('clicking the moved spec did not reuse its tab');
        return 'under Completed, badge Completed, same tab';
    }, { needs: 'fixtures', check: true });

    await step('nav-n14', 'A closed viewer reopens on the document clicked', async () => {
        await freshSpecs();
        await openSpec('Demo — Planned', 'Plan');
        await clear();
        await expand(await rowAt(2, 'Demo — Planned'));
        await (await rowAt(3, 'Plan')).click();
        await webview().locator('.step-tab[aria-current="page"]', { hasText: 'Plan' }).waitFor({ timeout: 15000 });
        return 'reopened on Plan';
    }, { needs: 'fixtures', check: true });

    await step('nav-n15', 'After a sort and a filter the clicked spec still opens', async () => {
        await freshSpecs();
        const sortBy = async (mode) => {
            await pane('Specs').locator('.pane-header').hover();
            await pane('Specs').locator('.pane-header a.action-label[aria-label^="Sort"]').click();
            await page.locator('.quick-input-list .monaco-list-row', { hasText: mode }).first().click();
            await page.waitForTimeout(600);
        };
        try {
        await sortBy('Name');
        await openSpec('Demo — Planned');
        if (!says(await headerName(), 'Demo — Planned')) throw new Error('the spec did not open after sorting');
        await clear();
        await pane('Specs').locator('.pane-header').hover();
        await pane('Specs').locator('.pane-header a.action-label[aria-label^="Filter"]').click();
        await page.locator('.quick-input-widget input').fill('planned');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(600);
        const rows = await pane('Specs').locator('.monaco-list-row[aria-level="2"] .label-name').allInnerTexts();
        await openSpec('Demo — Planned');
        if (!says(await headerName(), 'Demo — Planned')) throw new Error('the spec did not open after filtering');
        return `sorted by name, filtered to ${rows.length} row(s), opened both times`;
        } finally {
            await page.keyboard.press('Escape');
            await command('Clear Filter').catch(() => undefined);
            await sortBy('Number').catch(() => undefined);
        }
    }, { needs: 'fixtures', check: true });

    // What release 0.44 changed in one window: the review parts, the spec chain, the spec tab, find, and one project alone.
    const recordOf = (folder) => JSON.parse(readFileSync(join(built.project, 'specs', folder, '.spec-context.json'), 'utf8'));
    const editRecord = (folder, change) => writeFileSync(join(built.project, 'specs', folder, '.spec-context.json'), JSON.stringify({ ...recordOf(folder), ...change }, null, 2));
    /** Reads the record until it says what was asked, since a click is written a moment later. */
    const recorded = async (folder, what, holds) => {
        for (let tries = 0; tries < 30; tries++) {
            const record = recordOf(folder);
            if (holds(record)) return record;
            await page.waitForTimeout(400);
        }
        throw new Error(`the record never held ${what}`);
    };
    const answerInput = async (text) => {
        const box = webview().locator('.sk-answer-slot .inline-editor');
        await box.locator('.editor-textarea').fill(text);
        await box.locator('.editor-add').click();
    };
    const REVIEWED = '004-saved-filters';
    const addReviewed = async () => {
        if (existsSync(join(built.project, 'specs', REVIEWED))) return;
        cpSync(join(EXTENSION, 'apps', 'vscode', 'tests', 'fixtures', 'plan-blocks', REVIEWED), join(built.project, 'specs', REVIEWED), { recursive: true });
        await page.waitForTimeout(2500);
    };

    await step('review-spec-choices', 'Keep, Overrule and Answer on Decisions needed are saved, and stay pressed after a tab switch', async () => {
        await addReviewed();
        await freshSpecs();
        await openSpec('Saved filters', 'Specification');
        const choice = (name) => webview().locator(`.sk-rf-row [data-rf-choice="${name}"]`).first();
        const pressed = async (name) => {
            for (let tries = 0; tries < 20; tries++) {
                if ((await choice(name).getAttribute('aria-pressed')) === 'true') return;
                await page.waitForTimeout(300);
            }
            throw new Error(`${name} is not pressed`);
        };
        const away = async () => {
            await webview().locator('.step-tab', { hasText: 'Plan' }).first().click();
            await webview().locator('.sk-dc').first().waitFor({ timeout: 15000 });
            await webview().locator('.step-tab', { hasText: 'Specification' }).first().click();
            await choice('keep').waitFor({ timeout: 15000 });
        };
        await choice('keep').waitFor({ timeout: 15000 });
        await choice('keep').click();
        await recorded(REVIEWED, 'the Keep', ({ decisions = [] }) => decisions.some(({ decision }) => /^Kept:/.test(decision)));
        await away();
        await pressed('keep');
        await choice('overrule').click();
        await answerInput('Two teams already share filters by link.');
        await choice('answer').click();
        await answerInput('It belongs to the person.');
        const { reviewComments } = await recorded(REVIEWED, 'the two answers', ({ reviewComments = [] }) => reviewComments.length === 2);
        await away();
        await pressed('overrule');
        await pressed('answer');
        await scrollTo(webview().locator('.sk-rf').first(), 'start', 24);
        return reviewComments.map(({ comment }) => comment).join(' | ');
    }, { needs: 'fixtures', check: true });

    await step('review-plan-pick', 'Each plan option draws its picture, one opens full width, and the option picked is saved', async () => {
        await addReviewed();
        await freshSpecs();
        await openSpec('Saved filters', 'Plan');
        const card = webview().locator('.sk-dc').first();
        for (const option of ['A', 'B', 'C']) await card.locator(`[data-dc-thumb="${option}"] .mermaid svg .node`).first().waitFor({ timeout: 15000 });
        await card.locator('[data-option="B"] .sk-dc-pick').click();
        const { decisions } = await recorded(REVIEWED, 'the pick', ({ decisions = [] }) => decisions.some(({ id }) => id === 'plan-option'));
        await webview().locator('.step-tab', { hasText: 'Specification' }).first().click();
        await webview().locator('.sk-rf').first().waitFor({ timeout: 15000 });
        await webview().locator('.step-tab', { hasText: 'Plan' }).first().click();
        await expectText(webview().locator('.sk-dc [data-option="B"][data-picked] .sk-dc-pick-text'), /^Picked$/);
        await scrollTo(webview().locator('.sk-dc').first(), 'start', 24);
        await page.waitForTimeout(1500);
        await shot('review-plan-picked');
        await webview().locator('.sk-dc [data-dc-thumb="A"]').click();
        await webview().locator('.sk-dc [data-dc-body] .mermaid svg').waitFor({ timeout: 5000 });
        return decisions.find(({ id }) => id === 'plan-option').decision;
    }, { needs: 'fixtures', check: true });

    await step('review-verify-results', 'Pass, Fail and Skip on the by-hand list land in verify.md, with the words given for Fail and Skip', async () => {
        await addReviewed();
        await freshSpecs();
        await openSpec('Saved filters', 'Plan');
        await webview().locator('.doc-rail button, .step-child', { hasText: 'Verify' }).first().click();
        const mark = (n, result) => webview().locator(`.sk-vc [data-step="${n}"] [data-vc-result="${result}"]`).first();
        const file = () => readFileSync(join(built.project, 'specs', REVIEWED, 'verify.md'), 'utf8');
        const wrote = async (pattern) => {
            for (let tries = 0; tries < 30; tries++) {
                if (pattern.test(file())) return;
                await page.waitForTimeout(400);
            }
            throw new Error(`verify.md never held ${pattern}`);
        };
        await mark(1, 'pass').waitFor({ timeout: 15000 });
        await mark(1, 'pass').click();
        await wrote(/- \[x\] \*\*Do:\*\* Open the board/);
        await mark(2, 'fail').click();
        await answerInput('The filter came back empty.');
        await wrote(/## What did not work[\s\S]*The filter came back empty/);
        await mark(3, 'skip').click();
        await answerInput('No team filter exists yet.');
        await wrote(/## Skipped[\s\S]*No team filter exists yet/);
        await webview().locator('.sk-vc [data-vc-counts]', { hasText: /1 skipped/ }).waitFor({ timeout: 5000 });
        return (await expectText(webview().locator('.sk-vc [data-vc-counts]'), /1 pass.*1 fail.*1 skipped/s)).replace(/\s+/g, ' ');
    }, { needs: 'fixtures', check: true });

    await step('rule-question-holds-tasks', 'With a rule question open on the plan, the footer never offers Tasks, and an answer goes to the plan step', async () => {
        const folder = '005-rule-question';
        cpSync(join(EXTENSION, 'apps', 'vscode', 'tests', 'fixtures', 'plan-blocks', REVIEWED), join(built.project, 'specs', folder), { recursive: true });
        const { history } = recordOf(folder);
        editRecord(folder, { specName: 'Rule question', status: 'planning', history: history.filter(({ step: name, kind, substep }) => !(name === 'plan' && kind === 'complete' && !substep)) });
        const plan = join(built.project, 'specs', folder, 'plan.md');
        writeFileSync(plan, readFileSync(plan, 'utf8').replace(/- \*\*Decide:\*\*.*/, 'Decide: [NEEDS CLARIFICATION: "Status transitions MUST be explicit user actions." The request marks a spec completed when its branch merges. Follow the rule or make an exception?] No tasks or code before the answer.'));
        await page.waitForTimeout(2500);
        await freshSpecs();
        await openSpec('Rule question', 'Plan');
        const tasksButton = webview().locator('footer.actions button', { hasText: /^Run tasks$/ });
        if (await tasksButton.count()) throw new Error('the footer offers Tasks while the plan waits');
        await shot('rule-question');
        // Closing the assistant's terminal closes the plan step. The question still holds the plan.
        editRecord(folder, { status: 'planned', history: [...recordOf(folder).history, { step: 'plan', substep: null, kind: 'complete', by: 'extension', at: new Date().toISOString() }] });
        await freshSpecs();
        await openSpec('Rule question', 'Plan');
        await webview().locator('footer.actions', { hasText: 'The plan waits for your answer' }).waitFor({ timeout: 15000 });
        if (await tasksButton.count()) throw new Error('the footer offers Tasks once the plan step is closed');
        const before = sentLog(built).length;
        await webview().locator('#decisions-needed button', { hasText: 'Follow the rule' }).click();
        const { prompt } = await nextSent(built, before);
        if (!/speckit\S*plan\b/i.test(prompt) || !/follow the rule/i.test(prompt)) throw new Error(`the answer went out as: ${prompt.slice(0, 160)}`);
        await page.waitForTimeout(2000);
        const now = recordOf(folder);
        if (now.history.some(({ step: name }) => name === 'tasks')) throw new Error(`the record says tasks started, status ${now.status}`);
        return `no Tasks button, open or closed; the answer went out as: ${prompt.replace(/\s+/g, ' ').slice(0, 120)}`;
    }, { needs: 'fixtures', check: true });

    await step('approve-saves-review', 'The footer\'s next step saves the document as reviewed, on the spec and on the plan', async () => {
        const said = [];
        for (const [folder, name, button, doc] of [['006-approve-spec', 'Approve spec', 'Run plan', 'spec'], ['007-approve-plan', 'Approve plan', 'Run tasks', 'plan']]) {
            cpSync(join(EXTENSION, 'apps', 'vscode', 'tests', 'fixtures', 'plan-blocks', REVIEWED), join(built.project, 'specs', folder), { recursive: true });
            editRecord(folder, { specName: name, ...(doc === 'spec' ? { currentStep: 'specify', status: 'specified', history: recordOf(folder).history.filter(({ step: at }) => at === 'specify') } : {}) });
            if (doc === 'spec') for (const file of ['plan.md', 'verify.md']) rmSync(join(built.project, 'specs', folder, file));
            await page.waitForTimeout(2500);
            await freshSpecs();
            await openSpec(name, doc === 'spec' ? 'Specification' : 'Plan');
            await webview().locator('footer.actions button', { hasText: new RegExp(`^${button}$`) }).click();
            const { reviews } = await recorded(folder, `a review of ${doc}`, ({ reviews = {} }) => Boolean(reviews[doc]?.fingerprint));
            said.push(`${button} saved ${Object.keys(reviews).join(', ')}`);
        }
        return said.join('; ');
    }, { needs: 'fixtures', check: true });

    const addChain = async () => {
        if (existsSync(join(built.project, 'specs', '011-photo-first'))) return;
        const chain = [['011-photo-first', 'Photo first', {}], ['012-photo-second', 'Photo second', { extends: 'specs/011-photo-first' }], ['013-photo-third', 'Photo third', { supersedes: 'specs/012-photo-second' }]];
        for (const [folder, specName, links] of chain) {
            writeTeamboardRun(EXTENSION, join(built.project, 'specs', folder), 'implementing');
            editRecord(folder, { specName, ...links, ...(folder.startsWith('011') ? { decisions: [{ id: 'd1', decision: 'Photos are stored beside the profile, never in the feed.', by: 'you', at: new Date().toISOString() }] } : {}) });
        }
        await page.waitForTimeout(2500);
    };

    await step('spec-chain', 'The Overview draws the specs before and after, lists the earlier decisions, and a click opens the other spec', async () => {
        await addChain();
        await freshSpecs();
        await openSpec('Photo second');
        await webview().locator('.rail-overview').first().click();
        const card = webview().locator('.dossier-section[aria-label="Spec chain"]');
        await card.waitFor({ timeout: 15000 });
        const rows = (await card.locator('.spec-chain__row').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim());
        if (rows.length !== 3) throw new Error(`${rows.length} rows: ${rows.join(' | ')}`);
        await webview().locator('.dossier', { hasText: 'Photos are stored beside the profile' }).first().waitFor({ timeout: 10000 });
        await scrollTo(card, 'start', 24);
        await shot('spec-chain-card');
        await card.locator('button', { hasText: 'Photo first' }).click();
        for (let tries = 0; tries < 30 && !says(await headerName(), 'Photo first'); tries++) await page.waitForTimeout(300);
        if (!says(await headerName(), 'Photo first')) throw new Error(`the click opened "${await headerName()}"`);
        return rows.join(' | ');
    }, { needs: 'fixtures', check: true });

    await step('spec-tab', 'A comment on the Overview opens the spec it is on, each story shows its tasks, and Other actions offers Clarify', async () => {
        writeTeamboardRun(EXTENSION, join(built.project, 'specs', '014-photo-comments'), 'tasked', { comments: [
            { id: 'ref-tab-1', doc: 'spec', anchor: { heading: 'Why this exists', blockText: 'Members want to put their own photo there, without filing a ticket.', line: 11 }, comment: 'Name who approves a photo.', status: 'pending', createdAt: new Date().toISOString() },
        ] });
        editRecord('014-photo-comments', { specName: 'Photo comments' });
        const tasks = join(built.project, 'specs', '014-photo-comments', 'tasks.md');
        writeFileSync(tasks, readFileSync(tasks, 'utf8').replace(/- \[ \] \*\*(T00\d)\*\*/g, '- [ ] $1 [US1]').replace('- [ ] T001', '- [x] T001'));
        await page.waitForTimeout(2500);
        await freshSpecs();
        await openSpec('Photo comments');
        await webview().locator('.rail-overview').first().click();
        await webview().locator('.dossier-log > summary').click();
        const link = webview().locator('.comment-jump').first();
        await link.waitFor({ timeout: 15000 });
        await link.click();
        await webview().locator('.step-tab[aria-current="page"]', { hasText: 'Specification' }).waitFor({ timeout: 15000 });
        await webview().locator('.inline-comment', { hasText: 'Name who approves' }).first().waitFor({ timeout: 10000 });
        const counts = (await webview().locator('#markdown-content .lg-sp-count').allInnerTexts()).filter(text => /\d+ of \d+/.test(text));
        if (!counts.length) throw new Error('no task count on the spec page');
        await webview().locator('footer.actions button', { hasText: 'Other actions' }).click();
        await expectText(webview().locator('.action-menu'), /Clarify/);
        return `counts ${counts.join(', ')}; Clarify offered`;
    }, { needs: 'fixtures', check: true });

    // VS Code draws the find box over the panel, outside the page, which greys its arrows when nothing matches.
    const findBox = () => page.locator('.simple-find-part.visible').first();
    const openFind = async (inside) => {
        await inside.click();
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+f' : 'Control+f');
        await findBox().waitFor({ timeout: 8000 });
        return findBox().locator('input, textarea').first();
    };
    const closeFind = async () => {
        await page.keyboard.press('Escape');
        await page.locator('.simple-find-part.visible').first().waitFor({ state: 'hidden', timeout: 5000 });
    };
    /** Types in the find box and says whether VS Code found it. */
    const found = async (input, text) => {
        await input.fill('');
        await input.pressSequentially(text);
        await page.waitForTimeout(1500);
        return !(await findBox().locator('.codicon-find-next-match').first().evaluate(arrow => arrow.classList.contains('disabled')));
    };
    /** Finds a word that is in the panel and refuses one that is not, so a box that always says yes fails. */
    const finds = async (inside, text) => {
        const input = await openFind(inside);
        if (!(await found(input, text))) throw new Error(`"${text}" was not found`);
        if (await found(input, 'zqxjkv')) throw new Error('the box says it found a word that is not there');
        await found(input, text);
    };

    await step('find-viewer', 'Cmd+F finds text in the spec viewer', async () => {
        await freshSpecs();
        await openSpec('Demo — Planned', 'Specification');
        await finds(webview().locator('#markdown-content p, #markdown-content li').first(), 'CSV');
    }, { needs: 'fixtures', check: true });

    await step('find-folded', 'Cmd+F finds a word that sits only in a folded section, and opens the fold', async () => {
        await addChain();
        await freshSpecs();
        await openSpec('Photo first');
        await webview().locator('.rail-overview').first().click();
        const fold = webview().locator('.dossier-log:not([open])');
        await fold.waitFor({ timeout: 15000 });
        const word = await webview().locator('body').evaluate(body => {
            const shown = body.innerText.toLowerCase();
            const walker = document.createTreeWalker(body.querySelector('.dossier-log__body'), NodeFilter.SHOW_TEXT);
            const folded = [];
            while (walker.nextNode()) folded.push(walker.currentNode.data);
            return folded.join(' ').match(/[a-z]{6,}/gi)?.find(candidate => !shown.includes(candidate.toLowerCase()));
        });
        if (!word) throw new Error('every word in the folds also shows on the page');
        const input = await openFind(webview().getByText('Let a Teamboard member').first());
        if (!(await found(input, word))) throw new Error(`"${word}" was not found`);
        if (!(await webview().locator('.dossier-log[open]').count())) throw new Error(`"${word}" was found, but the fold stayed shut`);
        return `"${word}" found, the fold opened`;
    }, { needs: 'fixtures', check: true });

    await step('find-builder', 'Cmd+F finds text in the Workflow Builder', async () => {
        await clear();
        await command('Open Workflow Builder');
        await webview().locator('.pb-step').first().waitFor({ timeout: 20000 });
        if (await webview().locator('.builder-project').count()) throw new Error('one project alone shows a Project menu');
        await finds(webview().locator('.builder-title').first(), 'specify');
    }, { needs: 'fixtures', check: true });

    await step('find-create-panel', 'Cmd+F finds text in a create panel', async () => {
        await clear();
        await setPanes(['Bugs'], true);
        await pane('Bugs').locator('.pane-header').hover();
        await pane('Bugs').locator('.pane-header a.action-label[aria-label^="New Bug"]').click();
        await webview().locator('textarea').first().waitFor({ timeout: 15000 });
        await finds(webview().locator('h1, h2, label').first(), 'bug');
    }, { needs: 'fixtures', check: true });

    await step('find-escape-keeps-spec', 'Escape in the find box closes the box and leaves New Spec open with its text', async () => {
        await clear();
        await pane('Specs').locator('.pane-header').hover();
        await pane('Specs').locator('.pane-header a.action-label[aria-label^="New Spec"]').click();
        const area = webview().locator('#specContent');
        await area.waitFor({ timeout: 15000 });
        if (await webview().locator('#projectSelector').isVisible()) throw new Error('one project alone shows a Project menu');
        await finds(webview().locator('h1, h2, label').first(), 'workflow');
        await closeFind();
        await page.waitForTimeout(800);
        if (!(await area.count())) throw new Error('Escape in the find box closed an empty New Spec');
        const text = 'Let a member mute a thread.';
        await area.fill(text);
        await finds(area, 'mute');
        await shot('find-new-spec');
        await closeFind();
        await page.waitForTimeout(800);
        const asked = () => page.locator('.monaco-dialog-box').count();
        if (await asked()) throw new Error('Escape in the find box asked to discard the spec');
        // Finding a word can move the focus into the form, so Escape pressed there must close the box too.
        await finds(area, 'mute');
        await area.click();
        await closeFind();
        await page.waitForTimeout(800);
        if (await asked()) throw new Error('Escape in the form, with the find box open, asked to discard the spec');
        if ((await area.inputValue()) !== text) throw new Error('the text is gone');
        return 'open and intact, empty and with text, with the focus in the box and in the form';
    }, { needs: 'fixtures', check: true });

    await step('new-spec-cancel', 'Cancel in New Spec asks before it drops typed text, keeps it when you stay, and closes on Discard', async () => {
        const area = webview().locator('#specContent');
        const text = 'Let a member mute a thread.';
        await area.fill(text);
        const box = page.locator('.monaco-dialog-box');
        const cancel = () => webview().locator('#cancelBtn').click();
        await cancel();
        const asked = await expectText(box, /Discard this spec\?/);
        await shot('new-spec-cancel-asks');
        await box.locator('.monaco-button', { hasText: 'Cancel' }).click();
        await box.waitFor({ state: 'detached', timeout: 5000 });
        if ((await area.inputValue()) !== text) throw new Error('staying lost the text');
        await cancel();
        await box.locator('.monaco-button', { hasText: 'Discard' }).click();
        await area.waitFor({ state: 'detached', timeout: 5000 });
        return asked.match(/Discard this spec\?.*/)[0];
    }, { needs: 'fixtures', check: true });

    await step('one-project-alone', 'One project alone has no project rows', async () => {
        await clear();
        const rows = (await pane('Specs').locator('.monaco-list-row[aria-level="1"] .label-name').allInnerTexts()).map(text => text.trim());
        if (!rows.length || rows.some(text => !/^(Active|Completed|Archived)/.test(text))) throw new Error(`top rows: ${rows.join(', ')}`);
        return rows.join(', ');
    }, { needs: 'fixtures', check: true });

    await step('provider-dispatch', 'The footer\'s forward button sends its command to the assistant', async () => {
        await freshSpecs();
        await openSpec('Demo — Specified');
        await expectText(webview().locator('footer.actions'), /Run plan/);
        await webview().locator('footer.actions button', { hasText: /^Run plan$/ }).click();
        // The sent line scrolls off once the prompt it carries is printed, so the command is read wherever it shows, in whichever terminal took it.
        let text = '';
        for (let tries = 0; tries < 40; tries++) {
            text = (await page.locator('.xterm-rows').allInnerTexts()).join(' ').replace(/\s+/g, ' ');
            const sent = text.match(/\/speckit[-.](companion[-.])?plan\b/)?.[0];
            if (sent) return `${sent} reached the terminal`;
            await page.waitForTimeout(500);
        }
        throw new Error(`no plan command in the terminal, which ends "${text.slice(-120)}"`);
    }, { needs: 'fixtures', check: true });

    await step('popup-provider-changed', 'Changing the provider asks once to reload the window', async () => {
        await clear();
        const settings = join(built.user, 'User', 'settings.json');
        const before = readFileSync(settings, 'utf8');
        try {
            writeFileSync(settings, JSON.stringify({ ...JSON.parse(before), 'speckit.aiProvider': 'copilot' }, null, 2));
            const toast = page.locator('.notifications-toasts .notification-list-item', { hasText: 'AI provider changed' });
            await toast.first().waitFor({ timeout: 15000 });
            await page.waitForTimeout(800);
            if ((await toast.count()) !== 1) throw new Error(`${await toast.count()} reload prompts`);
            const buttons = await toast.first().locator('.monaco-button').allInnerTexts();
            if (!buttons.some(label => /Reload Now/.test(label))) throw new Error(`buttons: ${buttons.join(', ')}`);
            await toast.first().locator('.codicon-notifications-clear').click();
            return `once, with ${buttons.map(label => label.trim()).join(', ')}`;
        } finally {
            writeFileSync(settings, before);
            await page.waitForTimeout(1500);
            await command('Notifications: Clear All Notifications').catch(() => undefined);
        }
    }, { needs: 'fixtures', check: true });

    await step('specs-pane', 'The sidebar shows the Specs pane', async () => {
        await clear();
        await pane('Specs').waitFor({ timeout: 15000 });
        await pane('Specs').locator('.monaco-list-row').first().waitFor({ timeout: 15000 });
        return `${await pane('Specs').locator('.monaco-list-row').count()} row(s)`;
    });

    let tabs = [];
    await step('first-spec', 'The first spec opens in the viewer', async () => {
        const specs = pane('Specs').locator('.monaco-list-row[aria-level="2"]');
        if (!(await specs.count())) {
            await pane('Specs').locator('.monaco-list-row[aria-level="1"][aria-expanded="false"]').first().click();
        }
        await specs.first().waitFor({ timeout: 15000 });
        const name = (await specs.first().locator('.label-name').first().innerText()).trim();
        await specs.first().click();
        await webview().locator('.step-tab').first().waitFor({ timeout: 15000 });
        tabs = await webview().locator('.step-tab:not([disabled]) .step-label').allInnerTexts();
        return `${name}: ${tabs.join(', ')}`;
    });

    let lastText = '';
    for (const tab of tabs) {
        const slug = tab.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
        await step(`doc-${slug}`, `The ${tab.trim()} tab renders without an error`, async () => {
            await webview().locator('.step-tab', { has: webview().locator(`.step-label:text-is("${tab.trim()}")`) }).first().click();
            const area = webview().locator('#content-area');
            await webview().locator('.step-tab[aria-current="page"]', { hasText: tab.trim() }).waitFor({ timeout: 15000 });
            // The tab turns current before its document arrives, so wait for the page to stop showing the last one.
            let text = '';
            for (let tries = 0; tries < 30; tries++) {
                text = (await area.locator('#markdown-content').innerText()).trim();
                if (text && (text !== lastText || tries >= 10)) break;
                await page.waitForTimeout(500);
            }
            lastText = text;
            const broken = area.locator('.empty-state:visible, .activity-error:visible');
            if (await broken.count()) throw new Error(`the page says "${(await broken.first().innerText()).trim().slice(0, 80)}"`);
            if (!text) throw new Error('the page is blank');
            return `${text.length} characters`;
        });
    }
} finally {
    const resultsFile = join(OUT, `results.${THEME}.json`);
    let earlier = [];
    if (APPEND) {
        try {
            earlier = JSON.parse(readFileSync(resultsFile, 'utf8')).filter(old => !results.some(result => result.name === old.name));
        } catch {
            // no earlier results yet
        }
    }
    writeFileSync(resultsFile, JSON.stringify([...earlier, ...results], null, 2));
    await app?.close().catch(() => undefined);
    rmSync(root, { recursive: true, force: true });
}

if (SHEET) {
    for (const dir of [OUT, SHOTS].filter(Boolean)) {
        try {
            execFileSync(process.execPath, [join(HERE, 'shots-sheet.mjs'), dir], { stdio: 'inherit' });
        } catch {
            console.error(`No sheet for ${dir}`);
        }
    }
}

const failed = results.filter(result => !result.ok);
const skipped = results.filter(result => result.skipped);
const ran = results.length - skipped.length;
console.log(`\n${ran - failed.length} of ${ran} steps passed${skipped.length ? `, ${skipped.length} skipped` : ''}. Screenshots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
