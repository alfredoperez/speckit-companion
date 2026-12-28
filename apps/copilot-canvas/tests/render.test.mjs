import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSpecDetail, readSpecFacts } from '../com.github.copilot/extensions/speckit-companion/specs-core.mjs';
import { coverageRows, pullRequestOf, railFacts, renderOverview, stepTiming } from '../com.github.copilot/extensions/speckit-companion/overview.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const TEAMBOARD = join(REPO, 'apps/vscode/webview/src/spec-viewer/__fixtures__/teamboard/041-profile-photo-upload');

describe('documents render through the VS Code viewer pipeline', () => {
    it('ships the vendored renderer and stylesheet', () => {
        assert.ok(existsSync(new URL('../com.github.copilot/extensions/speckit-companion/vendor/viewer-markdown.mjs', import.meta.url)));
        assert.ok(existsSync(new URL('../com.github.copilot/extensions/speckit-companion/vendor/viewer.css', import.meta.url)));
    });

    it('renders user stories, task phases and checkboxes the way the viewer does', () => {
        const detail = readSpecDetail(REPO, 'specs/_02_demo-tasked');
        const tasks = detail.documents.find(d => d.type === 'tasks').html;
        assert.match(tasks, /class="task-item/);
        assert.match(tasks, /<input type="checkbox"/);
        const spec = detail.documents.find(d => d.type === 'spec').html;
        assert.match(spec, /user-story|<h2/);
    });
});

describe('overview dossier', () => {
    const ctx = JSON.parse(readFileSync(join(TEAMBOARD, 'spec-context.completed.json'), 'utf8'));

    it('renders the sections in the viewer\'s order', () => {
        const html = renderOverview(ctx, TEAMBOARD);
        const order = ['dossier-intent', 'aria-label="Scope"', 'aria-label="Checks"', 'aria-label="Decisions"', 'aria-label="Requirements"']
            .map(marker => html.indexOf(marker)).filter(i => i >= 0);
        assert.ok(order.length >= 3, `expected at least three sections, got ${order.length}`);
        assert.deepEqual(order, [...order].sort((a, b) => a - b));
    });

    it('carries no inline style, which the board\'s CSP would block', () => {
        const html = renderOverview(ctx, TEAMBOARD, { boardTimed: true });
        assert.ok(html.length > 0);
        assert.ok(!/style\s*=/i.test(html));
    });

    it('shows the links a record names as text, right after Intent', () => {
        const html = renderOverview({ intent: 'Search offline', specName: 'Offline search', status: 'planned', extends: 'specs/014-offline-reading', expectations: ['No sync'] }, null);
        const order = ['dossier-intent', 'aria-label="Spec chain"', 'aria-label="Scope"'].map(marker => html.indexOf(marker));
        assert.ok(order.every(i => i >= 0));
        assert.deepEqual(order, [...order].sort((a, b) => a - b));
        assert.match(html, /Extends 014/);
        assert.ok(!html.includes('<button'));
        assert.ok(!/style\s*=/i.test(html));
    });

    it('links the specs before and after this one, and lists the decisions of the one it extends', () => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-links-'));
        const write = (name, record) => {
            mkdirSync(join(root, 'specs', name), { recursive: true });
            writeFileSync(join(root, 'specs', name, 'spec.md'), '# Spec\n');
            writeFileSync(join(root, 'specs', name, '.spec-context.json'), JSON.stringify({ history: [], ...record }));
        };
        write('001-queue', { specName: 'offline queue', status: 'completed', decisions: ['Keep it in the browser'] });
        write('002-sync', { specName: 'sync', status: 'planned', extends: 'specs/001-queue' });
        write('003-retry', { specName: 'retry', status: 'draft', supersedes: '002-sync' });
        const html = readSpecDetail(root, 'specs/002-sync').overviewHtml;
        assert.match(html, /data-folder="specs\/001-queue"[^>]*>Offline Queue/);
        assert.match(html, /data-folder="specs\/003-retry"[^>]*>Retry/);
        assert.match(html, /Earlier decisions from Offline Queue[\s\S]*Keep it in the browser/);
    });

    it('shows what converge found, a check that is out of date, and a plan changed since its review', async () => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-facts-'));
        const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
        const write = (path, text) => writeFileSync(join(root, path), text);
        git('init', '-q');
        mkdirSync(join(root, 'specs/001-export'), { recursive: true });
        write('app.js', 'one\n');
        git('add', '-A');
        const tree = git('write-tree');
        // Another size: git reads a same-size edit in the same second as unchanged.
        write('app.js', 'one and two\n');
        write('specs/001-export/spec.md', '# Spec\n');
        write('specs/001-export/plan.md', '# Plan, edited\n');
        write('specs/001-export/tasks.md', '- [x] **T001** One\n- [ ] **T002** Names must be unique\n');
        write('specs/001-export/.spec-context.json', JSON.stringify({
            specName: 'export', intent: 'Export a list', status: 'implemented', currentStep: 'implement', history: [],
            convergePasses: [{ startedAt: '2026-12-20T10:00:00Z', finishedAt: '2026-12-20T10:01:00Z', added: ['T002'] }],
            verified: [{ what: 'Tests', command: 'npm test', exitCode: 0, tree, source: 'derived' }],
            reviews: { plan: { fingerprint: createHash('sha256').update('# Plan').digest('hex'), at: '2026-12-19T10:00:00Z' } },
        }));
        const detail = readSpecDetail(root, 'specs/001-export', { facts: await readSpecFacts(root, 'specs/001-export') });
        assert.match(detail.overviewHtml, /Converge found 1 gap[\s\S]*Names must be unique/i);
        assert.match(detail.overviewHtml, /out of date/i);
        assert.ok(detail.staleNotes.includes('The plan changed since you reviewed it.'));
    });

    it('leaves the steps and their times to the rail, which knows the rest', () => {
        assert.doesNotMatch(renderOverview(ctx, TEAMBOARD), /dossier-timing/);
        const rail = railFacts(ctx, { boardTimed: true });
        assert.ok(rail.note);
        assert.ok(rail.labels.specify);
    });

    it('puts what converge found on the rail, and the round it opened', () => {
        const converge = { outcome: 'gaps', passCount: 1, passes: [{ index: 1, outcome: 'gaps', addedIds: ['T002'] }], addedTasks: [{ id: 'T002', title: 'Names must be unique', checked: false }], openAdded: 1 };
        const rail = railFacts({ currentStep: 'implement', status: 'implementing', history: [] }, { facts: { converge } });
        assert.equal(rail.labels.converge, '1 gap');
        assert.equal(rail.round, 'round 2, waiting');
        assert.equal(rail.converged, true);
        assert.equal(railFacts({ history: [] }).converged, false);
    });

    it('escapes record text', () => {
        const html = renderOverview({ intent: '<img src=x onerror=alert(1)>' }, null);
        assert.ok(!html.includes('<img'));
        assert.match(html, /&lt;img/);
    });

    it('draws no empty page for a record that holds only times', () => {
        const record = { history: [{ step: 'specify', kind: 'start', by: 'extension', at: '2026-01-01T00:00:00Z' }, { step: 'specify', kind: 'complete', by: 'extension', at: '2026-01-01T00:05:00Z' }] };
        assert.equal(renderOverview(record, null), '');
        assert.equal(railFacts(record).labels.specify, '5m');
    });

    it('shows the concerns the record wrote under note', () => {
        const html = renderOverview({ intent: 'x', concerns: [{ note: 'Flaky on Windows', step: 'implement' }, 'A plain concern'] }, null);
        assert.match(html, /Flaky on Windows/);
        assert.match(html, /A plain concern/);
    });

    it('folds a solved concern away from the open ones', () => {
        const html = renderOverview({ intent: 'x', concerns: [{ note: 'Flaky on Windows', resolved: { how: 'Waits for the file' } }, { note: 'Slow start' }] }, null);
        assert.match(html, /1 open · 1 solved/);
        assert.equal(html.match(/Flaky on Windows/g).length, 1);
    });

    it('lists the files the tasks recorded and reads the pull request', () => {
        const record = { intent: 'x', task_summaries: { T001: { files: ['src/a.ts'] }, T002: { files: ['src/a.ts', 'src/b.ts'] } }, prUrl: 'https://github.com/acme/app/pull/42' };
        const html = renderOverview(record, null);
        assert.equal(html.match(/src\/a\.ts/g).length, 1);
        assert.match(html, /src\/b\.ts/);
        assert.deepEqual(pullRequestOf(record), { url: 'https://github.com/acme/app/pull/42', number: 42 });
        assert.equal(pullRequestOf({ prUrl: 'javascript:alert(1)' }), null);
    });

    it('is empty for a record with nothing to say', () => {
        assert.equal(renderOverview({ status: 'planned', history: [] }, null), '');
    });

    it('flags a named test file that is not on disk', () => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-'));
        mkdirSync(join(root, 'tests'));
        writeFileSync(join(root, 'tests/a.test.ts'), '');
        const rows = coverageRows({ coverage: { R001: { tasks: 'T001, T002', tests: ['tests/a.test.ts', 'tests/gone.test.ts'] } } }, root);
        assert.deepEqual(rows[0].tasks, ['T001', 'T002']);
        assert.deepEqual(rows[0].missingTests, ['tests/gone.test.ts']);
    });

    it('takes each step\'s duration from its start and finish', () => {
        const timing = stepTiming({ history: [
            { step: 'plan', kind: 'start', by: 'extension', at: '2026-01-01T00:00:00Z' },
            { step: 'plan', task: 'T001', kind: 'complete', by: 'ai', at: '2026-01-01T00:01:00Z' },
            { step: 'plan', kind: 'complete', by: 'extension', at: '2026-01-01T00:02:00Z' },
        ] });
        assert.equal(timing.plan.startedAt, '2026-01-01T00:00:00Z');
        assert.equal(timing.plan.completedAt, '2026-01-01T00:02:00Z');
        assert.equal(timing.plan.durationTrusted, true);
    });

    it('ends each step at its first finish, so repeats and idle time before the next step count for nothing', () => {
        const timing = stepTiming({ history: [
            { step: 'specify', substep: null, kind: 'start', by: 'extension', at: '2026-09-30T20:23:24.574Z' },
            { step: 'specify', substep: null, kind: 'complete', by: 'extension', at: '2026-09-30T20:23:47.208Z' },
            { step: 'plan', substep: null, kind: 'start', by: 'extension', at: '2026-09-30T21:17:20.000Z' },
            { step: 'plan', substep: null, kind: 'complete', by: 'ai', at: '2026-09-30T21:20:18.000Z' },
            { step: 'plan', substep: null, kind: 'complete', by: 'ai', at: '2026-09-30T21:20:19.000Z' },
            { step: 'plan', substep: null, kind: 'complete', by: 'ai', at: '2026-09-30T21:20:20.000Z' },
        ] });
        assert.equal(timing.specify.completedAt, '2026-09-30T20:23:47.208Z');
        assert.equal(timing.plan.completedAt, '2026-09-30T21:20:18.000Z');
    });

    it('shows the same phase times the viewer shows for a spec left idle between steps', () => {
        const rail = railFacts({ currentStep: 'plan', status: 'planned', history: [
            { step: 'specify', substep: null, kind: 'start', by: 'extension', at: '2026-09-30T20:23:24.574Z' },
            { step: 'specify', substep: null, kind: 'complete', by: 'extension', at: '2026-09-30T20:23:47.208Z' },
            { step: 'plan', substep: null, kind: 'start', by: 'extension', at: '2026-09-30T21:17:20.000Z' },
            { step: 'plan', substep: null, kind: 'complete', by: 'ai', at: '2026-09-30T21:20:18.000Z' },
        ] });
        assert.deepEqual(rail.labels, { specify: '22s', plan: '2m 58s' });
        assert.equal(rail.time, 'Time recorded for 2 of 4 steps');
    });
});

describe('a malformed record', () => {
    it('still renders what it holds', () => {
        const html = renderOverview({ intent: 'Keep going', history: [null, 'x'] }, null);
        assert.match(html, /Keep going/);
    });

    it('draws the spec chain without a status it cannot read', () => {
        for (const status of [42, 'constructor']) {
            assert.match(renderOverview({ status, extends: 'specs/001-a', history: [] }, null), /Extends 001/);
        }
    });
});
