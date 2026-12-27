// Bugs and ideas on the board: what the list says, what a page opens on, and what its button sends.

import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readReportDetail, readReports } from '../com.github.copilot/extensions/speckit-companion/reports.mjs';
import { createSpecServer } from '../com.github.copilot/extensions/speckit-companion/server.mjs';

const REPORTS = fileURLToPath(new URL('../../vscode/tests/fixtures/report-pages/.specify', import.meta.url));

describe('bugs and ideas', () => {
    let root;
    let board;
    const sent = [];

    before(async () => {
        root = mkdtempSync(join(tmpdir(), 'canvas-reports-'));
        mkdirSync(join(root, 'specs'));
        cpSync(REPORTS, join(root, '.specify'), { recursive: true });
        mkdirSync(join(root, '.github/skills/speckit-bug-test'), { recursive: true });
        writeFileSync(join(root, '.github/skills/speckit-bug-test/SKILL.md'), '# test\n');
        board = await createSpecServer({ root, send: async prompt => { sent.push(prompt); return true; } });
    });

    after(() => board.close());

    const call = async (path, body) => {
        const res = await fetch(`http://127.0.0.1:${board.port}${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-speckit-token': board.token }, body: body && JSON.stringify(body) });
        return { status: res.status, data: await res.json() };
    };
    const report = id => call(`/api/report?id=${encodeURIComponent(id)}`);

    it('lists each with its state, and nothing in a project that has none', async () => {
        const rows = (await call('/api/snapshot')).data.reports.map(r => [r.kind, r.slug, r.statusLabel, r.done]);
        assert.deepEqual(rows, [
            ['bug', 'discount-applied-twice', 'To fix', false],
            ['bug', 'export-drops-header', 'Closed', true],
            ['bug', 'search-ignores-case', 'To fix', false],
            ['idea', 'bulk-archive', 'Needs clarification', false],
            ['idea', 'dark-mode-export', 'Kill', true],
            ['idea', 'saved-filters', 'Go', true],
        ]);
        const bare = mkdtempSync(join(tmpdir(), 'canvas-bare-'));
        const other = await createSpecServer({ root: bare });
        assert.deepEqual(other.snapshot.reports, []);
        await other.close();
    });

    it('opens a bug on its story and an idea on its decision, then the reports that are written', async () => {
        const bug = (await report('.specify/bugs/export-drops-header')).data;
        assert.deepEqual(bug.documents.map(d => d.type), ['story', 'assessment']);
        assert.match(bug.documents[0].html, /What was wrong/);
        assert.doesNotMatch(bug.documents[0].html, /in the footer/);
        const idea = (await report('.specify/assessments/saved-filters')).data;
        assert.equal(idea.documents[0].type, 'decision');
        assert.ok(idea.documents.some(d => d.type === 'research'));
    });

    it('sends the command VS Code sends, and only for a step the item offers now', async () => {
        const id = '.specify/bugs/discount-applied-twice';
        assert.deepEqual((await report(id)).data.actions.map(a => a.label), ['Fix bug', 'Test again']);
        assert.equal((await call('/api/report/run', { id, action: 'bug.fix' })).status, 200);
        assert.equal(sent.at(-1).split('\n')[0], '/speckit.bug.fix slug=discount-applied-twice');
        assert.equal((await call('/api/report/run', { id: '.specify/bugs/export-drops-header', action: 'bug.fix' })).status, 400);
        await call('/api/report/run', { id, action: 'bug.test' });
        assert.equal(sent.at(-1).split('\n')[0], '/speckit-bug-test slug=discount-applied-twice', 'spelled the way the project has it');
        await call('/api/report/run', { id: '.specify/assessments/dark-mode-export', action: 'idea.intake' });
        assert.equal(sent.at(-1).split('\n')[0], '/speckit.assess.intake slug=dark-mode-export Start again from the existing reports in .specify/assessments/dark-mode-export/.');
        assert.equal((await call('/api/report/run', { id: '.specify/bugs/nope', action: 'bug.fix' })).status, 404);
    });

    it('hands New spec the description of an idea that got a go', async () => {
        const { actions, specDescription } = (await report('.specify/assessments/saved-filters')).data;
        assert.equal(actions[0].id, 'idea.createSpec');
        assert.match(specDescription, /Source: \.specify\/assessments\/saved-filters\//);
    });

    it('keeps an idea open until it has a verdict, opens it on its latest stage, and reads the ideas folder from settings with comments', async () => {
        const own = mkdtempSync(join(tmpdir(), 'canvas-ideas-'));
        const ideas = join(own, 'docs', 'ideas');
        for (const [slug, files] of Object.entries({ later: { decision: '# Decision: Later\n\n- **Verdict**: maybe later\n' }, half: { intake: '# Idea Intake: Half\n', concept: '# Concept: Half\n' } })) {
            mkdirSync(join(ideas, slug), { recursive: true });
            for (const [kind, text] of Object.entries(files)) writeFileSync(join(ideas, slug, `${kind}.md`), text);
        }
        mkdirSync(join(own, '.vscode'));
        writeFileSync(join(own, '.vscode', 'settings.json'), '{\n  // ours\n  "speckit.assessmentsDirectory": "docs/ideas",\n}\n');
        const rows = readReports(own);
        assert.deepEqual(rows.map(r => [r.slug, r.done]), [['half', false], ['later', false]]);
        assert.equal(readReportDetail(own, rows[0], []).opensOn, 'concept');
    });

    it('answers 404 for a bug whose files are gone', async () => {
        const id = '.specify/bugs/search-ignores-case';
        rmSync(join(root, id), { recursive: true });
        assert.equal((await report(id)).status, 404);
    });

    it('offers no step while the extension is turned off', async () => {
        mkdirSync(join(root, '.specify/extensions'), { recursive: true });
        writeFileSync(join(root, '.specify/extensions/.registry'), JSON.stringify({ extensions: { bug: { enabled: false } } }));
        const { actions, off } = (await report('.specify/bugs/export-drops-header')).data;
        assert.deepEqual([actions, off], [[], 'bug']);
    });
});
