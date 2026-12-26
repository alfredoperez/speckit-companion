/** @jest-environment jsdom */
import * as fs from 'fs';
import * as path from 'path';
import { renderMarkdown, setReportMode } from 'speckit-viewer/core/markdown/index';
import { clarificationsIn } from 'speckit-viewer/core/clarificationsIn';
import { askedElsewhere, questionKey } from '../asking';
import { drawReport } from '../drawReport';

const FIXTURES = path.resolve(__dirname, '../../../../tests/fixtures');
const read = (...parts: string[]) => fs.readFileSync(path.join(FIXTURES, ...parts), 'utf-8');

setReportMode(true);
afterAll(() => setReportMode(false));

/** The page a reader gets: the report drawn, then rendered. */
function page(kind: string, markdown: string): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML = renderMarkdown(drawReport(kind, markdown));
    return root;
}
const texts = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll(selector), el => el.textContent?.replace(/\s+/g, ' ').trim());
const table = (...rows: string[]) => `# Bug Verification: x\n\n- **Result**: failed\n\n## Checks Performed\n\n| Check | Command / Action | Result | Notes |\n|---|---|---|---|\n${rows.join('\n')}\n\n## Recommendation\n\nWait.\n`;

describe('the checks of a test', () => {
    const failed = page('test', read('report-pages', '.specify', 'bugs', 'discount-applied-twice', 'test.md'));

    it('puts the failed check first, then passed, then not run, each with its result, name and note', () => {
        expect(texts(failed, '.rp-ev__mark')).toEqual(['Fail', 'Pass', 'Not run']);
        expect(texts(failed, '.rp-ev__name')).toEqual(['Fixed-amount code', 'Reproduction (post-fix)', 'Lint / type-check']);
        expect(texts(failed, '.rp-ev__note')[0]).toContain('expected 75');
        expect(failed.querySelector('table')).toBeNull();
    });

    it('folds the whole command, and offers none for a check that ran nothing', () => {
        const commands = Array.from(failed.querySelectorAll('details.rp-ev__cmd'));
        expect(commands).toHaveLength(2);
        expect(commands.every(command => !command.hasAttribute('open'))).toBe(true);
        expect(commands[0].querySelector('code')?.textContent).toContain('node -e \'const {orderTotal}=require("./src/checkout.js")');
    });

    it('keeps a result that is not on the list, and a column it does not know', () => {
        const root = page('test', table('| a | n/a | ok | |', '| b | `x` | fail (twice) | n |').replace('| Notes |', '| Owner |'));
        expect(texts(root, '.rp-ev__row')).toEqual(['Failbtwice · Owner: nCommandx', 'oka']);
        expect(root.querySelectorAll('.lg-dot--fail')).toHaveLength(2);
    });

    it('loses no cell: a second command column and a stray star stay', () => {
        const root = page('test', table('| a | `node src/x.js` then `npm t` | pass | 2 * 3 |').replace('| Command / Action |', '| Command |').replace('| Notes |', '| Action |'));
        expect(texts(root, '.rp-ev__row')).toEqual(['PassaAction: 2 * 3Commandnode src/x.js then npm t']);
        expect(page('test', table('| a | b | pass | d |').replace('| Notes |', '| |')).querySelector('table')).not.toBeNull();
    });

    it('leaves a table with no result column, and a test with no table, as written', () => {
        expect(page('test', table('| a | b | c | d |').replace('| Result |', '| Outcome |')).querySelector('table')).not.toBeNull();
        expect(page('test', '# T: x\n\n## Summary\n\nFine.\n').querySelector('.rp-ev')).toBeNull();
    });

    it('shows what a cell holds as text', () => {
        const root = page('test', table('| <img src=x onerror=1> | `<b>x</b>` | <i>pass</i> | <script>1</script> |'));
        expect(root.querySelector('img, b, i, script')).toBeNull();
        expect(texts(root, '.rp-ev__name')).toEqual(['<img src=x onerror=1>']);
    });
});

describe('the steps of an assessment', () => {
    const steps = (...lines: string[]) => page('assessment', `# Bug Assessment: x\n\n- **Verdict**: valid\n\n## Reproduction\n\n${lines.join('\n')}\n\nReproduced locally.\n`);
    const cells = (root: ParentNode) => Array.from(root.querySelectorAll('.rp-ran [role="row"]')).slice(1)
        .map(row => texts(row, '[role="cell"] > span:last-child'));

    it('shows what ran, what came back and what was expected, and marks the wrong value', () => {
        const root = page('assessment', read('bug-reports', '.specify', 'bugs', 'cart-total-skips-first', 'assessment.md'));
        const [reported, single] = cells(root);
        expect(reported[0]).toMatch(/^node -e 'const \{cartTotal\}/);
        expect(reported.slice(1)).toEqual(['3', '13']);
        expect(single).toEqual(['A one-item cart, cartTotal([{price:4,qty:1}])', '0', '4']);
        expect(root.querySelectorAll('.rp-ran .lg-dot--warn')).toHaveLength(2);
        expect(root.textContent).toContain('Reproduced locally on 2026-10-01.');
    });

    it('keeps a step with no expected value in the numbered list, with its own number', () => {
        const root = page('assessment', read('report-pages', '.specify', 'bugs', 'discount-applied-twice', 'assessment.md'));
        expect(cells(root)).toHaveLength(1);
        const left = root.querySelector('.rp-ran ~ ol > li');
        expect(left?.getAttribute('value')).toBe('3');
        expect(left?.textContent).toContain('An order with no promo');
    });

    it('reads values stated as sentences, and says nothing is wrong when they match', () => {
        const root = steps('1. Reload the page. Observed: the list is empty. Expected: old todos show.', '2. Actual: `1`. Expected: `1`.');
        expect(cells(root)).toEqual([['Reload the page', 'the list is empty', 'old todos show'], ['', '1', '1']]);
        expect(root.querySelectorAll('.rp-ran .lg-dot--warn')).toHaveLength(1);
    });

    it('reads bold labels, and never a label inside a command', () => {
        const root = steps('1. `run()`', '2. **Observed:** `80`. **Expected**: 80.', '3. Run `log "Actual: 3 Expected: 13"` and read it.');
        expect(cells(root)).toEqual([['run()', '80', '80']]);
        expect(root.querySelectorAll('.rp-ran .lg-dot--warn')).toHaveLength(0);
        expect(texts(root, 'ol > li')).toEqual(['Run log "Actual: 3 Expected: 13" and read it.']);
    });

    it('numbers a step as the file does, and never numbers a bullet', () => {
        const after = steps('1. Open the cart.', '```', 'npm start', '```', '2. Reload the page.', '3. Observed: `3`. Expected: `13`.');
        expect(after.querySelector('ol > li[value="2"]')?.textContent).toBe('Reload the page.');
        const bullets = steps('- Observed: `3`. Expected: `13`.', '- Manual checks: none.');
        expect(texts(bullets, 'ul > li')).toEqual(['Manual checks: none.']);
        expect(bullets.querySelector('ol')).toBeNull();
    });

    it.each([
        ['no values', ['1. Add a todo.', '2. Reload. The list is empty.']],
        ['a value and no expectation', ['1. `f()` returns `80`, so the fault is elsewhere.']],
        ['a sentence that goes on after the values', ['1. `f()` returns `0` instead of `4` when the cart is new.']],
    ])('leaves steps with %s as the list they were', (_name, lines) => {
        const root = steps(...lines);
        expect(root.querySelector('.rp-ran')).toBeNull();
        expect(root.querySelectorAll('ol > li')).toHaveLength(lines.length);
    });
});

describe('the options of a concept', () => {
    const concept = (header: string, ...body: string[]) => page('concept', `# Concept: x\n\n- **Slug**: x\n${header}\n\n## Options\n\n${body.join('\n')}\n\n## Recommendation\n\nWait.\n`);
    const pills = (root: ParentNode) => texts(root, '.rp-option:has(.rp-pill) h3');

    it('opens with one strip to compare them, then a card for each', () => {
        const root = page('concept', read('idea-reports', '.specify', 'assessments', 'shared-lists', 'concept.md'));
        expect(texts(root, '.rp-compare > li')).toEqual(['Option ARecommendedDo nothingSmall', 'Option BShare by file or link (no network)Medium', 'Option CLive shared list on a backendLarge']);
        const [nothing, file] = Array.from(root.querySelectorAll('.rp-option'));
        expect(texts(nothing, 'h3')).toEqual(['A · Do nothingRecommended']);
        expect(texts(nothing, '.rp-option__sides > *')[1]).toBe('SacrificesThe two-person goal stays unmet. Cost is real only if a requester exists, and none is on record.');
        expect(texts(file, 'h3')).toEqual(['B · Share by file or link (no network)']);
        expect(file.querySelectorAll('li')).toHaveLength(3);
    });

    const two = ['### Option A — Wait', '- **Appetite**: small', '### Option B — Go', '- **Appetite**: huge', '- **Trade-offs**: cheap but slow'];

    it.each([
        ['- **Recommended option**: B — Go', ['B · GoRecommended']],
        ['- **Recommended option**: Option B with a smaller scope', ['B · GoRecommended']],
        ['- **Recommended option**: Go', ['B · GoRecommended']],
        ['- **Recommended option**: A new idea', []],
        ['- **Recommended option**: Option A or B', []],
        ['- **Recommended option**: Option A + Option B', []],
        ['- **Recommended option**: none', []],
        ['', []],
    ])('marks only the option the header names: %s', (header, marked) => {
        expect(pills(concept(header, ...two))).toEqual(marked);
    });

    it('shows a size it does not know in the card, and trade-offs it cannot split as one part', () => {
        const root = concept('', ...two);
        expect(texts(root, '.rp-compare > li')[1]).toBe('Option BGo');
        expect(texts(root, '.rp-option')[1]).toBe('B · GohugeTrade-offsCheap but slow');
    });

    it('reads fields written without bullets, and splits only where a sentence starts', () => {
        const root = concept('', '### Option A — Wait', '**Sketch**: Stay.', '**Appetite**: small–medium', '**Trade-offs**: Wins: cheap (sacrifices: speed)', '### Option B — Go', 'Now.');
        expect(texts(root, '.rp-option')).toEqual(['A · WaitStay.small–mediumTrade-offsWins: cheap (sacrifices: speed)', 'B · GoNow.']);
        expect(texts(root, '.rp-compare > li')[0]).toBe('Option AWait');
    });

    it('does not count a heading that is no option', () => {
        expect(concept('', ...two, '### Comparison', 'B is faster.').querySelector('.rp-option')).toBeNull();
    });

    it.each([['a table', ['| a | b |', '|---|---|', '| 1 | 2 |']], ['code', ['```', 'x', '```']], ['a list two levels down', ['- a', '  - b', '    - c']]])('leaves the section as written when an option holds %s', (_name, lines) => {
        const root = concept('', '### Option A — Wait', ...lines);
        expect(root.querySelector('.rp-option')).toBeNull();
        expect(root.querySelector('h3')?.textContent).toContain('Option A');
    });
});

describe('the proposed fix of an assessment', () => {
    it('puts the preferred change and its alternative on cards, and keeps the rest as written', () => {
        const root = page('assessment', read('bug-reports', '.specify', 'bugs', 'cart-total-skips-first', 'assessment.md'));
        expect(texts(root, '.rp-option h3')).toEqual(['Preferred', 'Alternative']);
        expect(texts(root, '.rp-option__part')).toEqual(['Trade-offA slightly larger diff for the same behavior.']);
        expect(root.textContent).toContain('Files likely to change');
        expect(root.querySelector('.rp-pill')).toBeNull();
    });

    it('keeps the name of each alternative and a line wrapped to the margin', () => {
        const fixOf = (...lines: string[]) => page('assessment', `# B: x\n\n- **Verdict**: valid\n\n## Proposed Remediation\n\n**Preferred**: Change it.\n\n**Alternatives**:\n${lines.join('\n')}\n\nDone.\n`);
        expect(texts(fixOf('- **Shim**: Trade-off: slower', '- Wrap it so', 'it is safe (trade-off: size).'), '.rp-option')).toEqual(['PreferredChange it.', 'AlternativeShim: Trade-offSlower', 'AlternativeWrap it so it is safe (trade-off: size).']);
        expect(fixOf('- Wrap it.', '', '  Trade-off: slower.').querySelector('.rp-option')).toBeNull();
    });

    it('stays as written when it names no alternative', () => {
        const root = page('assessment', '# B: x\n\n- **Verdict**: valid\n\n## Proposed Remediation\n\n**Preferred**: Change it.\n\n**Files likely to change**:\n- `a.js`\n');
        expect(root.querySelector('.rp-option')).toBeNull();
        expect(root.textContent).toContain('Preferred: Change it.');
    });
});

describe('the closing call', () => {
    const closing = (...lines: string[]) => page('test', `# T: x\n\n- **Result**: failed\n\n## Recommendation\n\n${lines.join('\n')}\n`);

    it.each([
        ['a test', page('test', read('report-pages', '.specify', 'bugs', 'discount-applied-twice', 'test.md')), 'Do not close the bug.', 'Reopen the fix to remove'],
        ['a concept', page('concept', read('idea-reports', '.specify', 'assessments', 'shared-lists', 'concept.md')), 'Option A: do not build yet.', 'There is no requester'],
    ])('sets the first sentence of %s apart from its reason', (_name, root, call, reason) => {
        const lead = root.querySelector('.rp-lead');
        expect(lead?.textContent).toBe(call);
        expect(lead?.nextElementSibling?.textContent?.trim().startsWith(reason)).toBe(true);
    });

    it.each([
        ['one sentence', ['Close the bug'], 'Close the bug', ''],
        ['a stop inside code and a question', ['Ask `a. B` and [NEEDS CLARIFICATION: Who? Any one.] first. Then close.'], 'Ask a. B and Who? Any one. Answer first.', 'Then close.'],
        ['a wrapped sentence and a list', ['Reopen the fix', 'today:', '- one', '- two'], 'Reopen the fix today:', 'onetwo'],
    ])('keeps every word of %s', (_name, lines, call, reason) => {
        const root = closing(...lines);
        const lead = root.querySelector('.rp-lead');
        expect(texts(root, '.rp-lead')).toEqual([call]);
        lead?.remove();
        root.querySelectorAll('.rp-strip, h1, h2').forEach(el => el.remove());
        expect(root.textContent?.replace(/\s+/g, reason === 'onetwo' ? '' : ' ').trim()).toBe(reason);
    });

    it.each([
        ['a sentence that ends inside bold', ['**Proceed with B. It is small** and safe. Ship it.'], 'Proceed with B. It is small and safe.'],
        ['lines that each hold a label', ['**Option**: B  ', '**Size**: small'], 'Option: B'],
        ['a divider', ['Option B', '---', 'It is small.'], 'Option B'],
    ])('reads %s', (_name, lines, call) => {
        expect(texts(closing(...lines), '.rp-lead')).toEqual([call]);
    });

    it.each([['a comment', '<!-- Pick one. Explain why. -->'], ['a divider', '---']])('has none when the section opens with %s', (_name, line) => {
        expect(closing(line, '', 'Close it. It holds.').querySelector('.rp-lead')).toBeNull();
    });

    it('has none when the section opens with a list', () => {
        const root = closing('- Close it.', '- Track the rest.');
        expect(root.querySelector('.rp-lead')).toBeNull();
        expect(root.querySelectorAll('li')).toHaveLength(2);
    });
});

describe('open questions', () => {
    const stage = (kind: string) => ({ kind, label: kind[0].toUpperCase() + kind.slice(1), text: read('idea-reports', '.specify', 'assessments', 'shared-lists', `${kind}.md`) });
    const stages = ['intake', 'research', 'problem', 'concept', 'decision'].map(stage);
    const drawn = (kind: string) => {
        const root = document.createElement('div');
        root.innerHTML = renderMarkdown(drawReport(kind, stage(kind).text, askedElsewhere(kind, stages)));
        return root;
    };

    it('are one row each, with the first sentence, what follows it and where else it is asked', () => {
        const root = drawn('problem');
        expect(texts(root, '.lg-heading')).toEqual(['Open Questions 6']);
        const rows = Array.from(root.querySelectorAll('.rp-ask'));
        expect(rows).toHaveLength(6);
        expect(rows.every(row => row.querySelectorAll('.rp-question__answer').length === 1)).toBe(true);
        expect(texts(rows[1], '.rp-question__text')).toEqual(['Same device or different devices?']);
        expect(texts(rows[1], 'div')).toEqual(['This decides whether Principle III (no network) blocks the work.', 'Also asked in Intake and Research']);
    });

    it('keep the exact words of the file for the answer', () => {
        const asked = Array.from(drawn('problem').querySelectorAll<HTMLElement>('.rp-question'), el => el.dataset.asked);
        expect(asked).toEqual(clarificationsIn(stage('problem').text));
    });

    it('are the same question when the first sentence is', () => {
        const key = questionKey('Same device or different devices? This decides whether Principle III (no network) blocks the work.');
        expect(questionKey('same device, or different devices?  The first needs no backend.')).toBe(key);
        expect(questionKey('Which store: A. Redis B. Postgres? It must last.')).toBe('which store a redis b postgres');
    });

    it('leave a checklist its boxes, and count the checks before a question under them', () => {
        const tasks = page('intake', '# I\n\n- **Slug**: x\n\n## Unknowns\n\n- [ ] [NEEDS CLARIFICATION: Who?]\n- [x] Done\n');
        expect(tasks.querySelector('.rp-ask')).toBeNull();
        expect(tasks.querySelectorAll('.rp-question__answer')).toHaveLength(1);
        const checks = page('test', table('| a | n/a | pass | |', '| b | n/a | not-run | |').replace('\n\n## Recommendation', '\n\n- [NEEDS CLARIFICATION: Why?]\n\n## Recommendation'));
        expect(texts(checks, '.lg-heading')).toEqual(['Checks Performed 2 · 1 not run']);
    });

    it('stay on the line of a field, and an unanswered one in prose keeps the words around it', () => {
        expect(texts(drawn('intake'), 'li:not(.rp-ask):has(.rp-question)')).toEqual(['Raised by: who asked Answer', 'Trigger: what prompted it Answer']);
        expect(texts(drawn('problem'), 'p:has(.rp-question)')[0]).toMatch(/using another app\. the trigger and .* exists\. Answer$/);
    });

    it('keep a numbered list numbered, and a plain item among questions', () => {
        const root = page('intake', '# I\n\n- **Slug**: x\n\n## Unknowns\n\n2. [NEEDS CLARIFICATION: Who?] Ask them.\n\n## Rest\n\n- [NEEDS CLARIFICATION: Why? Or not.] It matters.\n- Nothing else.\n');
        expect(root.querySelector('ol')?.getAttribute('start')).toBe('2');
        expect(texts(root, 'ol > li')).toEqual(['Who? Answer Ask them.']);
        expect(texts(root, '.rp-ask')).toEqual(['Why? AnswerOr not. It matters.', 'Nothing else.']);
        expect(texts(root, '.lg-heading')).toEqual(['Rest 1']);
    });
});

describe('a fix', () => {
    const root = page('fix', read('bug-reports', '.specify', 'bugs', 'cart-total-skips-first', 'fix.md'));

    it('shows what its local verification ran and gave', () => {
        expect(texts(root, '.rp-ev__row')).toEqual(['okCommands runall 3 assertions passCommandnpm test', 'Manual checksconfirmed cart.js:3 now reads let i = 0.']);
    });

    it('gives its follow-ups no id and no status of their own', () => {
        expect(root.textContent).not.toMatch(/\bF1\b|Deferred|none started/);
        expect(root.textContent).toContain('Open question from the assessment is still unanswered');
    });
});

describe('the findings of a research', () => {
    const root = page('research', read('idea-reports', '.specify', 'assessments', 'shared-lists', 'research.md'));

    it('shows each finding with its source and its confidence, and no raw source text', () => {
        const [first, second, third] = Array.from(root.querySelectorAll('.rp-ev__finding'));
        expect(texts(first, '.rp-ev__meta > *')).toEqual(['intake.md', 'High confidence that the signal is missing']);
        expect(texts(second, '.rp-ev__meta > *')).toEqual(['repo scan: index.html, src/*, package.json', 'High confidence']);
        expect(texts(third, '.rp-ev__meta > *')).toEqual(['Assumption', 'Low confidence']);
        expect(root.textContent).not.toContain('[source:');
        expect(root.querySelectorAll('.rp-ev__finding')).toHaveLength(21);
    });

    it('asks a question inside a finding with the words the file uses', () => {
        const drawn = page('research', '# R: x\n\n## Users\n\n- f [NEEDS CLARIFICATION: A & "B" in `c`?] [source: assumption]\n');
        expect(drawn.querySelector<HTMLElement>('.rp-question')?.dataset.asked).toBe('A & "B" in `c`?');
        expect(texts(drawn, '.rp-ev__meta')).toEqual(['Assumption']);
    });

    it('reads a finding wrapped at the margin, and keeps numbered findings numbered', () => {
        expect(texts(page('research', '# R: x\n\n## Users\n\n- one is long\nand wraps — [source: y]\n- two\n'), '.rp-ev__finding')).toEqual(['one is long and wrapsy', 'two']);
        expect(page('research', '# R: x\n\n## Users\n\n1. one [source: y]\n').querySelector('ol')).not.toBeNull();
    });

    it('stays quick on a long run of spaces', () => {
        const started = Date.now();
        drawReport('research', `# R: x\n\n## Users\n\n- a${' '.repeat(20000)}z [source: x]${' '.repeat(20000)}z\n`);
        expect(Date.now() - started).toBeLessThan(1000);
    });

    it('keeps the rest of a source that is only partly an assumption', () => {
        expect(texts(root, '.rp-ev__source')).toContain('store.js; ASSUMPTION on the chat workaround');
    });

    it('leaves lists that name no source, and lists with levels, as they are', () => {
        expect(root.querySelectorAll('.rp-question')).toHaveLength(5);
        const nested = page('research', '# R: x\n\n## Users\n\n- a [source: b]\n  - c\n');
        expect(nested.querySelector('.rp-ev')).toBeNull();
        expect(nested.querySelector('ul ul')).not.toBeNull();
    });
});
