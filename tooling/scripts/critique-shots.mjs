// Pictures every Storybook story under a title prefix, one folder a title, with a sheet and an inventory, so a design review starts from the whole set.
// usage: node tooling/scripts/critique-shots.mjs [--base http://localhost:6006] [--match "VS Code Extension/Spec Viewer"] [--out .shots/critique]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const arg = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > -1 ? process.argv[at + 1] : fallback;
};
const base = arg('base', 'http://localhost:6006');
const match = arg('match', 'VS Code Extension/Spec Viewer');
const out = resolve(arg('out', '.shots/critique'));
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const index = await fetch(`${base}/index.json`).then(r => r.json()).catch(() => undefined);
if (!index) {
    console.error(`Storybook is not answering at ${base}. Start it with "npm run storybook".`);
    process.exit(2);
}
const groups = new Map();
for (const entry of Object.values(index.entries)) {
    if (entry.type !== 'story' || !entry.title.startsWith(match)) continue;
    if (!groups.has(entry.title)) groups.set(entry.title, []);
    groups.get(entry.title).push(entry);
}
if (!groups.size) {
    console.error(`No story title starts with "${match}".`);
    process.exit(2);
}

const jobs = [];
for (const [title, stories] of groups) {
    const dir = join(out, slug(title.slice(match.length)) || 'root');
    mkdirSync(dir, { recursive: true });
    stories.forEach((story, at) => jobs.push({ story, dir, file: join(dir, `${String(at + 1).padStart(2, '0')}-${slug(story.name)}.png`) }));
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const broken = [];
const shoot = async job => {
    const narrow = /narrow|420px/i.test(job.story.name);
    const page = await browser.newPage({ viewport: { width: narrow ? 520 : 1100, height: 800 }, deviceScaleFactor: 2 });
    try {
        await page.goto(`${base}/iframe.html?id=${job.story.id}&viewMode=story`, { waitUntil: 'networkidle', timeout: 30000 });
        await page
          .waitForFunction(
            () => !document.body.classList.contains('sb-show-preparing-story') && document.querySelector('#storybook-root')?.childElementCount > 0,
            { timeout: 20000 },
          )
          .catch(() => {});
        await page.waitForTimeout(600);
        if (await page.locator('.sb-errordisplay').first().isVisible().catch(() => false)) broken.push(job.story.id);
        await page.screenshot({ path: job.file, fullPage: true });
    } catch {
        broken.push(job.story.id);
    } finally {
        await page.close();
    }
};
const queue = [...jobs];
await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) await shoot(queue.shift());
}));
await browser.close();

const sheet = join(dirname(fileURLToPath(import.meta.url)), 'shots-sheet.mjs');
const lines = [`# Story inventory: ${match}`, '', `${jobs.length} stories in ${groups.size} groups.`, ''];
for (const [title, stories] of groups) {
    const dir = join(out, slug(title.slice(match.length)) || 'root');
    execFileSync('node', [sheet, dir, '--cols', '4'], { stdio: 'ignore' });
    lines.push(`## ${title} (${stories.length})`, '', ...stories.map(story => `- ${story.name}${broken.includes(story.id) ? ' (did not render)' : ''}`), '');
}
writeFileSync(join(out, 'inventory.md'), lines.join('\n'));
console.log(`${jobs.length} stories in ${groups.size} groups → ${out}${broken.length ? `; ${broken.length} did not render` : ''}`);
