import {
    parseTree,
    preprocessComplexity,
    preprocessConstitution,
    preprocessPlanSummary,
    preprocessProjectTree,
    preprocessTechnicalContext,
} from '../ledger/plan';
import { renderMarkdown } from '../renderer';

const PAGER_GATE = [
    '## Constitution Check',
    '',
    '*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*',
    '',
    '| Principle | Status | Notes |',
    '|-----------|--------|-------|',
    '| I. Performance First | ✅ Pass | Pager selection happens once at startup |',
    '| II. Composability & Modularity | ✅ Pass | New `pager` module with clear interfaces |',
    '',
    '## Project Structure',
].join('\n');

describe('ConstitutionCheck', () => {
    it('reads the stock three-column table into pass rows with numerals and names', () => {
        const out = preprocessConstitution(PAGER_GATE);
        expect((out.match(/class="pl-gate-row /g) ?? []).length).toBe(2);
        expect(out).toContain('<span class="pl-gate-num">II</span>');
        expect(out).toContain('Composability &amp; Modularity');
        expect(out).toContain('All 2 pass');
        expect(out).toContain('<h2 class="lg-heading">Constitution check <span class="lg-heading-count">2</span></h2>');
        expect(out).not.toContain('GATE: Must pass');
        expect(out).toContain('## Project Structure');
    });

    it('blocks the gate and counts the failing principle', () => {
        const md = '## Constitution Check\n\n| Principle | Status | Notes |\n|---|---|---|\n| I. A | ✅ Pass | ok |\n| II. B | ❌ Fail | broken |\n';
        const out = preprocessConstitution(md);
        expect(out).toContain('1 of 2 fails');
        expect(out).toContain('pl-gate-row--fail');
    });

    it('folds a check that passed, with the text under it, and opens any other with what needs a look first', () => {
        const table = (...rows: string[]) => renderMarkdown(`## Constitution Check\n\n| Principle | Status | Notes |\n|---|---|---|\n${rows.join('\n')}\n\nRe-checked after design.\n\n## Next\n`);
        const passed = table('| I. A | ✅ Pass | ok |', '| II. B | N/A | none |');
        expect(passed).toMatch(/<details class="pl-section pl-gate"[^>]*data-toc="Constitution check">/);
        expect(passed).toContain('1 pass · 1 not applicable');
        expect(passed.indexOf('Re-checked after design.')).toBeLessThan(passed.indexOf('</details>'));
        const mixed = table('| I. A | ✅ Pass | ok |', '| II. B | ⚠️ Justified | why |', '| III. C | ❌ Fail | broken |');
        expect(mixed).toContain('data-toc="Constitution check" open>');
        expect([...mixed.matchAll(/pl-gate-row--(\w+)/g)].map((m) => m[1])).toEqual(['fail', 'justified', 'pass']);
    });

    it('reads a bold verdict, and never takes the names for the results', () => {
        const out = preprocessConstitution('## Constitution Check\n\n| Principle (from the checklist) | Status |\n|---|---|\n| I. A | **PASS** — one module |\n');
        expect(out).toContain('Pass</span><');
        expect(out).toContain('>one module<');
    });

    it('closes after a fence whose comment looks like a heading', () => {
        const out = preprocessConstitution('## Constitution Check\n\n- **I. A**: PASS. Fine.\n\n```bash\n# run tests\nnpm test\n```\n\n## Next\n');
        expect(out.indexOf('npm test')).toBeLessThan(out.indexOf('</details>'));
    });

    it('marks a justified row and washes its reason', () => {
        const md = '## Constitution Check\n\n- **III. Simplicity**: JUSTIFIED — one extra module, see Complexity Tracking.\n';
        const out = preprocessConstitution(md);
        expect(out).toContain('pl-gate-row--justified');
        expect(out).toContain('pl-gate-note--why');
        expect(out).toContain('1 justified');
    });

    it.each([
        ['a table', '| Principle | Assessment |\n|---|---|\n| Simplicity | PASS. No new module. |\n'],
        ['a bullet', '- **Simplicity**: PASS. No new module.\n'],
    ])('starts the note after the period that follows the verdict, in %s', (_where, gate) => {
        expect(preprocessConstitution(`## Constitution Check\n\n${gate}`)).toContain('>No new module.<');
    });

    it('reads a two-column Principle | Assessment table', () => {
        const md = '## Constitution Check\n\n| Principle | Assessment |\n|---|---|\n| Docs are part of the change | PASS: commands doc, changelog |\n';
        const out = preprocessConstitution(md);
        expect(out).toContain('pl-gate-row--pass');
        expect(out).toContain('commands doc, changelog');
    });

    it('leaves an unfilled template section exactly as written', () => {
        const md = '## Constitution Check\n\n[Gates determined based on constitution file]\n\n## Next\n';
        expect(preprocessConstitution(md)).toBe(md);
    });

    it('escapes repository text', () => {
        const md = '## Constitution Check\n\n- **I. <img src=x onerror=1>**: PASS — <script>x</script>\n';
        const out = preprocessConstitution(md);
        expect(out).not.toContain('<img');
        expect(out).not.toContain('<script>');
    });
});

describe('ComplexityTracking', () => {
    it('turns the three-column table into ledger rows, one justified', () => {
        const md = [
            '## Complexity Tracking',
            '',
            '| Violation | Why Needed | Simpler Alternative Rejected Because |',
            '|-----------|------------|-------------------------------------|',
            '| New --waves mode | Foundational must split at Wait lines | A prose rule cannot be tested |',
        ].join('\n');
        const out = preprocessComplexity(md);
        expect(out).toContain('pl-cx-row');
        expect(out).toContain('New --waves mode');
        expect(out).toContain('Justified');
        expect(out).toContain('Complexity tracking <span class="lg-heading-count">1</span>');
    });

    it('flags a missing justification with a dashed slot and a word', () => {
        const md = '## Complexity Tracking\n\n| Violation | Why Needed | Simpler |\n|---|---|---|\n| Fourth preset | | Reusing it failed |\n';
        const out = preprocessComplexity(md);
        expect(out).toContain('Why needed: missing');
        expect(out).toContain('Needs justification');
    });

    it('shows Clear for the nothing-to-justify line', () => {
        const out = preprocessComplexity('## Complexity Tracking\n\nNo constitution violations requiring justification.\n');
        expect(out).toContain('Clear');
        expect(out).toContain('No constitution violations requiring justification.');
    });

    it('leaves the template placeholder row alone', () => {
        const md = '## Complexity Tracking\n\n| Violation | Why Needed | Simpler |\n|---|---|---|\n| [e.g., 4th project] | [current need] | [why] |\n';
        expect(preprocessComplexity(md)).toBe(md);
    });
});

describe('ProjectTree', () => {
    const fence = [
        'src/',
        '├── settings.rs          # MODIFY: Add pager fields',
        '├── pager.rs             # NEW: Selection logic',
        '└── pager/',
        '    └── mod.rs           # Module exports',
    ];

    it('reads depth, full paths, and the change word from the comment', () => {
        const entries = parseTree(fence)!;
        expect(entries.map((e) => e.depth)).toEqual([0, 1, 1, 1, 2]);
        expect(entries[1]).toMatchObject({ path: 'src/settings.rs', change: 'modified', note: 'Add pager fields' });
        expect(entries[2].change).toBe('new');
        expect(entries[4].path).toBe('src/pager/mod.rs');
        expect(entries[4].change).toBe('');
    });

    it('renders chips and a neutral New / Modified word, only when the plan says so', () => {
        const md = ['## Project Structure', '', '```text', ...fence, '```', ''].join('\n');
        const out = preprocessProjectTree(md);
        expect(out).toContain('data-file="src/pager.rs"');
        expect(out).toContain('pl-tree-stat--new');
        expect(out).toContain('pl-tree-stat--modified');
        expect((out.match(/pl-tree-stat /g) ?? []).length).toBe(2);
        expect(out).toContain('<h2 class="lg-heading">Project Structure <span class="lg-heading-count">3</span> <span class="lg-heading-tail">· 1 new · 1 modified</span></h2>');
        expect(out).not.toContain('## Project Structure');
        expect(out).not.toContain('```');
    });

    it('marks a deleted file and counts it', () => {
        const out = preprocessProjectTree(['## Project Structure', '', '```text', ...fence, '└── old_pager.rs   # DELETED: replaced by pager.rs', '```', ''].join('\n'));
        expect(out).toContain('pl-tree-row--deleted');
        expect(out).toContain('· 1 new · 1 modified · 1 deleted');
    });

    it('works on 2-space indented trees without box characters', () => {
        const entries = parseTree(['speckit-extension/', '  scripts/', '    a.py   # new: splitter']);
        expect(entries!.map((e) => e.depth)).toEqual([0, 1, 2]);
        expect(entries![2].change).toBe('new');
    });

    it('reads + and ~ marks as new and modified, with or without a #', () => {
        const entries = parseTree([
            'src/',
            '├── app.tsx          ~ start the sync',
            '├── queue/           + new entity',
            '│   └── queue.ts     + slice: enqueue, clear',
            '└── api.lib.ts       # + isNetworkError()',
        ])!;
        expect(entries.map((e) => e.name)).toEqual(['src/', 'app.tsx', 'queue/', 'queue.ts', 'api.lib.ts']);
        expect(entries.map((e) => e.change)).toEqual(['', 'modified', 'new', 'new', 'new']);
        expect(entries[3]).toMatchObject({ path: 'src/queue/queue.ts', note: 'slice: enqueue, clear' });
        expect(entries[4].note).toBe('isNetworkError()');
    });

    it('leaves fences outside a structure section, and non-trees, alone', () => {
        const md = ['## Notes', '', '```text', ...fence, '```'].join('\n');
        expect(preprocessProjectTree(md)).toBe(md);
        const flat = ['## Project Structure', '', '```text', 'just one line', '```'].join('\n');
        expect(preprocessProjectTree(flat)).toBe(flat);
    });
});

describe('TechnicalContext', () => {
    const facts = (n: number, extra = '') =>
        ['## Technical Context', '', ...Array.from({ length: n }, (_, i) => `**Fact ${i}**: value ${i}`), extra, ''].join('\n');

    it('shows an open question as a hollow ring and a word, and counts it', () => {
        const out = preprocessTechnicalContext('## Technical Context\n\n**Storage**: NEEDS CLARIFICATION\n**Testing**: jest\n');
        expect(out).toContain('Needs clarification');
        expect(out).toContain('1 open');
    });

    it('folds facts past six into a disclosure naming them', () => {
        const out = preprocessTechnicalContext(facts(8));
        expect((out.match(/class="tech-cell"/g) ?? []).length).toBe(8);
        expect(out).toContain('2 more facts · Fact 6, Fact 7');
    });

    it('keeps a wrapped value on its fact', () => {
        const out = preprocessTechnicalContext('## Technical Context\n\n**Testing**: pytest\ntest_dispatch.py\n');
        expect(out).toContain('pytest test_dispatch.py');
    });
});

describe('SummaryLede', () => {
    const plan = [
        '## Summary',
        '',
        'Implement stops building the whole phase itself. The decision lives in the script. One more. Two more. Three more.',
        '',
        PAGER_GATE,
    ].join('\n');

    it('bolds the first sentence and reads in full, with no word about a check that passed', () => {
        const out = preprocessPlanSummary(plan);
        expect(out).toContain('<strong>Implement stops building the whole phase itself.</strong> The decision lives in the script. One more. Two more. Three more.');
        expect(out).not.toMatch(/<details|pl-verdict/);
    });

    it('folds a long summary and says how much it holds', () => {
        const out = preprocessPlanSummary(plan.replace('Three more.', 'Three more. Four more. Five more. Six more.'));
        expect(out).toContain('Read the rest · 7 more sentences');
    });

    it('stays out of a document that is not a plan', () => {
        const md = '## Summary\n\nSomething.\n';
        expect(preprocessPlanSummary(md)).toBe(md);
    });

    it('leaves a template placeholder summary untouched', () => {
        const md = '## Summary\n\n[Extract from feature spec]\n\n## Technical Context\n';
        expect(preprocessPlanSummary(md)).toBe(md);
    });

    it('runs through the whole renderer', () => {
        const html = renderMarkdown(plan);
        expect(html).toContain('pl-summary');
        expect(html).toContain('pl-gate-row');
    });

    it('is a commentable line whose hidden text is the summary\'s first source line', () => {
        const html = renderMarkdown(plan);
        const card = html.match(/<div class="line component-line" data-line="\d+">[^]*?<div class="pl-card pl-summary"/);
        expect(card).not.toBeNull();
        expect(html).toContain('<span class="line-content" hidden>Implement stops building the whole phase itself. The decision lives in the script. One more. Two more. Three more.</span>');
    });
});

describe('the headings of the drawn blocks', () => {
    const heading = (md: string) => renderMarkdown(`# Plan\n\n${md}`).match(/lg-heading">([^<]+)<span class="lg-heading-count">(\d+)/)?.slice(1).map((s) => s.trim());

    it('counts call paths, and the states of a states card', () => {
        expect(heading('## Call paths\n\n```calls One\n  a() @ a.ts:1\n``` \n\n```calls Two\n  b() @ b.ts:1\n```\n')).toEqual(['Call paths', '2']);
        expect(heading('## States\n\n```states A todo\nPlain: No star. (start)\nStarred: A star.\nPlain -> Starred: press\ngrid:\nPlain | Starred\n```\n')).toEqual(['States', '2']);
    });

    it('leaves the heading of a block it cannot read as written', () => {
        expect(heading('## States\n\n```states Broken\nnothing here\n```\n')).toBeUndefined();
    });
});

describe('plain bullet plans', () => {
    it('reads "- Key: value" bullets as technical context facts', () => {
        const out = preprocessTechnicalContext('## Technical context\n\n- Rust 1.94, edition 2021.\n- Models: one per file.\n- Build/test: cargo nextest.\n');
        expect(out).toContain('tech-grid');
        expect(out).toContain('Models');
    });

    it('shows a two-column principle table with no verdicts as a pending gate', () => {
        const out = preprocessConstitution('## Constitution check\n\n| Principle | Obligation |\n|---|---|\n| I Speed | Fast. |\n');
        expect(out).toContain('pl-verdict--pending');
    });
});

describe('ConstitutionCheck verdict reading', () => {
    const row = (status: string) => preprocessConstitution(`## Constitution Check\n\n| Principle | Status | Notes |\n|---|---|---|\n| I. A | ${status} | n |\n`);

    it('reads a pass that mentions no deviations as a pass', () => {
        expect(row('✅ Pass — no deviations')).toContain('pl-gate-row--pass');
    });

    it('reads a fail that mentions justification as a fail', () => {
        const out = row('FAIL — needs justification');
        expect(out).toContain('pl-gate-row--fail');
        expect(out).toContain('1 of 1 fails');
    });

    it('keeps a row whose status it cannot classify', () => {
        expect(row('Aligned')).toContain('I</span>');
    });

    it('keeps a bold bullet that carries no verdict', () => {
        const out = preprocessConstitution('## Constitution Check\n\n- **I. A**: PASS ok\n- **Note**: reviewed by hand\n');
        expect(out).toContain('reviewed by hand');
    });
});

describe('sections beside each other', () => {
    it('keeps the decision cards of a section right above the file tree', () => {
        const html = renderMarkdown('# Implementation Plan: X\n\n## Summary\n\nText.\n\n## Key decisions\n\n- **Use the store**: it is there.\n\n## Project Structure\n\n```text\nsrc/\n├── a.ts # new\n```\n');
        expect(html).toContain('lg-decision');
        expect(html).toContain('pl-tree');
    });
});

describe('file counts', () => {
    const plan = (...rows: string[]) => preprocessProjectTree(['## Project Structure', '', '```text', 'src/', ...rows, '```'].join('\n'));
    const heading = (html: string) => html.match(/<h2 class="lg-heading">(.*?)<\/h2>/)![1]!.replace(/<[^>]+>/g, '');

    it('covers the files of a marked folder, and lets a file say otherwise', () => {
        const out = plan('├── draft/  # NEW', '│   ├── a.ts  # the slice', '│   ├── b.ts', '│   └── c.ts  # CHANGE: keep', '└── d.ts');
        expect(heading(out)).toBe('Project Structure 4 · 2 new · 1 modified');
    });
    it.each(['# [NEW] the hook', '# **new**: the hook', '# the hook (new)', '← new', '// added', '(new)'])('counts a file marked "%s" as new', (mark) => {
        expect(heading(plan(`├── a.ts ${mark}`, '└── b.ts'))).toBe('Project Structure 2 · 1 new');
    });
    it.each(['(new file)', '**New file**: the hook', '`update` command handler', '(add/remove) buttons'])('keeps the whole note "%s"', (note) => {
        expect(plan(`├── a.ts # ${note}`, '└── b.ts')).toContain(`title="${note.replace(/`/g, '')}"`);
    });
    it('leaves a file that says it is unchanged out of its folder\'s mark', () => {
        expect(heading(plan('├── draft/  # changed', '│   ├── a.ts', '│   └── b.ts # unchanged'))).toBe('Project Structure 2 · 1 modified');
    });
    it('does not read "created by" as a mark', () => {
        const out = plan('├── tasks.md # created by /speckit-tasks', '└── b.ts');
        expect(heading(out)).toBe('Project Structure 2');
        expect(out).toContain('created by /speckit-tasks');
    });
});
