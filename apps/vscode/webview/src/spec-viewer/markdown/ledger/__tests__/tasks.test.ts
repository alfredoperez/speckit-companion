/**
 * @jest-environment jsdom
 */
import { parseTaskText, parseTasksModel, isTasksDocument, phaseDone } from 'speckit-viewer/core/markdown/ledger/tasksModel';
import { preprocessLedgerTasks } from 'speckit-viewer/core/markdown/ledger/tasks';
import { applyTaskFilters } from 'speckit-viewer/view/docControls';
import { renderMarkdown, setCurrentTask } from 'speckit-viewer/core/markdown/renderer';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

const OURS = [
    '# Tasks: A check says what code it ran on',
    '',
    '## Phase 2: Foundational',
    '',
    'Files: `apps/a/specContext.ts`, `apps/b/model.ts`',
    '',
    '**Wave 1 — independent (different files):**',
    '',
    '- [x] **T001** [P] [US2] `commit` on `ViewerVerification` · apps/a/specContext.ts',
    '- [x] **T002** [P] [US2] Export the runner · apps/b/model.ts',
    '',
    '## Phase 3: User Story 1 - Record the code a check ran on (P1)',
    '',
    '- [x] **T003** [US1] Record commit · apps/c/capture.py',
    '',
    '**Checkpoint**: run checks carry the code they ran on.',
    '',
    '## Phase 4: User Story 2 - See when a check is out of date (P1)',
    '',
    '**Goal**: Someone can tell the code moved.',
    '',
    '**Wave 1 — independent (different files):**',
    '',
    '- [x] **T005** [P] [US2] pickVerified passes · apps/d/state.ts',
    '',
    '**⟶ Wait for Wave 1 to finish, then:**',
    '',
    '**Wave 2 — independent (different files):**',
    '',
    '- [ ] **T009** [P] [US2] Enrichment beside markMissingTests · apps/d/provider.ts',
    '- [ ] **T010** [P] [US2] Tests for it, waits on T009 · apps/d/a.test.ts',
    '- [ ] **T011** [P] [US2] Blocked by T009: a story ⛔',
    '',
    '**Checkpoint**: a check followed by an edit reads out of date.',
    '',
    '## Dependencies & Execution Order',
    '',
    '- Foundational → Phase 3 and Phase 4 (disjoint).',
    '- Phase 4: Wave 1 blocks Wave 2.',
].join('\n');

describe('parseTaskText', () => {
    it('reads id, markers, files and the done-when clause', () => {
        const t = parseTaskText('**T012** [P] [US3] Add the parser — done when the tests pass · src/a.ts, src/b.ts', false);
        expect(t).toMatchObject({ id: 'T012', parallel: true, story: 'US3', files: ['src/a.ts', 'src/b.ts'], doneWhen: 'the tests pass' });
        expect(t.desc).toBe('Add the parser');
    });

    it('reads a bare id and an id with a letter suffix', () => {
        expect(parseTaskText('T006a Implement traits', false).id).toBe('T006A');
    });

    it('marks blocked only when not done', () => {
        expect(parseTaskText('T1 x blocked by T2', false).blocked).toBe(true);
        expect(parseTaskText('T1 x blocked by T2', true).blocked).toBe(false);
    });
});

describe('parseTasksModel', () => {
    const model = parseTasksModel(OURS.split('\n'));

    it('builds phases, waves and story titles', () => {
        expect(model.phases.map((p) => p.key)).toEqual(['2', '3', '4']);
        expect(model.phases[2].waves.map((w) => [w.num, w.after, w.tasks.length])).toEqual([[1, null, 1], [2, 1, 3]]);
        expect(model.stories.get('US2')).toBe('See when a check is out of date');
        expect(model.phases[0].files).toHaveLength(2);
    });

    it('treats a phase of checked tasks as done', () => {
        expect(phaseDone(model.phases[1])).toBe(true);
        expect(phaseDone(model.phases[2])).toBe(false);
    });

    it('reads a check-marked heading as done even with open boxes', () => {
        const m = parseTasksModel(['## Phase 1: Setup ✅', '- [ ] T001 a', '- [x] T002 b']);
        expect(m.phases[0].title).toBe('Setup');
        expect(phaseDone(m.phases[0])).toBe(true);
    });

    it('ignores task-looking lines inside fences and non-task documents', () => {
        expect(isTasksDocument(['# Quality Checklist', '## Phase 1: x', '- [ ] T001 a'])).toBe(false);
        expect(isTasksDocument(['# T', '```', '## Phase 1: x', '- [ ] T001 a', '```'])).toBe(false);
    });
});

describe('preprocessLedgerTasks', () => {
    it('leaves other documents untouched', () => {
        const md = '# Plan\n\n- [ ] a checklist item\n';
        expect(preprocessLedgerTasks(md)).toBe(md);
    });

    it('adds the header with counts, a segmented bar and story filters', () => {
        const out = preprocessLedgerTasks(OURS, 'T009');
        expect(out).toContain('<strong>4 of 7</strong>');
        expect(out).toContain('1 running');
        expect(out).toContain('1 blocked');
        expect(out).toContain('aria-label="4 of 7 tasks done, 1 running, 1 blocked"');
        expect(out).toContain('data-lg-story="US1"');
        expect(out).toContain('See when a check is out of date');
    });

    it('draws progress as one proportional bar, however few the tasks', () => {
        const list = (n: number, done: number) => ['# Tasks: x', '', '## Phase 1: Setup', ...Array.from({ length: n }, (_, i) => `- [${i < done ? 'x' : ' '}] T${String(i + 1).padStart(3, '0')} item`)].join('\n');
        for (const [n, done] of [[40, 30], [4, 1]] as const) {
            const bar = preprocessLedgerTasks(list(n, done)).match(/<div class="lg-bar"[^>]*>(.*?)<\/div>/)![1];
            expect(bar).toBe(`<i class="lg-seg lg-seg--done" style="flex-grow:${done}"></i><i class="lg-seg lg-seg--todo" style="flex-grow:${n - done}"></i>`);
        }
    });

    describe('what is left', () => {
        const page = (md: string, running: string | null = null) => {
            const host = document.createElement('div');
            host.innerHTML = preprocessLedgerTasks(md, running);
            return { left: host.querySelector('.lg-left'), hide: !!host.querySelector('.lg-toggle'), openAll: !!host.querySelector('.lg-open-all') };
        };
        const list = (...boxes: string[]) => ['# Tasks: x', '', '## Phase 1: Setup', ...boxes.map((b, i) => `- [${b}] T00${i + 1} task ${i + 1}`)].join('\n');

        it('shows three open tasks, the running one first, and counts the rest', () => {
            const { left, hide } = page(list('x', ' ', ' ', ' ', ' ', ' '), 'T004');
            expect(left?.querySelector('.lg-left-head')?.textContent).toBe('5 tasks left');
            expect(Array.from(left!.querySelectorAll('a[data-ref]')).map((a) => a.getAttribute('data-ref'))).toEqual(['T004', 'T002', 'T003']);
            expect(left?.querySelector('.lg-left-more')?.textContent).toBe('+2 more');
            expect(hide).toBe(true);
        });

        it('names only the next task when none is started, with nothing to hide', () => {
            const { left, hide } = page(list(' ', ' ', ' '));
            expect(left?.querySelector('.lg-left-head')?.textContent).toBe('Next');
            expect(left?.querySelectorAll('li')).toHaveLength(1);
            expect(hide).toBe(false);
        });

        it('names a next task that can start, not a blocked one', () => {
            const md = ['# Tasks: x', '## Phase 1: Setup', '- [ ] T001 a, blocked by T002', '- [ ] T002 b'].join('\n');
            expect(page(md).left?.querySelector('a')?.getAttribute('data-ref')).toBe('T002');
        });

        it('offers to open every phase of a finished list, never to hide it', () => {
            expect(page(list('x', 'x'))).toEqual({ left: null, hide: false, openAll: true });
        });
    });

    it('reads every section that holds tasks as a phase, whatever its heading says', () => {
        const model = parseTasksModel([
            '# Tasks: x', '## Phase 1: Setup', '- [x] T001 a', '### Phase 1 tests: extra', '- [ ] T002 b', '## Phase N: Polish & Cross-Cutting Concerns', '- [ ] T003 c',
            '## Final Phase: Cleanup', '- [ ] T004 d', '## Release', '- [ ] T005 e', '## Notes', '- [ ] a box with no id',
        ]);
        expect(model.phases.map((p) => [p.label, p.title, p.tasks.length])).toEqual([
            ['Phase 1', 'Setup', 2], ['Phase N', 'Polish & Cross-Cutting Concerns', 1], ['Final phase', 'Cleanup', 1], ['', 'Release', 1],
        ]);
    });

    it('reads phases one level down when a plain section holds them', () => {
        const model = parseTasksModel(['# Tasks: x', '## Tasks', '### Phase 1: Setup', '- [x] T001 a', '### Phase 2: Core', '- [ ] T002 b']);
        expect(model.phases.map((p) => [p.key, p.tasks.length])).toEqual([['1', 1], ['2', 1]]);
    });

    it('counts every file a phase names, each once', () => {
        const model = parseTasksModel([
            '# Tasks: x', '## Phase 1: Setup', 'Files: `package.json`, `apps/web/package.json`',
            '- [ ] T001 Create the model in src/models/user.py, then import user.py and apps/web/package.json', '- [ ] T002 Test it · tests/user_test.py',
            '- [ ] T003 Read https://my-site.com/docs/page.html, use Node.js, set stepHistory.plan, update README.md, `index.js` and src/app/[id]/page.tsx',
        ]);
        expect(model.phases[0].files).toEqual([
            'package.json', 'apps/web/package.json', 'tests/user_test.py', 'src/models/user.py', 'README.md', 'index.js', 'src/app/[id]/page.tsx',
        ]);
    });

    it('leaves prose about phases out of the phases, and no task outside them', () => {
        const model = parseTasksModel([
            '# Tasks: x', '## Tasks', '- [ ] T001 a', '### Phase 1: Setup', '- [ ] T002 b', '## Implementation Strategy', '### Phase 1: Setup first', 'Ship it alone.',
        ]);
        expect(model.phases.map((p) => [p.title, p.tasks.length])).toEqual([['Tasks', 1], ['Setup', 1]]);
    });

    it('treats a lettered phase heading as a phase and strips the priority tag from titles', () => {
        const md = ['# Tasks: x', '', '## Phase 7b: Closure (FR-1)', '- [ ] T048a [US5] a', '', '## Phase 8: User Story 5 - Follow mode (Priority: P2)', '- [ ] T049 [US5] b'].join('\n');
        const model = parseTasksModel(md.split('\n'));
        expect(model.phases.map((p) => p.key)).toEqual(['7b', '8']);
        expect(model.stories.get('US5')).toBe('Follow mode');
        expect(model.phases[1].priority).toBe(2);
        const out = preprocessLedgerTasks(md);
        expect(out).toContain('data-phase="7b"');
        expect(out).toContain('Phase 7b');
        expect(out).not.toContain('Priority: P2');
    });

    it('keeps intro lines above the header-free phases, one block each', () => {
        const md = ['# Tasks: x', '', '**Input**: a', '**Tests**: b', 'continued', '', '## Phase 1: S', '- [ ] T001 a'].join('\n');
        const out = preprocessLedgerTasks(md);
        expect(out.indexOf('**Input**: a')).toBeLessThan(out.indexOf('lg-phase'));
        expect(out).toContain('**Input**: a\n\n**Tests**: b\ncontinued');
    });

    it('folds a done phase and opens the active one', () => {
        const out = preprocessLedgerTasks(OURS);
        expect(out).toMatch(/<details class="lg-phase line" data-line="[^"]+" data-phase="2" data-state="done" >/);
        expect(out).toMatch(/data-phase="4" data-state="active" data-story="US2" open>/);
        expect(out).toContain('2 files');
    });

    it('turns wave and wait lines into lanes and drops the wait line', () => {
        const out = preprocessLedgerTasks(OURS);
        expect(out).not.toContain('Wait for');
        expect(out).toContain('after Wave 1');
        expect(out).toContain('class="lg-lanes"');
        expect((out.match(/<details/g) ?? []).length).toBe((out.match(/<\/details>/g) ?? []).length);
    });

    it('ends a wave at its wait line and shows the line when no wave follows it', () => {
        const md = ['# Tasks: x', '', '## Phase 1: S', '', '**Wave 1:**', '', '- [ ] T001 [P] a', '- [ ] T002 [P] b', '', '**⟶ Wait for Wave 1 to finish, then:**', '', '- [ ] T003 c'].join('\n');
        const out = preprocessLedgerTasks(md);
        expect(out).toContain('2 together · starts first');
        expect(out).toMatch(/<\/details>\n<\/div>\n\n\*\*⟶ Wait for Wave 1 to finish, then:\*\*/);
    });

    it('says what a wave waits for only when the file does, also when its number repeats', () => {
        const md = ['# Tasks: x', '', '## Phase 1: S (P1, MVP)', '**Wave 1:**', '- [x] T001 a', '**⟶ Wait for T001, then:**', '- [x] T002 b', '**Wave 1:**', '- [ ] T003 c', '**Wave 2:**', '- [ ] T004 d'].join('\n');
        const model = parseTasksModel(md.split('\n'));
        expect(model.phases[0].waves.map((w) => w.after)).toEqual([null, 0, 0]);
        expect(model.phases[0]).toMatchObject({ title: 'S', priority: 1, mvp: true });
        const waves = preprocessLedgerTasks(md).match(/data-wave="\d" data-state="\w+"/g);
        expect(waves).toEqual(['data-wave="1" data-state="done"', 'data-wave="1" data-state="open"', 'data-wave="2" data-state="open"']);
    });

    it('counts the tasks above and between the phases too', () => {
        const out = preprocessLedgerTasks(['# Tasks: x', '', '- [x] **T001** a', '- [ ] No id, not a task', '', '## Phase 1: S', '- [ ] T002 b', '', '## Final Phase: Polish', '- [ ] T003 c'].join('\n'));
        expect(out).toContain('<strong>1 of 3</strong>');
        expect(out).toContain('tasks done · 2 phases');
    });

    it('prints a phase priority as written', () => {
        expect(preprocessLedgerTasks('# Tasks: x\n\n## Phase 6: User Story 4 - Discard (P4)\n- [ ] T001 a')).toContain('<span>P4</span>');
    });

    it('closes every phase, wave and lane block', () => {
        const out = preprocessLedgerTasks(OURS);
        expect((out.match(/<div/g) ?? []).length).toBe((out.match(/<\/div>/g) ?? []).length);
    });

    it('draws the dependency chain with progress, parallel bracket and note', () => {
        const out = preprocessLedgerTasks(OURS);
        expect(out).toContain('class="lg-chain"');
        expect(out).toContain('lg-chain-group--par');
        expect(out).toContain('disjoint files, may run together');
        expect(out).toContain('Wave 1 blocks Wave 2');
        expect(out).not.toContain('## Dependencies');
    });

    it('keeps the chain out of the research steps style', () => {
        expect(preprocessLedgerTasks(OURS)).not.toMatch(/class="lg-step[ "]/);
    });

    it('gives each numbered phase its own step when the names share a first word', () => {
        const md = [
            '# Tasks: Slices',
            '',
            '## Phase 1: Slice 1 - Reads the log',
            '',
            '- [x] **T001** [S1] Read the log · `a.ts`',
            '',
            '## Phase 2: Slice 2 - Opens the chat',
            '',
            '- [ ] **T002** [S2] Open the chat · `b.ts`',
            '- [ ] **T003** [S2] Fill the draft · `c.ts`',
            '',
            '## Dependencies & Execution Order',
            '',
            '- Slice 1 → Slice 2.',
            '',
        ].join('\n');
        const out = preprocessLedgerTasks(md);
        expect(out).toContain('Slice 1 - Reads the log</span> <span class="lg-chain-step-count">1/1');
        expect(out).toContain('Slice 2 - Opens the chat</span> <span class="lg-chain-step-count">0/2');
    });

    it('keeps the section as written when it is not a plain chain', () => {
        const md = OURS.replace('- Foundational → Phase 3 and Phase 4 (disjoint).', 'Some prose here.');
        expect(preprocessLedgerTasks(md)).toContain('## Dependencies & Execution Order');
    });

    it('shows the checkpoint as proved or still to prove', () => {
        const out = preprocessLedgerTasks(OURS);
        expect(out).toContain('Proved');
        expect(out).toContain('To prove · 3 of 4 tasks left');
    });

    it('replaces a user story mapping table with the titles it carried', () => {
        const md = ['# T', '## User Story Mapping', '', '| Tasks label | spec |', '|---|---|', '| US1 | User Story 5 — Configure Pager (P1) |', '', '## Phase 1: Setup', '- [ ] T001 [US1] a', '- [ ] T002 [US2] b'].join('\n');
        const out = preprocessLedgerTasks(md);
        expect(out).not.toContain('User Story Mapping');
        expect(out).toContain('Configure Pager');
    });
});

describe('task row (rendered)', () => {
    afterEach(() => setCurrentTask(null));

    it('renders states, anchors, file chips and the live state from the current task', () => {
        setCurrentTask('T009');
        const html = renderMarkdown(OURS);
        expect(html).toContain('id="ref-t009"');
        expect(html).toContain('data-task-id="T009"');
        expect(html).toContain('data-state="running"');
        expect(html).toContain('Running');
        expect(html).toContain('data-state="blocked"');
        expect(html).toContain('waits on T009');
        expect(html).toContain('data-filename="apps/d/provider.ts"');
        expect(html).not.toContain('IN PROGRESS');
        expect(html).not.toContain('task-item__marker');
    });

    it('shows the story chip only outside the story phase', () => {
        const html = renderMarkdown(OURS);
        const t001 = html.slice(html.indexOf('data-task-id="T001"'), html.indexOf('data-task-id="T002"'));
        const t005 = html.slice(html.indexOf('data-task-id="T005"'), html.indexOf('data-task-id="T009"'));
        expect(t001).toContain('lg-task-story');
        expect(t005).not.toContain('lg-task-story');
    });

    it('renders a done-when footer and escapes repository text', () => {
        const html = renderMarkdown('# T\n\n## Phase 1: A\n\n- [ ] T001 <img src=x onerror=1> — done when ok · a.ts\n');
        expect(html).toContain('Done when');
        expect(html).not.toContain('<img src=x');
    });

    it('keeps the checkbox, comment button and source line', () => {
        const html = renderMarkdown(OURS);
        expect(html).toMatch(/<input type="checkbox" [^>]*data-line="\d+"/);
        expect(html).toContain('line-add-btn');
    });
});

describe('phase and wave comment buttons', () => {
    const doc = document.implementation.createHTMLDocument('t');
    const render = (md: string): Document => {
        doc.body.innerHTML = renderMarkdown(md);
        return doc;
    };

    it('puts a "+" in each phase and wave summary with its file line', () => {
        const d = render(OURS);
        const lineOf = (title: string) => OURS.split('\n').indexOf(title) + 1;
        const phase = d.querySelector<HTMLElement>('details.lg-phase.line')!;
        expect(phase.dataset.line).toBe(String(lineOf('## Phase 2: Foundational')));
        const btn = phase.querySelector(':scope > summary > .line-add-btn') as HTMLElement;
        expect(btn.dataset.line).toBe(phase.dataset.line);
        expect(phase.querySelector(':scope > .lg-phase-body > .line-comment-slot')).not.toBeNull();
        const wave = d.querySelector<HTMLElement>('details.lg-wave.line')!;
        expect(wave.dataset.line).toBe(String(lineOf('**Wave 1 — independent (different files):**')));
        expect(wave.querySelector(':scope > summary > .line-add-btn')).not.toBeNull();
        expect(wave.querySelector(':scope > .lg-wave-body > .line-comment-slot')).not.toBeNull();
    });

    it('gives each repeated wave its own line', () => {
        const waves = Array.from(render(OURS).querySelectorAll<HTMLElement>('details.lg-wave')).map((w) => w.dataset.line);
        expect(new Set(waves).size).toBe(waves.length);
        expect(waves.every((n) => Number(n) > 0)).toBe(true);
    });

    it('anchors a phase on its own title, not its first task', () => {
        const phase = render(OURS).querySelector<HTMLElement>('details.lg-phase')!;
        expect(phase.querySelector('.line-content')?.textContent).toBe('Foundational');
    });

    it('drops the button on a heading it cannot find in the file', () => {
        const md = '# T\n\n## Phase 1: A\n\n- [ ] **T001** a · a.ts\n';
        doc.body.innerHTML = renderMarkdown(md).replace('data-line="3"', 'data-line="0"');
        const lines = ['<details class="lg-phase line" data-line="@@lg:zzz@@"><summary><button class="line-add-btn" data-line="@@lg:zzz@@" title="x">i</button></summary>'];
        const { resolveLedgerLines } = jest.requireActual('speckit-viewer/core/markdown/ledger/tasks');
        resolveLedgerLines(lines, md);
        expect(lines[0]).not.toContain('line-add-btn');
        expect(lines[0]).toContain('<details class="lg-phase"');
    });

    it('keeps the file line when frontmatter is stripped above it', () => {
        const md = '---\nname: x\n---\n# T\n\n## Phase 1: A\n\n- [ ] **T001** a · a.ts\n';
        const phase = render(md).querySelector<HTMLElement>('details.lg-phase')!;
        expect(phase.dataset.line).toBe('6');
    });
});

describe('applyTaskFilters', () => {
    const build = (): HTMLElement => {
        document.body.innerHTML = `<div id="r"><button class="lg-filter" data-lg-story="US1"></button><button class="lg-toggle"></button>` +
            `<details class="lg-phase"><ul><li class="task-item" data-story="US1" data-state="done"></li><li class="task-item" data-story="US2" data-state="todo"></li></ul></details>` +
            `<details class="lg-phase"><ul><li class="task-item" data-story="US1" data-state="done"></li></ul></details></div>`;
        return document.getElementById('r')!;
    };

    it('filters by story and hides empty phases', () => {
        const r = build();
        applyTaskFilters(r, { story: 'US2', hideDone: false });
        expect(r.querySelectorAll('li.lg-hidden')).toHaveLength(2);
        expect(r.querySelectorAll('.lg-phase.lg-hidden')).toHaveLength(1);
    });

    it('hides done rows', () => {
        const r = build();
        applyTaskFilters(r, { story: '', hideDone: true });
        expect(r.querySelectorAll('li.lg-hidden')).toHaveLength(2);
        expect(r.querySelector('.lg-toggle')!.getAttribute('aria-checked')).toBe('true');
    });
});

describe('real tasks files', () => {
    const base = '/Users/alfredoperez/dev/GitHub/speckit-companion/apps/vscode/webview/src/spec-viewer/__stories__/__fixtures__/external';
    for (const dir of ['hl-010-pager', 'iris-history-monitor-002-new-ui', 'server-108-redis-outage-resilience']) {
        const file = join(base, dir, 'tasks.md');
        (existsSync(file) ? it : it.skip)(`${dir} renders balanced with every task`, () => {
            const md = readFileSync(file, 'utf8');
            const html = renderMarkdown(md);
            const tasks = (md.match(/^\s*[-*+]\s+\[[ xX]\]\s+(?:\*\*)?T\d+/gm) ?? []).length;
            expect((html.match(/class="task-item /g) ?? []).length).toBe(tasks);
            expect((html.match(/<details/g) ?? []).length).toBe((html.match(/<\/details>/g) ?? []).length);
            expect((html.match(/<div/g) ?? []).length).toBe((html.match(/<\/div>/g) ?? []).length);
        });
    }
});
