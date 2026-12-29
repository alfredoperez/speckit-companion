import { readFileSync } from 'fs';
import { join } from 'path';
import { preprocessCallouts, preprocessHtmlComments, preprocessUserStories, preprocessTaskPhases, preprocessRequirements, preprocessEntities, preprocessChecklist, preprocessTechnicalContext, preprocessConstitution, preprocessDecisions } from '../preprocessors';
import { renderMarkdown, setTaskSummaries } from '../renderer';

describe('preprocessTaskPhases', () => {
    it('wraps a "## Phase N:" heading in a phase-header block with the phase number', () => {
        const out = preprocessTaskPhases('## Phase 2: Foundational (Blocking Prerequisites)\n');

        expect(out).toContain('class="phase-header"');
        expect(out).toContain('Phase 2');
        expect(out).toContain('Foundational (Blocking Prerequisites)');
        expect(out).toContain('id="phase-2"');
    });

    it('lifts the MVP marker and priority tag into chips and strips them from the title', () => {
        const out = preprocessTaskPhases('## Phase 3: User Story 1 — Trustworthy status (P1) 🎯 MVP\n');

        expect(out).toContain('phase-chip mvp');
        expect(out).toContain('phase-chip prio p1');
        expect(out).toContain('User Story 1 — Trustworthy status');
        expect(out).not.toContain('🎯');
        expect(out).not.toMatch(/\(P1\)/);
    });

    it('leaves a non-phase H2 heading untouched', () => {
        const input = '## Dependencies & Execution Order\n';

        expect(preprocessTaskPhases(input)).toBe(input);
    });

    it('transforms every phase heading in a multi-phase document', () => {
        const input = [
            '## Phase 1: Setup (Shared Infrastructure)',
            '',
            '- [X] T001 do a thing',
            '',
            '## Phase 4: User Story 2 (P1)',
            '',
        ].join('\n');

        const out = preprocessTaskPhases(input);
        const headers = out.match(/class="phase-header"/g) ?? [];

        expect(headers).toHaveLength(2);
        expect(out).toContain('- [X] T001 do a thing');
    });

    it('survives the full renderMarkdown pipeline alongside the task list', () => {
        const tasks = [
            '## Phase 3: User Story 1 — Trustworthy status (P1) 🎯 MVP',
            '',
            '- [X] T010 Implement deriveViewerState',
            '- [ ] T011 Wire the header badge',
            '',
        ].join('\n');

        const html = renderMarkdown(tasks);

        // Phase header rendered (not a raw "## Phase" heading)…
        expect(html).toContain('class="lg-phase line"');
        expect(html).toContain('lg-phase-chip');
        expect(html).not.toContain('<h2>Phase 3');
        // …and the checkbox list below it still renders as task items.
        expect(html).toContain('class="task-item');
        expect(html).toContain('<input type="checkbox" checked');
        // The id is a chip ahead of the description, not part of the sentence.
        expect(html).toContain('<span class="lg-task-title">Implement deriveViewerState</span>');
    });
});

describe('preprocessRequirements', () => {
    it('turns an FR bullet into an accent-badged req-row', () => {
        const out = preprocessRequirements('- **FR-001** The system MUST keep the layout.\n');

        expect(out).toContain('class="req-row" data-kind="fr"');
        expect(out).toContain('>FR-001<');
        expect(out).toContain('The system');
    });

    it('tags SC bullets with the success kind and renders inline code/bold', () => {
        const out = preprocessRequirements('- **SC-002**: The `banner` MUST **stack** below.\n');

        expect(out).toContain('data-kind="sc"');
        expect(out).toContain('<code');
        expect(out).toContain('<strong>stack</strong>');
    });

    it('leaves key-entity bold labels and plain bullets untouched', () => {
        expect(preprocessRequirements('- **SpecContext**: the document.\n'))
            .toBe('- **SpecContext**: the document.\n');
        expect(preprocessRequirements('- A single width threshold.\n'))
            .toBe('- A single width threshold.\n');
    });

    it('fires on the real reference specs (327 + 349)', () => {
        const root = join(__dirname, '../../../../../..');
        const spec327 = readFileSync(join(root, 'specs/327-install-banner-responsive/spec.md'), 'utf8');
        const spec349 = readFileSync(join(root, 'specs/349-cleanup-followups/spec.md'), 'utf8');

        const html327 = renderMarkdown(spec327);
        const html349 = renderMarkdown(spec349);

        // 327: 8 FRs + 5 SCs become ledger rows
        expect((html327.match(/lg-sp-row lg-sp-(?:req|sc) /g) ?? []).length).toBeGreaterThanOrEqual(13);
        expect(html327).toContain('lg-sp-req ');
        expect(html327).toContain('lg-sp-sc ');
        // 349: story cards and requirement rows render as ledger components
        expect(html349).toContain('lg-sp-story');
        expect(html349).toContain('lg-sp-req ');
    });
});

describe('preprocessEntities', () => {
    it('turns Key Entities bullets into entity rows with name + qualifier + desc', () => {
        const md = [
            '### Key Entities',
            '',
            '- **SpecContext** (`.spec-context.json`) — the per-spec lifecycle record.',
        ].join('\n');
        const out = preprocessEntities(md);

        expect(out).toContain('class="entity-row"');
        expect(out).toContain('class="entity-name"');
        expect(out).toContain('class="entity-paren"');
        expect(out).toContain('the per-spec lifecycle record');
    });

    it('only transforms bullets inside the Key Entities section', () => {
        const md = [
            '## Assumptions',
            '- **Something** bold but not an entity',
            '',
            '### Key Entities',
            '- **Event log** — the append-only finish log',
        ].join('\n');
        const out = preprocessEntities(md);

        expect(out).toContain('- **Something** bold but not an entity'); // untouched
        expect(out).toContain('class="entity-row"'); // entity transformed
        expect((out.match(/entity-row/g) ?? []).length).toBe(1);
    });
});

describe('preprocessChecklist', () => {
    const checklist = [
        '# Specification Quality Checklist: Demo',
        '',
        '**Purpose**: Validate completeness',
        '',
        '## Content Quality',
        '- [x] No implementation details',
        '- [x] Focused on user value',
        '- [ ] Overview present',
        '',
        '## Notes',
        '- A trailing note.',
    ].join('\n');

    it('groups checklist sections into cards with a count', () => {
        const out = preprocessChecklist(checklist);

        expect(out).toContain('class="ck-group"');
        expect(out).toContain('class="ck-count">2 of 3<'); // 2 of 3 checked
        expect(out.match(/ checked>/g)).toHaveLength(2);
    });

    it('gives each box the line of its item in the file, repeated items included', () => {
        const source = ['---', 'x: 1', '---', '# UX Checklist', '- [ ] Same', '## A', '- [ ] Same', '## B', '- [ ] Same'].join('\n');
        const out = preprocessChecklist(source.split('\n').slice(3).join('\n'), source);
        expect([...out.matchAll(/data-line="(\d+)"/g)].map((m) => m[1])).toEqual(['5', '7', '9']);
    });

    it('draws a checklist with no second-level heading, and keeps a wrapped item whole', () => {
        const out = preprocessChecklist('# UX Checklist\n\n- [x] One\n- [ ] Two that\n  goes on\n- [ ] Three\n\n### Layout\n\nLook at each page.\n\n- [x] Four');
        expect(out).toContain('>Checklist</span><span class="ck-count">1 of 3<');
        expect(out).toContain('Two that goes on');
        expect(out).toContain('>Layout</span><span class="ck-count">1 of 1<');
        expect(out).toContain('Look at each page.');
        expect(out).not.toMatch(/^- \[/m);
    });

    it('leaves a tasks page that names a checklist, and boxes inside a fence', () => {
        const tasks = '# Tasks: Checklist tab\n\n- [ ] T001 Do';
        expect(preprocessChecklist(tasks)).toBe(tasks);
        const sample = '# API Checklist\n\n## Format\n\n```\n- [ ] CHK001 sample\n```';
        expect(preprocessChecklist(sample)).toBe(sample);
    });

    it('keeps a section in one card when an item has a detail or an item under it', () => {
        const out = preprocessChecklist('# A Checklist\n\n## A\n- [x] One\n  - detail\n  - [ ] Inner\n- [ ] Two\n\n## B\n1. Open\n2. Look\n\n- [ ] Three');
        expect(out).toContain('>A</span><span class="ck-count">1 of 3<');
        expect(out).toContain('data-line="6"');
        expect(out).toContain('1. Open\n2. Look');
    });

    it('leaves the Notes section as plain markdown', () => {
        const out = preprocessChecklist(checklist);
        expect(out).toContain('## Notes');
        expect(out).toContain('- A trailing note.');
    });

    it('does not touch a non-checklist document (tasks.md with ## Phase)', () => {
        const tasks = '# Tasks\n\n## Phase 1: Setup\n- [x] **T001** do it\n';
        expect(preprocessChecklist(tasks)).toBe(tasks);
    });
});

describe('tasks.md capture merge (setTaskSummaries)', () => {
    afterEach(() => setTaskSummaries(null));

    it('renders the captured did + files under a task when a summary exists', () => {
        setTaskSummaries({
            T001: { did: 'Made the banner a query container', files: ['webview/styles/spec-viewer/_install-banner.css'] },
        });
        const html = renderMarkdown('- [x] **T001** Make the banner responsive\n');

        expect(html).toContain('task-item__capture');
        expect(html).toContain('Made the banner a query container');
        expect(html).toContain('_install-banner.css');
    });

    it("shows a wave's shared note once, on the wave's first task, and keeps a task's own note", () => {
        const wave = { did: 'Starred field and filter', files: ['src/types.ts', 'src/App.tsx'], wave: 'T001-T003' };
        setTaskSummaries({
            T001: wave,
            T002: wave,
            T003: { did: 'Fixed the empty state', files: ['src/Empty.tsx'], wave: 'T001-T003' },
        });
        const html = renderMarkdown('- [x] **T001** Add the field\n- [x] **T002** Add the filter\n- [x] **T003** Empty state\n');
        const rows = html.split('<li').slice(1);

        expect(html.match(/Starred field and filter/g)).toHaveLength(1);
        expect(rows[0]).toContain('For T001–T003');
        expect(rows[1]).not.toContain('task-item__capture');
        expect(rows[2]).toContain('Fixed the empty state');
        expect(rows[2]).not.toContain('task-item__wave');
    });

    it('shows the wave note again on the next render', () => {
        const wave = { did: 'Shared', wave: 'T001-T002' };
        setTaskSummaries({ T001: wave, T002: wave });
        renderMarkdown('- [x] **T001** A\n- [x] **T002** B\n');
        expect(renderMarkdown('- [x] **T001** A\n- [x] **T002** B\n').match(/>Shared</g)).toHaveLength(1);
    });

    it('omits the capture block when no summary is set', () => {
        setTaskSummaries(null);
        const html = renderMarkdown('- [x] **T001** Make the banner responsive\n');
        expect(html).not.toContain('task-item__capture');
    });
});

describe('preprocessTechnicalContext', () => {
    it('joins a hard-wrapped continuation line to the field above it', () => {
        const md = ['## Technical Context', '', '**Language/Version**: TypeScript with React.', 'ObjectScript for the server.', '', '**Storage**: none', 'in the browser.', ''].join('\n');
        const out = preprocessTechnicalContext(md);

        expect(out.match(/class="tech-cell"/g)).toHaveLength(2);
        expect(out.match(/Technical context(?!")/g)).toHaveLength(1);
        expect(out).toContain('TypeScript with React. ObjectScript for the server.');
        expect(out).toContain('none in the browser.');
    });

    it('turns the Technical Context key/value lines into a grid', () => {
        const md = [
            '## Technical Context',
            '',
            '**Language/Version**: TypeScript 5.3+ (ES2022, strict)',
            '**Primary Dependencies**: VS Code Extension API, Preact',
            '',
            '## Constitution Check',
        ].join('\n');
        const out = preprocessTechnicalContext(md);

        expect(out).toContain('class="tech-grid"');
        expect((out.match(/class="tech-cell"/g) ?? []).length).toBe(2);
        expect(out).toContain('class="tech-key"');
        expect(out).toContain('TypeScript 5.3+');
    });

    it('leaves bold key/value lines outside the section untouched', () => {
        const md = '## Summary\n\n**Branch**: 060-x\n';
        expect(preprocessTechnicalContext(md)).toBe(md);
    });
});

describe('preprocessConstitution', () => {
    it('turns PASS/FAIL bullets into verdict rows', () => {
        const md = [
            '## Constitution Check',
            '',
            '- **I. Extensibility**: PASS — schema accepts unknown fields.',
            '- **II. Spec-Driven Workflow**: FAIL — needs a gate.',
            '',
            '## Project Structure',
        ].join('\n');
        const out = preprocessConstitution(md);

        expect((out.match(/class="pl-gate-row /g) ?? []).length).toBe(2);
        expect(out).toContain('pl-gate-row--pass');
        expect(out).toContain('pl-gate-row--fail');
        expect(out).toContain('1 of 2 fails');
        expect(out).toContain('schema accepts unknown fields');
    });

    it('leaves bold bullets outside the Constitution section untouched', () => {
        const md = '## Notes\n\n- **Thing**: PASS — not a constitution row\n';
        expect(preprocessConstitution(md)).toBe(md);
    });

    it('renders the real 060 plan.md grid + verdict rows through the pipeline', () => {
        const root = join(__dirname, '../../../../../..');
        const plan = readFileSync(join(root, 'specs/060-spec-context-tracking/plan.md'), 'utf8');
        const html = renderMarkdown(plan);

        expect(html).toContain('class="tech-grid"');
        expect(html).toContain('class="pl-gate-row pl-gate-row--pass"');
        expect(html).toMatch(/All \d+ pass</);
    });

});

describe('renderTable escaped pipes', () => {
    it('keeps an escaped-pipe cell as one column and unescapes the pipe', () => {
        const md = ['| Field | Type |', '|---|---|', '| `x` | `"a" \\| "b"` |', ''].join('\n');
        const html = renderMarkdown(md);
        const body = html.split('<tbody>')[1] ?? '';

        expect((body.match(/<td>/g) ?? []).length).toBe(2);
        expect(html).toContain('"a" | "b"');
    });
});

describe('preprocessDecisions', () => {
    it('wraps each Decision block in a card with field rows', () => {
        const md = [
            '## Decision 1: Status vocabulary',
            '',
            '**Decision**: use a closed enum.',
            '**Rationale**: simpler for the viewer.',
            '',
            '## Decision 2: Source of truth',
            '',
        ].join('\n');
        const out = preprocessDecisions(md);

        expect((out.match(/class="decision-card"/g) ?? []).length).toBe(2);
        expect(out).toContain('Decision 1');
        expect(out).toContain('decision-label--rationale');
    });

    it('does not touch a doc with no Decision headings', () => {
        const md = '## Summary\n\nText.\n';
        expect(preprocessDecisions(md)).toBe(md);
    });
});

describe('acceptance scenarios', () => {
    it('keeps the scenario as one flowing sentence with inline keyword emphasis', () => {
        const md = ['**Acceptance Scenarios**:', '', '1. **Given** a spec, **When** I open it, **Then** it loads.', ''].join('\n');
        const html = renderMarkdown(md);

        // Inline <strong> keywords, not stacked .gwt-step rows.
        expect(html).not.toContain('gwt-step');
        expect(html).toContain('<strong class="keyword-given">Given</strong>');
        expect(html).toContain('<strong class="keyword-then">Then</strong>');
        // The sentence text stays intact (no per-clause line splitting).
        expect(html).toContain('a spec,');
    });
});

describe('scenario keywords', () => {
    it('leaves a lowercase "given" or "when" inside a sentence unhighlighted', () => {
        const md = ['**Acceptance Scenarios**:', '', '1. **Given** a failure, **When** it shows, **Then** the reason given by the API is shown, even when unavailable.', ''].join('\n');
        const html = renderMarkdown(md);

        expect(html).toContain('<strong class="keyword-given">Given</strong>');
        expect(html).toContain('<strong class="keyword-when">When</strong>');
        expect(html).toContain('reason given by the API');
        expect(html).toContain('even when unavailable');
        expect(html.match(/keyword-given/g)).toHaveLength(1);
        expect(html.match(/keyword-when/g)).toHaveLength(1);
    });
});

describe('inline-comment affordance on components', () => {
    it('wraps a requirement row as a commentable line with the + button', () => {
        const html = renderMarkdown('- **FR-001** The system MUST do X.\n');

        expect(html).toContain('class="line component-line"');
        expect(html).toContain('class="line-add-btn"');
        expect(html).toContain('class="req-row"');
    });

    it('wraps a key-entity row as a commentable line', () => {
        const html = renderMarkdown('### Key Entities\n\n- **Thing** — a thing.\n');

        expect(html).toContain('class="line component-line"');
        expect(html).toContain('class="entity-row"');
    });
});

describe('preprocessors leave fenced text alone', () => {
    const fenced = (body: string): string => '```md\n' + body + '\n```';

    it.each([
        ['a callout', '**Note:** keep this', preprocessCallouts],
        ['a phase heading', '## Phase 1: Setup', preprocessTaskPhases],
        ['a user story heading', '### User Story 1 - Sign in (Priority: P1)', preprocessUserStories],
        ['an html comment', '<!-- keep this -->', preprocessHtmlComments],
    ])('does not rewrite %s inside a fence', (_name, body, pass) => {
        const src = fenced(body);

        expect(pass(src)).toBe(src);
    });

    it.each([
        ['a callout', '**Note:** change this', preprocessCallouts],
        ['a phase heading', '## Phase 1: Setup', preprocessTaskPhases],
        ['a user story heading', '### User Story 1 - Sign in (Priority: P1)', preprocessUserStories],
        ['an html comment', '<!-- change this -->', preprocessHtmlComments],
    ])('still rewrites %s outside a fence', (_name, body, pass) => {
        const src = body + '\n\n' + fenced('x') + '\n\n' + body;
        const out = pass(src);

        expect(out).not.toBe(src);
        expect(out).toContain(fenced('x'));
        expect(out.split(fenced('x')).every((part) => !part.includes(body))).toBe(true);
    });

    it('handles a comment that wraps a fence as one comment, not as two halves', () => {
        const src = 'before\n<!--\nExample:\n```bash\nspecify init\n```\n-->\nafter';
        const out = preprocessHtmlComments(src);

        expect(out).toContain('<details class="template-instructions">');
        expect(out).not.toContain('-->');
        expect(out).toContain('```bash\nspecify init\n```');
    });

    it('still converts a real comment after a fence that holds a lone comment opener', () => {
        const src = '```md\n<!-- an opener with no end\n```\n\n<!-- real instructions -->\nafter';
        const out = preprocessHtmlComments(src);

        expect(out).toContain('```md\n<!-- an opener with no end\n```');
        expect(out).toContain('<details class="template-instructions">');
        expect(out).toContain('real instructions');
        expect(out).not.toContain('<!-- real instructions -->');
    });

    it('leaves a comment alone when it opens inside a fence', () => {
        const src = '```md\n<!--\nkeep\n-->\n```';

        expect(preprocessHtmlComments(src)).toBe(src);
    });

    it('gives a document without a fence the same output as before', () => {
        const src = '**Note:** a\n\n## Phase 2: Core\n';

        expect(preprocessCallouts(src)).toContain('callout-note');
        expect(preprocessTaskPhases(src)).toContain('phase-header');
    });

    it('stops a callout at the fence that follows it', () => {
        const out = preprocessCallouts('**Note:** first line\n```js\n**Warning:** inside\n```');

        expect(out).toContain('```js\n**Warning:** inside\n```');
        expect(out).not.toContain('callout-warning');
    });

    it('keeps the rendered text of a fenced note as written', () => {
        const html = renderMarkdown('```md\n**Note:** literal\n## Phase 1: X\n```\n');

        expect(html).toContain('**Note:** literal');
        expect(html).not.toContain('class="callout');
        expect(html).not.toContain('phase-header');
    });
});
