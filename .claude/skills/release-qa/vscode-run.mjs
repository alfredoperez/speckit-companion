// Builds one spec by pressing VS Code's own buttons, with the real Claude in the terminal.
// usage: node vscode-run.mjs <compiled checkout> <project> <out dir> "<request>" [minutes, default 55] [spec folder to resume]
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
const [ext, project, out, request, minutes = '55', resume] = process.argv.slice(2);
const { _electron } = createRequire(join(ext, 'package.json'))('playwright-core');
mkdirSync(out, { recursive: true });
const root = mkdtempSync('/tmp/skreal-'), user = join(root, 'user');
mkdirSync(join(user, 'User'), { recursive: true });
writeFileSync(join(user, 'User/settings.json'), JSON.stringify({
  'workbench.colorTheme': 'Quiet Light', 'workbench.startupEditor': 'none', 'workbench.secondarySideBar.defaultVisibility': 'hidden',
  'chat.commandCenter.enabled': false, 'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'window.dialogStyle': 'custom',
  'terminal.integrated.gpuAcceleration': 'off', 'terminal.integrated.confirmOnKill': 'never', 'terminal.integrated.confirmOnExit': 'never',
  'speckit.aiProvider': 'claude', 'speckit.permissionMode': 'auto-approve' }));
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|CODEX|ANTHROPIC_|MCP|FACTORY)/.test(k)));
const t0 = Date.now(), say = m => console.log(`${((Date.now() - t0) / 60000).toFixed(1)}m ${m}`);
const before = new Set(readdirSync(join(project, 'specs')));
const app = await _electron.launch({ executablePath: '/Applications/Visual Studio Code.app/Contents/MacOS/Code', env, timeout: 60000,
  args: [project, `--extensionDevelopmentPath=${ext}`, `--user-data-dir=${user}`, `--extensions-dir=${join(root, 'x')}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-updates', '--window-size=1680,1050'] });
const page = await app.firstWindow();
await page.waitForSelector('.monaco-workbench', { timeout: 60000 });
const web = () => page.frameLocator('iframe.webview.ready').last().frameLocator('iframe#active-frame');
const pane = t => page.locator('.pane', { has: page.locator(`.pane-header h3.title:text-is("${t}")`) });
let n = 0; const shot = async w => { await page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${w}.png`) }).catch(() => {}); };
try {
  const bar = page.locator('.activitybar a[aria-label*="SpecKit"], .activitybar a[aria-label*="Spec"]').first();
  await page.waitForTimeout(4000);
  if (!(await pane('Specs').count())) await bar.click();
  if (!resume) {
  await pane('Specs').locator('.pane-header').hover();
  await pane('Specs').locator('.pane-header a.action-label[aria-label^="New Spec"]').click();
  await web().locator('#specContent').fill(request);
  await shot('new-spec');
  await web().locator('footer.spec-editor-actions button', { hasText: 'Create Spec' }).click();
  say('pressed Create Spec');
  }
  let spec = resume, last = '', pressed = {}, seen = 0;
  const ctx = () => { try { return JSON.parse(readFileSync(join(project, 'specs', spec, '.spec-context.json'), 'utf8')); } catch { return {}; } };
  while (Date.now() - t0 < Number(minutes) * 60000) {
    await page.waitForTimeout(5000);
    spec ??= readdirSync(join(project, 'specs')).find(d => !before.has(d) && statSync(join(project, 'specs', d)).isDirectory());
    if (!spec) continue;
    const c = ctx(), foot = web().locator('footer.actions');
    let text = (await foot.innerText({ timeout: 1500 }).catch(() => '')).replace(/\s+/g, ' ');
    const now = `${c.status} · ${text}`;
    if (now !== last) { say(`${spec}: ${now}`); last = now; await shot(`${c.status ?? 'none'}`); }
    if (!text && existsSync(join(project, 'specs', spec, 'spec.md')) && Date.now() - seen > 60000) {
      seen = Date.now();
      const r = pane('Specs').locator('.monaco-list-row', { hasText: c.specName ?? spec }).first();
      await r.click({ timeout: 3000 }).then(() => say('opened the spec from the side bar'), e => say(`row: ${e.message.split('\n')[0]}`));
      continue;
    }
    if (c.status === 'completed' || c.status === 'archived') { say('completed'); break; }
    if (/running/i.test(text)) continue;
    const go = foot.locator('.actions-right button.primary:not([disabled]):not(.action-split__more)').first();
    if (await go.count().catch(() => 0)) {
      const label = (await go.innerText().catch(() => '')).trim();
      if (!label || (pressed[label] && Date.now() - pressed[label] < 180000)) continue;
      if (/^Refine/.test(label)) continue;
      const toast = page.locator('.notifications-toasts.visible .notification-list-item');
      while (await toast.count()) { say('closed a message: ' + (await toast.first().innerText()).replace(/\s+/g, ' ').slice(0, 160)); await toast.first().hover(); await toast.first().locator('.codicon-notifications-clear').click({ timeout: 4000 }); await page.waitForTimeout(400); }
      await go.click({ timeout: 8000 }); pressed[label] = Date.now(); say(`pressed ${label}`);
      await page.waitForTimeout(3000);
      await shot(`pressed-${label.replace(/\W+/g, '-')}`);
    }
  }
  for (const tab of ['Overview', 'Spec', 'Plan', 'Tasks']) {
    const t = web().locator('.step-tab, [role="tab"], nav button', { hasText: tab }).first();
    if (await t.click({ timeout: 4000 }).then(() => true, () => false)) { await page.waitForTimeout(1500); await shot(`end-${tab}`); }
  }
} catch (e) { say(`ERROR ${e.message}`); await shot('error'); }
await app.close().catch(() => {});
