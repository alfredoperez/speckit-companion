/** @jest-environment jsdom */
import * as fs from 'fs';
import * as path from 'path';
import { renderMarkdown, setReportMode } from 'speckit-viewer/core/markdown/index';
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
