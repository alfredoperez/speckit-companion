// Runs axe on every Storybook story, light and dark, and fails on a critical finding or a story that does not load.
// usage: node scan.mjs <storybook build dir> <out.json> [checkout that has playwright-core, default: the current folder]
import { createRequire } from 'node:module';
import http from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const [storybook, out, checkout = '.'] = process.argv.slice(2);
if (!storybook || !out) {
    console.error('usage: node scan.mjs <storybook build dir> <out.json> [checkout]');
    process.exit(2);
}
const root = resolve(storybook);
const { chromium } = createRequire(join(resolve(checkout), 'package.json'))('playwright-core');
const axe = readFileSync(new URL('./node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((request, response) => {
    const file = join(root, decodeURIComponent(request.url.split('?')[0]));
    if (!file.startsWith(root) || !existsSync(file)) {
        response.writeHead(404);
        return response.end();
    }
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    response.end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise(ready => server.on('listening', ready));
const base = `http://127.0.0.1:${server.address().port}`;

const stories = Object.values(JSON.parse(readFileSync(join(root, 'index.json'), 'utf8')).entries).filter(entry => entry.type === 'story');
const jobs = stories.flatMap(story => ['light', 'dark'].map(theme => ({ id: story.id, theme })));
const found = {};
const failed = [];
let scanned = 0;

// A story is a part, not a page, so the rules about page landmarks and headings do not apply to it.
const run = () => axe.run('#storybook-root', {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    rules: { region: { enabled: false }, 'page-has-heading-one': { enabled: false }, 'landmark-one-main': { enabled: false } },
}).then(result => result.violations.map(violation => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map(node => ({ target: node.target.join(' '), html: node.html.slice(0, 160) })),
})));

const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all(Array.from({ length: 6 }, async () => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    for (let job; (job = jobs.shift());) {
        try {
            await page.goto(`${base}/iframe.html?id=${job.id}&viewMode=story&globals=vscodeTheme:${job.theme === 'dark' ? 'violet' : 'capture'}`, { waitUntil: 'load', timeout: 20000 });
            await page.waitForFunction(() => document.querySelector('#storybook-root')?.children.length, undefined, { timeout: 8000 });
            await page.waitForTimeout(250);
            await page.evaluate(axe);
            for (const violation of await page.evaluate(run)) {
                const entry = (found[violation.id] ??= { impact: violation.impact, help: violation.help, nodes: [] });
                entry.nodes.push(...violation.nodes.map(node => ({ story: job.id, theme: job.theme, ...node })));
            }
            scanned++;
        } catch (error) {
            failed.push(`${job.id} ${job.theme}: ${error.message.split('\n')[0]}`);
        }
    }
}));
await browser.close();
server.close();

writeFileSync(out, JSON.stringify({ scanned, failed, found }, null, 1));
const critical = Object.entries(found).filter(([, entry]) => entry.impact === 'critical');
const pass = critical.length === 0 && failed.length === 0;
console.log(`a11y-scan ${pass ? 'PASS' : 'FAIL'}: ${scanned} page states, ${critical.length} critical rules, ${failed.length} did not load`);
for (const [id, entry] of Object.entries(found).sort((a, b) => b[1].nodes.length - a[1].nodes.length)) {
    console.log(`${entry.impact} ${id}: ${entry.nodes.length} places in ${new Set(entry.nodes.map(node => node.story)).size} stories. ${entry.help}`);
}
failed.slice(0, 10).forEach(line => console.log(`did not load: ${line}`));
process.exit(pass ? 0 : 1);
