import { preprocessSpecLedger, setSpecLedgerTasks, setSpecRequest } from '../ledger/specDoc';
import { isSpecDocument, parseTasks, splitScenario } from '../ledger/specModel';
import { renderMarkdown } from '../renderer';

const SPEC = [
    '# Feature Specification: New Monitor Interface',
    '',
    '**Feature Branch**: `002-new-ui`',
    '',
    '**Created**: 2026-10-09',
    '',
    '**Status**: Clarified',
    '',
    '**Input**: User description: "uma interface web nova"',
    '',
    '## User Scenarios & Testing *(mandatory)*',
    '',
    '### User Story 1 - See the health at a glance (Priority: P1)',
    '',
    'An operator opens the monitor and sees whether the instance is healthy.',
    '',
    '**Why this priority**: The Overview is the first screen.',
    '',
    '**Independent Test**: Turn it on and compare every figure (FR-001).',
    '',
    '**Acceptance Scenarios**:',
    '',
    '1. **Given** the interface is on, **When** the Overview opens, **Then** all metrics are shown (FR-001).',
    '2. **Given** a metric is a warning, **When** it is shown, **Then** status is text as well as color.',
    '3. **Given** the Overview stays open, **When** the interval passes, **Then** figures update.',
    '',
    '---',
    '',
    '### User Story 2 - Sign in once (Priority: P2)',
    '',
    'A user signs in once.',
    '',
    '### Edge Cases',
    '',
    '- A period crosses a daylight-saving change: times stay in order',
    '- Several thousand processes are running: the list stays responsive',
    '',
    '## Requirements *(mandatory)*',
    '',
    '### Functional Requirements',
    '',
    '- **FR-001**: The Overview MUST show all metrics.',
    '- **FR-002**: The interface MUST start switched off.',
    '- **FR-009a**: A cache operation MUST be abandoned after **at most 1 second**.',
    '',
    '### Key Entities *(include if feature involves data)*',
    '',
    '- **Overview metric**: a named figure with value and status.',
    '',
    '## Success Criteria *(mandatory)*',
    '',
    '### Measurable Outcomes',
    '',
    '- **SC-001**: Each operator spots every non-ok metric within 5 seconds (US1, FR-001).',
    '- **SC-008**: ~~Four of five participants rate it clearer~~ (withdrawn)',
    '',
    '## Assumptions',
    '',
    '- The Overview refreshes every 10 seconds by default.',
    '',
    '## Clarifications',
    '',
    '### Session 2026-10-09',
    '',
    '- Q: What happens to the old pages? -> A: They are marked obsolete (FR-002).',
    '- Q: Should the export include hidden columns?',
].join('\n');

const lines = (html: string, cls: string) => html.split('\n').filter((l) => l.includes(cls));

describe('Ledger spec document', () => {
    beforeEach(() => setSpecLedgerTasks(null));

    describe('isSpecDocument', () => {
        it('recognises a spec and leaves plans, tasks and checklists alone', () => {
            expect(isSpecDocument(SPEC)).toBe(true);
            expect(isSpecDocument('# Implementation Plan\n\n## Summary\n\ntext')).toBe(false);
            expect(isSpecDocument('# Tasks\n\n## Phase 1: Setup\n\n- [ ] T001 x')).toBe(false);
            expect(isSpecDocument('# Requirements Checklist\n\n## Requirements\n\n- **FR-001** x')).toBe(false);
        });
        it('returns a non-spec document unchanged', () => {
            const plan = '# Plan\n\n## Summary\n\ntext';
            expect(preprocessSpecLedger(plan)).toBe(plan);
        });
    });

    describe('SpecHeader and StoryIndex', () => {
        const out = preprocessSpecLedger(SPEC);
        it('titles the page with what the header says, and no counts', () => {
            expect(out).toContain('<h1 class="lg-sp-title" id="new-monitor-interface">New Monitor Interface</h1>');
            expect(lines(out, 'lg-sp-header')[0]!.replace(/<[^>]+>/g, '')).toBe('New Monitor Interface002-new-ui · Created Oct 9, 2026 · Clarified');
            expect(out).not.toContain('2 stories');
        });
        it('lists each story with a jump link and priority', () => {
            expect(out).toContain('href="#ref-us-1"');
            expect(out).toContain('one is P1');
            expect(out.match(/An operator opens the monitor/g)).toHaveLength(1);
        });
        it('puts the review card before the story list', () => {
            const html = renderMarkdown(SPEC.replace('## User Scenarios', '## Decisions needed\n\n- **Problem:** Nobody sees the health.\n\n## User Scenarios'));
            const card = html.indexOf('class="sk-rf"');
            expect(card).toBeGreaterThan(html.indexOf('lg-sp-header'));
            expect(card).toBeLessThan(html.indexOf('lg-sp-index'));
        });
        it('gives one story its heading and no list of one', () => {
            const one = preprocessSpecLedger(SPEC.replace(/### User Story 2[\s\S]*?(?=### Edge Cases)/, ''));
            expect(lines(one, 'lg-sp-index')[0]).toContain('User stories');
            expect(one).not.toContain('lg-sp-index-row');
        });
        it('prints a story priority as written', () => {
            const out = preprocessSpecLedger(SPEC.replace('(Priority: P2)', '(P4)'));
            expect(lines(out, 'lg-sp-index')[0]).toContain('<span>P4</span>');
            const none = preprocessSpecLedger(SPEC.replace(' (Priority: P2)', ''));
            expect(lines(none, 'lg-sp-index')[0]).not.toContain('<span>P2</span>');
        });

        it('keeps the story list when no User Scenarios heading holds it', () => {
            const html = renderMarkdown(SPEC.replace(/^## User Scenarios.*$/m, '## Decisions needed\n\n- **Problem:** Nobody sees the health.\n'));
            expect(html).toContain('lg-sp-index');
            expect(html.indexOf('class="sk-rf"')).toBeLessThan(html.indexOf('lg-sp-index'));
        });
        it('opens every main section with a level 2 heading and its count', () => {
            const heads = [...out.matchAll(/<h2 class="lg-heading">(.*?)<\/h2>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ''));
            expect(heads).toEqual([
                'User stories 2 · one is P1', 'Edge cases 2', 'Requirements 3', 'Key entities 1',
                'Success criteria 2 · 1 withdrawn', 'Assumptions 1', 'Clarifications 2 · session Oct 9, 2026 · 1 open',
            ]);
            expect(out).not.toContain('User Scenarios');
        });
        it('leaves out a tail that covers no row or every row', () => {
            const none = preprocessSpecLedger(SPEC.replace(/^- \*\*SC-008.*$/m, '- **SC-008**: It is clear'));
            expect(none).not.toContain('withdrawn');
            expect(none).not.toContain('unconfirmed');
        });
        it('heads Requirements once', () => {
            expect(out).not.toMatch(/^#+ (?:Functional )?Requirements$/m);
        });
        it('strips (mandatory) and the include-if note from headings', () => {
            expect(preprocessSpecLedger(SPEC.replace('### User Story 1', 'Read this first.\n\n### User Story 1'))).toContain('## User Scenarios & Testing\n');
            expect(out).not.toMatch(/\(mandatory\)|include if/);
        });
    });

    describe('StoryCard', () => {
        const out = preprocessSpecLedger(SPEC);
        const card = lines(out, 'lg-sp-story')[0];
        it('wraps the whole story with its anchor, priority, why and test-alone block', () => {
            expect(card).toContain('id="ref-us-1"');
            expect(card).toContain('lg-priority');
            expect(card).toContain('WHY P1');
            expect(card).toContain('Test it alone');
            expect(card).not.toContain('**');
        });
        it('splits scenarios into Given / When / Then rows and folds the rest', () => {
            expect(card).toContain('lg-sp-kw--given');
            expect(card).toContain('lg-sp-kw--then');
            const four = SPEC.replace('3. **Given** the Overview', '3. **Given** a, **When** b, **Then** c.\n4. **Given** the Overview');
            expect(lines(preprocessSpecLedger(four), 'lg-sp-story')[0]).toContain('2 more scenarios');
        });
        it('never folds a single scenario away', () => {
            expect(card).toContain('figures update');
            expect(card).not.toContain('<details');
        });
        it('chips the requirements the story names and flags an unresolved one', () => {
            expect(card).toContain('data-ref="FR-001"');
        });
        it('says when a story has no independent test', () => {
            expect(lines(out, 'lg-sp-story')[1]).toContain('No independent test written.');
        });
        it('says nothing about tests in a spec where no story has one', () => {
            const short = SPEC.replace(/\*\*Independent Test\*\*.*\n/, '');
            expect(preprocessSpecLedger(short)).not.toContain('No independent test written.');
        });
        it('shows progress and built-by only when tasks are given', () => {
            expect(card).not.toContain('Built by');
            setSpecLedgerTasks('- [x] T001 [US1] a FR-001\n- [ ] T002 [US1] b\n- [x] T003 [US1] c');
            const withTasks = lines(preprocessSpecLedger(SPEC), 'lg-sp-story');
            expect(withTasks[0]).toContain('2 of 3');
            for (const id of ['T001', 'T002', 'T003']) expect(withTasks[0]).toContain(`data-ref="${id}"`);
            expect(withTasks[1]).toContain('Built by no tasks yet');
        });
    });

    describe('RequirementRow', () => {
        const out = preprocessSpecLedger(SPEC);
        it('emits one row per requirement with an anchor, MUST in weight, and a suffixed id', () => {
            const rows = lines(out, 'lg-sp-req ');
            expect(rows).toHaveLength(3);
            expect(rows[0]).toContain('id="ref-fr-001"');
            expect(rows[0]).toContain('<strong>MUST</strong>');
            expect(rows[2]).toContain('id="ref-fr-009a"');
            expect(rows[2]).not.toContain('**');
        });
        it('lists who references a requirement', () => {
            expect(lines(out, 'lg-sp-req ')[0]).toContain('Referenced by');
            expect(lines(out, 'lg-sp-req ')[1]).not.toContain('Referenced by');
        });
        it('shows coverage once tasks are known', () => {
            expect(lines(out, 'lg-sp-req ')[0]).not.toContain('Covered');
            setSpecLedgerTasks('- [x] T001 [US1] build FR-001');
            const rows = lines(preprocessSpecLedger(SPEC), 'lg-sp-req ');
            expect(rows[0]).toContain('Covered');
            expect(rows[1]).toContain('Untested');
        });
        it('says nothing about coverage when the tasks file names no requirement or story', () => {
            setSpecLedgerTasks('- [x] T001 build it\n- [x] T002 test it');
            const html = preprocessSpecLedger(SPEC);
            expect(html).not.toMatch(/untested/i);
            expect(html).not.toContain('no task builds it');
            expect(html).not.toContain('Built by no tasks yet');
        });
        it('still marks the gap when the tasks name only a requirement the spec no longer has', () => {
            setSpecLedgerTasks('- [x] T001 build FR-101');
            expect(lines(preprocessSpecLedger(SPEC), 'lg-sp-req ')[0]).toContain('Untested');
        });
        it('says Covered only once the tasks that name the requirement are done', () => {
            setSpecLedgerTasks('- [ ] T001 [US1] build FR-001\n- [x] T002 test FR-002\n- [ ] T003 wire FR-002');
            const rows = lines(preprocessSpecLedger(SPEC), 'lg-sp-req ');
            expect(rows[0]).not.toContain('Covered');
            expect(rows[0]).toContain('0 of 1 task');
            expect(rows[1]).not.toContain('Covered');
            expect(rows[1]).toContain('1 of 2 tasks');
        });
        it('keeps no status lane on a row with no status', () => {
            expect(lines(out, 'lg-sp-req ')[1]).not.toContain('lg-sp-trail');
        });
        it('adds a row for a requirement id the spec names but never defines', () => {
            const md = SPEC.replace('(FR-001).', '(FR-031).');
            expect(lines(preprocessSpecLedger(md), 'lg-sp-unresolved')[0]).toContain('FR-031');
        });
    });

    describe('SuccessCriteria', () => {
        const out = preprocessSpecLedger(SPEC);
        it('pulls the numbers into mono and strikes a withdrawn criterion', () => {
            const [measured, withdrawn] = lines(out, 'lg-sp-sc ');
            expect(measured).toContain('<strong class="lg-sp-num">5 seconds</strong>');
            expect(measured).toContain('Proves');
            expect(withdrawn).toContain('lg-sp-withdrawn');
            expect(withdrawn).toContain('withdrawn</span>');
        });
        it('drops the Measurable Outcomes sub-heading', () => {
            expect(out).not.toContain('Measurable Outcomes');
        });
    });

    describe('EdgeCaseList and AssumptionList', () => {
        const out = preprocessSpecLedger(SPEC);
        it('splits trigger from outcome and makes up no id', () => {
            const [first] = lines(out, 'lg-sp-edge ');
            expect(out).not.toMatch(/EC-\d|A-\d/);
            expect(first).toContain('A period crosses a daylight-saving change');
            expect(first).toContain('→ times stay in order');
        });
        it.each(['**EC-1**: ', '**E7**: ', '**[EDGE-02]:** ', 'EC-3: '])('shows the id an edge case opens with, as in "%s"', (mark) => {
            const id = mark.replace(/[^\w-]/g, '');
            const [row] = lines(preprocessSpecLedger(SPEC.replace('- A period', `- ${mark}A period`)), 'lg-sp-edge ');
            expect(row).toContain(`<span class="lg-sp-id">${id}</span>`);
            expect(row).toContain('>A period crosses');
        });
        it('never gives an edge case the id of a requirement it cites', () => {
            const cited = preprocessSpecLedger(SPEC.replace('- A period', '- **FR-001**: A period'));
            expect(cited.match(/id="ref-fr-001"/g)).toHaveLength(1);
            expect(lines(cited, 'lg-sp-edge ')[0]).toContain('FR-001');
        });
        it('calls an edge case covered only when a scenario names it', () => {
            const alike = SPEC.replace('status is text as well as color', 'a period crossing a daylight-saving change keeps times in order');
            expect(preprocessSpecLedger(alike)).not.toMatch(/Covered by a scenario|No scenario|without a scenario/);
            const named = SPEC.replace('status is text as well as color', 'times stay in order (EC-1)').replace('- A period', '- **EC-1**: A period');
            expect(lines(preprocessSpecLedger(named), 'lg-sp-edge ')[0]).toContain('Covered by a scenario');
        });
        it('marks assumptions only when some are confirmed and some are not', () => {
            expect(out).not.toContain('Assumed');
            const mixed = lines(preprocessSpecLedger(SPEC.replace('by default.', 'by default (confirmed in Q1).\n- One user.')), 'lg-sp-assume');
            expect(mixed[0]).toContain('Confirmed');
            expect(mixed[1]).toContain('Assumed');
        });
    });

    describe('Feature brief', () => {
        const input = (text: string, after = '') => SPEC.replace(/^\*\*Input\*\*.*$/m, `**Input**: ${text}${after}`);
        const request = (md: string) => lines(preprocessSpecLedger(md), 'lg-sp-request')[0] ?? '';
        const whole = (md: string) => request(md).split('<details')[1] ?? '';
        const LONG = 'Keep drafts.\n\n**Behavior**\n\n- The editor shows "Discard draft"\n- Uses `localStorage`\n\nThe rest stays.';
        afterEach(() => setSpecRequest(null));

        it('opens with what changes, then the request, then the stories', () => {
            const html = preprocessSpecLedger(SPEC.replace('## User Scenarios', '## What changes\n\nAn operator sees v1.2 health at once. It opens first,\non every visit.\n\n## User Scenarios'));
            expect(html).toContain('<p class="lg-sp-lead">An operator sees v1.2 health at once.</p><p>It opens first, on every visit.</p>');
            expect(html).not.toContain('What changes');
            const at = ['lg-sp-header', 'lg-sp-opening', 'lg-sp-request', 'lg-sp-index'].map((c) => html.indexOf(c));
            expect(at).toEqual([...at].sort((a, b) => a - b));
        });
        it('shows a short request whole, without its label or quotes', () => {
            expect(request(SPEC)).toContain('<p>uma interface web nova</p>');
            expect(request(SPEC)).not.toContain('User description');
            expect(request(SPEC)).not.toContain('<details');
        });
        it.each([['quoted', `User description: "${LONG}"`], ['not quoted', LONG], ['opened with a quote that never closes', `"${LONG}`]])('keeps a request of several lines whole when it is %s', (_kind, text) => {
            const got = preprocessSpecLedger(input(text, '\n\n**Source**: TICKET-1'));
            expect(whole(input(text))).toContain('<li>The editor shows "Discard draft"</li><li>Uses <code>localStorage</code></li>');
            expect(got.match(/The rest stays/g)).toHaveLength(1);
            expect(got).toContain('\n**Source**: TICKET-1\n');
        });
        it.each([
            ['a code block with a comment', 'Run this:\n\n```sh\n# install\nnpm i\n```\n\nLast words.', 'Last words.'],
            ['a quoted word first', '"Cancel" sits before "Save"\n\nLast words.', '"Cancel" sits before "Save"'],
            ['an inch mark', '"Make a 27" screen work.\n\nLast words."', 'Last words.'],
            ['bold labels at its end', 'Do it.\n\n**Behavior**: keep drafts.\n\n**Note**: last words.', 'last words.'],
            ['bold text that starts like a header label', 'Do it.\n\n**Source of truth** is the db.\n\nLast words.', 'Last words.'],
        ])('keeps a request whole when it has %s', (_kind, text, kept) => {
            const got = preprocessSpecLedger(input(text));
            expect(request(input(text))).toContain(kept);
            expect(got.match(/last words/gi)).toHaveLength(request(input(text)).match(/last words/gi)!.length);
            expect(got).not.toContain('lg-sp-opening');
            expect(got).toContain('lg-sp-index');
        });
        it('sends a comment to the line the words stand on', () => {
            const md = SPEC.replace('## User Scenarios', '## What changes\n\nAll is new. Yes.\n\n## User Scenarios');
            const lineOf = (cls: string) => Number(renderMarkdown(md).match(new RegExp(`data-line="(\\d+)"[^>]*>(?:(?!data-line).)*class="lg-sp ${cls}`))![1]);
            const at = (text: string) => md.split('\n').findIndex((l) => l.startsWith(text)) + 1;
            expect(lineOf('lg-sp-opening')).toBe(at('All is new.'));
            expect(lineOf('lg-sp-request')).toBe(at('**Input**'));
        });
        it('cuts a long request to the first two things it says', () => {
            const start = request(input(`"${LONG}"`)).split('<details')[0]!;
            expect(start.match(/<p>/g)).toHaveLength(2);
            expect(start).not.toContain('Behavior');
        });
        it('ends an input at its closing quote even when words follow it', () => {
            const got = preprocessSpecLedger(input('"Add a button" (from TICKET-1)', '\n\n**Source**: "the board"'));
            expect(lines(got, 'lg-sp-request')[0]).not.toContain('the board');
            expect(got).toContain('\n**Source**: "the board"\n');
        });
        it('takes the request from the record only when the document has none', () => {
            setSpecRequest('From the record');
            expect(request(SPEC)).not.toContain('From the record');
            expect(request(SPEC.replace(/^\*\*Input\*\*.*$/m, ''))).toContain('From the record');
            setSpecRequest(null);
            expect(request(SPEC.replace(/^\*\*Input\*\*.*$/m, ''))).toBe('');
        });
    });

    describe('EntityGlossary, ClarificationList', () => {
        const out = preprocessSpecLedger(SPEC);
        it('renders entities with the requirements that use them', () => {
            const md = SPEC.replace('The Overview MUST show all metrics.', 'The Overview metric MUST show all metrics.');
            expect(lines(preprocessSpecLedger(md), 'lg-sp-entity')[0]).toContain('used by');
            expect(lines(out, 'lg-sp-entity')[0]).toContain('Overview metric');
        });
        it('shows answered and open questions in a session fold', () => {
            const fold = lines(out, 'lg-sp-clars')[0];
            expect(fold).toContain('1 open');
            expect(fold).toContain('Q1');
            expect(fold).toContain('Answered');
            expect(fold).toContain('Open');
            expect(fold).toContain('<details class="lg-sp-clarfold" open>');
        });
        it('reads a question whose answer arrow sits on a following line', () => {
            const md = '# Spec\n\n## Requirements\n\n- **FR-001**: x MUST y\n\n## Clarifications\n\n### Session 2026-08-03\n\n- **Q1**: How long may it block?\n  **→ A: Immediate miss.** *Rationale*: it is safe.\n';
            const fold = lines(preprocessSpecLedger(md), 'lg-sp-clars')[0] ?? '';
            expect(fold).toContain('How long may it block?');
            expect(fold).toContain('Immediate miss.');
            expect(fold).toContain('<details class="lg-sp-clarfold" open>');
            expect(fold).not.toContain('**');
        });
    });

    describe('safety', () => {
        it('escapes markup in titles, requirements and the input', () => {
            const md = SPEC.replace('See the health at a glance', '<img src=x onerror=alert(1)>').replace('uma interface web nova', '<script>x</script>').replace('MUST show all metrics', 'MUST show <b onclick=1>');
            const out = preprocessSpecLedger(md);
            expect(out).not.toMatch(/<img src=x|<script>|<b onclick/);
        });
    });

    describe('splitScenario', () => {
        it('splits plain and bold Given / When / Then with And steps', () => {
            const steps = splitScenario('Given a, when b, then c, and d');
            expect(steps.map((s) => s.kw)).toEqual(['given', 'when', 'then', 'and']);
            expect(splitScenario('Something free-form')).toEqual([{ kw: '', text: 'Something free-form' }]);
        });
    });

    describe('parseTasks', () => {
        it('reads id, state, story marker and requirement ids', () => {
            expect(parseTasks('- [x] T001 [P] [US2] Do it for FR-007 and SC-002')).toEqual([{ id: 'T001', done: true, story: 2, refs: ['FR-007', 'SC-002'] }]);
        });
    });

    describe('through renderMarkdown', () => {
        it('renders every component as a commentable line with no raw markup left', () => {
            const html = renderMarkdown(SPEC);
            expect(html).toContain('lg-sp-header');
            expect(html).toContain('lg-sp-story');
            expect(html).toContain('class="line component-line"');
            expect(html).not.toContain('**');
            expect(html).not.toContain('&lt;div');
            expect(html).not.toContain('(mandatory)');
        });
    });
});
