#!/usr/bin/env node
// Films the landing page's four hero loops at 1600x1000 and 30 fps, and writes hero-<id>.webm, .mp4 and -poster.png into content/media/web.
//
//   node tooling/scripts/build-hero-loops.mjs                 # all four
//   node tooling/scripts/build-hero-loops.mjs overview talk   # some of them
//
// overview, talk and steps drive the Teamboard stories in Storybook. sidebar moves a pointer over real-window stills, so shoot those first:
//   node tooling/scripts/desktop-check.mjs --shots .shots --only shot-hero-sidebar
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT, ensureStorybook, launchChrome, openStory } from './lib/storybook-browser.mjs';

const FPS = 30;
const WIDTH = 800, HEIGHT = 500;
const OUT = join(REPO_ROOT, 'content', 'media', 'web');
const SHOTS = join(REPO_ROOT, '.shots');
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const POINTER = '<svg width="20" height="24" viewBox="0 0 20 24"><path d="M2 1v18l4.6-4.3 3 6.9 3.4-1.5-3-6.7h6.4z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';

/** One loop: frames written in order, a pointer drawn on the page, and the last moments faded back into the first frame. */
function film(page, folder) {
    let count = 0;
    let at = { x: 640, y: 330 };
    const file = (n) => join(folder, `${String(n).padStart(4, '0')}.png`);
    const self = {
        async point({ x, y }) {
            at = { x, y };
            await page.mouse.move(x, y);
            await page.evaluate(({ x, y, svg }) => {
                let pointer = document.getElementById('hero-pointer');
                if (!pointer) {
                    pointer = document.createElement('div');
                    pointer.id = 'hero-pointer';
                    pointer.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;filter:drop-shadow(0 1px 2px rgb(0 0 0 / .35))';
                    pointer.innerHTML = svg;
                    document.body.append(pointer);
                }
                pointer.style.transform = `translate(${x - 2}px, ${y - 1}px)`;
            }, { x, y, svg: POINTER });
        },
        async frame() { await page.screenshot({ path: file(++count) }); },
        /** The picture held still: one screenshot, copied. */
        async hold(seconds) {
            await self.frame();
            for (let left = Math.round(seconds * FPS) - 1; left > 0; left--) { copyFileSync(file(count), file(count + 1)); count++; }
        },
        async move(to, seconds = 0.6) {
            const from = at;
            const steps = Math.round(seconds * FPS);
            for (let i = 1; i <= steps; i++) {
                const t = ease(i / steps);
                await self.point({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
                await self.frame();
            }
        },
        async scroll(selector, to, seconds) {
            const from = await page.$eval(selector, (el) => el.scrollTop);
            const steps = Math.round(seconds * FPS);
            for (let i = 1; i <= steps; i++) {
                await page.$eval(selector, (el, top) => { el.scrollTop = top; }, from + (to - from) * ease(i / steps));
                await self.frame();
            }
        },
        frames: () => count,
        file,
    };
    return self;
}

const centre = async (locator) => {
    const box = await locator.first().boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** A Teamboard story in the loop's own frame, which is narrow enough for the viewer's compact header. */
async function story(page, id) {
    await openStory(page, id);
    await page.addStyleTag({ content: `#storybook-root > * { width: ${WIDTH}px !important; height: ${HEIGHT}px !important; } * { scroll-behavior: auto !important; }` });
    await page.waitForTimeout(400);
}
const topOf = (page, selector, gap = 24) => page.evaluate(({ selector, gap }) => {
    const area = document.getElementById('content-area');
    const target = [...document.querySelectorAll(selector.css)].find((el) => el.offsetParent && el.textContent.includes(selector.text));
    return Math.max(0, area.scrollTop + target.getBoundingClientRect().top - area.getBoundingClientRect().top - gap);
}, { selector, gap });

const LOOPS = {
    async overview(page, reel) {
        await story(page, 'scenes-teamboard-run--a-6-completed-overview');
        await reel.hold(1.4);
        for (const [title, seconds, read] of [['Checks', 0.8, 0.7], ['Decisions', 0.9, 1.4], ['Requirements', 0.8, 1.2]]) {
            await reel.scroll('#content-area', await topOf(page, { css: '#content-area h2', text: title }), seconds);
            await reel.hold(read);
        }
        await reel.scroll('#content-area', 0, 1);
        await reel.hold(0.2);
    },
    async talk(page, reel) {
        await story(page, 'scenes-clip-states--d-1-no-comments');
        // The story mounts the page without its click handlers; this wires the product's own.
        await page.evaluate(async () => {
            const name = performance.getEntriesByType('resource').map((entry) => entry.name).find((url) => /editor\/inlineEditor\.ts/.test(url));
            (await import(name)).setupLineActions();
        });
        const line = page.locator('.line', { hasText: 'FR-003' }).first();
        await page.$eval('#content-area', (el, top) => { el.scrollTop = top; }, await topOf(page, { css: '.line', text: 'FR-003' }, 16));
        await reel.point({ x: 640, y: 330 });
        await reel.hold(0.5);
        await reel.move(await centre(line));
        await reel.move(await centre(line.locator('.line-add-btn')), 0.5);
        await reel.hold(0.2);
        await line.locator('.line-add-btn').click();
        await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
        for (const letter of 'Say what happens to the original file.') {
            await page.keyboard.type(letter);
            await reel.hold(1 / FPS);
            await reel.frame();
        }
        const add = page.getByRole('button', { name: /^add comment$/i }).last();
        await reel.move(await centre(add), 0.5);
        await add.click();
        await page.waitForTimeout(300);
        await reel.hold(0.7);
        const refine = page.locator('footer button', { hasText: 'Refine' });
        await reel.move(await centre(refine), 0.6);
        await reel.hold(0.3);
        await refine.first().click();
        // In the product the extension marks the sent comment applied and refreshes the page; there is no extension here, so this does it.
        await page.evaluate(async () => {
            const url = (pattern) => performance.getEntriesByType('resource').map((entry) => entry.name).find((name) => pattern.test(name));
            const { viewerState } = await import(url(/spec-viewer\/signals\.ts/));
            const { restoreComments } = await import(url(/editor\/restoreComments\.ts/));
            const line = [...document.querySelectorAll('.line')].find((el) => el.textContent.includes('FR-003'));
            viewerState.value = { ...viewerState.value, reviewComments: [{
                id: 'hero', doc: 'spec', status: 'applied', comment: 'Say what happens to the original file.', createdAt: '2026-05-19T13:04:00.000Z',
                anchor: { heading: 'Functional Requirements', blockText: 'FR-003 An uploaded photo is stored as a 256 by 256 pixel square and replaces the member’s previous photo.', line: Number(line.dataset.line) },
            }] };
            restoreComments();
        });
        await page.waitForTimeout(300);
        await reel.hold(1.2);
    },
    async steps(page, reel) {
        await story(page, 'scenes-teamboard-run--a-5-implementing-three-of-six');
        const tab = (name) => page.locator('.compact-nav button, nav button', { hasText: name }).locator('visible=true');
        await tab('Specification').first().click();
        await page.waitForTimeout(500);
        await reel.point({ x: 640, y: 330 });
        await reel.hold(1);
        for (const [name, read] of [['Plan', 1.3], ['Tasks', 2], ['Specification', 0.3]]) {
            await reel.move(await centre(tab(name)), 0.6);
            await tab(name).first().click();
            await page.waitForTimeout(500);
            await reel.hold(read);
        }
        await reel.move({ x: 640, y: 330 }, 0.5);
    },
    async sidebar(page, reel) {
        const still = (name) => ({ src: `data:image/png;base64,${readFileSync(join(SHOTS, `${name}.png`)).toString('base64')}`, rects: JSON.parse(readFileSync(join(SHOTS, `${name}.rects.json`), 'utf8')) });
        const [spec, bug, steering] = ['spec', 'bug', 'steering'].map((name) => still(`hero-sidebar-${name}`));
        // The frame starts under the title bar, and the whole window's width fits in it.
        const TOP = 35, SCALE = WIDTH / spec.rects.window[0];
        const at = ([x, y, w, h]) => ({ x: (x + Math.min(w / 2, 120)) * SCALE, y: (y + h / 2 - TOP) * SCALE });
        await page.setContent(`<style>body{margin:0;overflow:hidden}img{position:absolute;left:0;top:-${TOP * SCALE}px;width:${WIDTH}px}</style><img>`);
        const show = async (picture) => { await page.$eval('img', async (img, src) => { img.src = src; await img.decode(); }, picture.src); };
        await show(spec);
        await reel.point({ x: 560, y: 330 });
        await reel.hold(1);
        await reel.move(at(spec.rects.rects.bug), 0.8);
        await show(bug);
        await reel.hold(1.6);
        await reel.move(at(bug.rects.rects.spec), 0.6);
        await show(spec);
        await reel.hold(0.7);
        await reel.move(at(spec.rects.rects.steering), 0.7);
        await show(steering);
        await reel.hold(0.3);
        await reel.move(at(steering.rects.rects.constitution), 0.5);
        await reel.hold(1.3);
    },
};

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' });

function encode(id, reel, folder) {
    const out = (suffix) => join(OUT, `hero-${id}${suffix}`);
    const seconds = reel.frames() / FPS;
    const fade = 0.4;
    // The end fades into the first frame, so the loop has no jump.
    const input = ['-framerate', String(FPS), '-i', join(folder, '%04d.png'), '-loop', '1', '-framerate', String(FPS), '-t', String(fade), '-i', reel.file(1),
        '-filter_complex', `[0][1]xfade=duration=${fade}:offset=${(seconds - fade).toFixed(3)},setsar=1,format=yuv420p`, '-an'];
    const log = join(folder, 'pass');
    const vp9 = ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '34', '-row-mt', '1', '-g', '240', '-deadline', 'good', '-cpu-used', '2', '-passlogfile', log];
    ffmpeg(...input, ...vp9, '-pass', '1', '-f', 'null', '-');
    ffmpeg(...input, ...vp9, '-pass', '2', out('.webm'));
    ffmpeg(...input, '-c:v', 'libx264', '-crf', '22', '-preset', 'veryslow', '-profile:v', 'main', '-level', '4.0', '-movflags', '+faststart', out('.mp4'));
    ffmpeg('-i', out('.webm'), '-frames:v', '1', '-compression_level', '100', '-pred', 'mixed', out('-poster.png'));
    console.log(`hero-${id}: ${seconds.toFixed(1)} s, ${reel.frames()} frames`);
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LOOPS);
const unknown = ids.filter((id) => !LOOPS[id]);
if (unknown.length) {
    console.error(`no loop named ${unknown.join(', ')}; there are ${Object.keys(LOOPS).join(', ')}`);
    process.exit(2);
}
const storybook = await ensureStorybook();
const browser = await launchChrome();
try {
    mkdirSync(OUT, { recursive: true });
    for (const id of ids) {
        const folder = mkdtempSync(join(tmpdir(), `hero-${id}-`));
        const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 2 });
        try {
            const reel = film(page, folder);
            await LOOPS[id](page, reel);
            encode(id, reel, folder);
        } finally {
            await page.close();
            rmSync(folder, { recursive: true, force: true });
        }
    }
} finally {
    await browser.close();
    storybook?.kill();
}
