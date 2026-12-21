import {
    findOptionGroup,
    foldedSteps,
    markUnverified,
    preprocessOptions,
    preprocessReviewFirst,
    preprocessVerifyChecklist,
    unverifiedPill,
    type VerifyStep,
} from '../ledger/reviewDocs';
import { renderMarkdown } from '../renderer';

const SPEC = [
    '# Feature Specification: Saved filters',
    '',
    '## Review this first',
    '',
    '- **Problem:** People rebuild filters every morning.',
    '- **Biggest unknown:** Whether a filter belongs to the person or the board.',
    '- **Check this assumption:** Nobody shares filters today.',
    '',
    '## User Scenarios',
    '',
    'A person opens the board.',
].join('\n');

const PLAN = [
    '# Implementation Plan',
    '',
    '## Review this first',
    '',
    '- **Decide:** URL or local storage.',
    '- **Riskiest file:** `src/board/filterState.ts`',
    '- **Must not break:** Deep links with a filter.',
    '',
    '## Summary',
    '',
    'Keep the filters across reloads.',
    '',
    '- **One way:** Local storage. Read on mount. Costs: one key per board.',
    '- **Not the URL:** links grow long.',
    '- **Not a server table:** needs an API.',
    '',
    '## Technical Context',
].join('\n');

const verifyDoc = (marks: string[], failed = '') => [
    '# Verify by hand: Saved filters',
    '',
    ...marks.flatMap((m, i) => [`- [${m}] **Do:** Step ${i + 1} action.`, `  **See:** Step ${i + 1} result.`]),
    failed ? `\n## What did not work\n\n${failed}` : '',
].join('\n');

const step = (n: number, state: VerifyStep['state']): VerifyStep => ({ n, doText: `s${n}`, see: '', state, note: '', line: n });

describe('Review this first', () => {
    it('turns a spec section into an Understand card with one row a field', () => {
        const html = renderMarkdown(SPEC);
        expect(html).toContain('<section class="sk-rf" data-kind="understand"');
        expect(html).toMatch(/data-field="problem" data-line="5"/);
        expect(html).toMatch(/data-field="unknown"[^>]*>.*data-rf-choice="answer"/);
        expect(html).toMatch(/data-field="assumption"[^>]*>.*data-rf-choice="keep".*data-rf-choice="overrule"/);
        expect(html).toContain('A person opens the board.');
    });

    it('turns a plan section into a Solve card that links to its options', () => {
        const html = renderMarkdown(PLAN);
        expect(html).toContain('data-kind="solve"');
        expect(html).toContain('data-rf-compare="plan-options"');
        expect(html).toContain('class="file-ref"');
    });

    it('drops Compare when the plan names no options', () => {
        const md = PLAN.split('\n').filter((l) => !/One way|Not the|Not a/.test(l)).join('\n');
        expect(renderMarkdown(md)).not.toContain('data-rf-compare');
    });

    it('leaves a document without the section as written', () => {
        const md = '# Spec\n\n## Summary\n\nText.';
        expect(preprocessReviewFirst(md)).toBe(md);
        expect(renderMarkdown(md)).not.toContain('sk-rf');
    });

    it('escapes repository text', () => {
        const md = '## Review this first\n\n- **Problem:** <img src=x onerror=alert(1)>';
        const html = renderMarkdown(md);
        expect(html).not.toContain('<img src=x');
        expect(html).toContain('&lt;img');
    });
});

describe('the decision card', () => {
    it('reads One way and the Not lines as options A, B and C', () => {
        const group = findOptionGroup(PLAN.split('\n'))!;
        expect(group.options.map((o) => [o.letter, o.name, o.costLabel, o.recommended])).toEqual([
            ['A', 'Local storage.', 'Costs', true],
            ['B', 'The URL', 'Why not', false],
            ['C', 'A server table', 'Why not', false],
        ]);
        expect(group.options[0]!.cost).toBe('one key per board.');
    });

    it('puts the card after the section and keeps the section prose', () => {
        const out = preprocessOptions(PLAN);
        const lines = out.split('\n');
        const card = lines.findIndex((l) => l.startsWith('<section class="sk-dc"'));
        expect(lines.indexOf('Keep the filters across reloads.')).toBeLessThan(card);
        expect(lines.indexOf('## Technical Context')).toBeGreaterThan(card);
        expect(out).not.toContain('**One way:**');
    });

    it('gives each option its source line and one radio', () => {
        const html = renderMarkdown(PLAN);
        expect(html).toMatch(/data-option="A" data-line="13"/);
        expect(html.match(/data-dc-pick/g)).toHaveLength(3);
        expect(html).toContain('role="radiogroup"');
    });

    it('takes a fenced block under an option as its picture', () => {
        const md = ['# Plan', '', '- **Option A:** Local. Costs: one key.', '', '```mermaid', 'flowchart LR', '  A --> B', '```', '', '- **Option B:** URL. Costs: long links.'].join('\n');
        const html = renderMarkdown(md);
        expect(html).toContain('data-dc-thumb="A"');
        expect(html).toContain('<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>');
        expect(html).toContain('data-dc-panel');
        expect(html).not.toContain('data-dc-thumb="B"');
    });

    it('needs two options', () => {
        const md = '# Plan\n\n## Summary\n\n- **One way:** Local storage. Costs: a key.\n\nMore text.';
        expect(preprocessOptions(md)).toBe(md);
    });

    it('leaves a lettered list alone outside a plan', () => {
        const md = '# Feature Specification: Cache\n\n- A) Redis: fast\n- B) Postgres: durable';
        expect(preprocessOptions(md)).toBe(md);
    });
});

describe('the unverified marker', () => {
    it('swaps "(unverified)" for the no check pill', () => {
        const html = renderMarkdown('- Restores in 50 ms (unverified)');
        expect(html).toContain('data-unverified="no-check"');
        expect(html).not.toContain('(unverified)');
    });

    it('leaves code alone', () => {
        const html = markUnverified('<p>a (unverified)</p><pre><code>x (unverified)</code></pre><code>y (unverified)</code>');
        expect(html.match(/sk-unverified"/g)).toHaveLength(1);
        expect(html).toContain('x (unverified)');
        expect(html).toContain('y (unverified)');
    });

    it('has a word for every state', () => {
        expect(unverifiedPill('not-run')).toContain('not run');
        expect(unverifiedPill('no-check')).toContain('no check');
    });
});

describe('the verify checklist', () => {
    it('gives verify.md Pass and Fail and starts with nothing checked', () => {
        const html = renderMarkdown(verifyDoc([' ', ' ']));
        expect(html).toContain('data-interactive="true" data-started="false"');
        expect(html).toContain('2 steps · 0 checked');
        expect(html).toContain('Nothing checked yet.');
        expect(html.match(/data-vc-result="pass"/g)).toHaveLength(2);
        expect(html).toMatch(/data-step="1" data-state=""[^>]*data-line="3"/);
        expect(html).toContain('See: Step 1 result.');
    });

    it('reads a ticked step as passed and a What did not work entry as failed with its note', () => {
        const html = renderMarkdown(verifyDoc(['x', ' ', ' '], '- **Step 2:** It reset.'));
        expect(html).toContain('data-started="true"');
        expect(html).toMatch(/data-step="1" data-state="pass"/);
        expect(html).toMatch(/data-step="2" data-state="fail"/);
        expect(html).toContain('<p>It reset.</p>');
        expect(html).toContain('1 not run');
        expect(html).not.toContain('<h2');
    });

    it('keeps a note that names no step', () => {
        const html = renderMarkdown(verifyDoc([' '], '- The app would not start.'));
        expect(html).toContain('sk-vc-note--loose');
        expect(html).toContain('The app would not start.');
    });

    it('shows a plan\'s verify lines without buttons', () => {
        const html = renderMarkdown('## Verify\n\n- [ ] **Do:** Reload.\n  **See:** It stays.');
        expect(html).toContain('data-interactive="false"');
        expect(html).not.toContain('data-vc-result');
    });

    it('reads a verify line that ends with its requirement', () => {
        const html = renderMarkdown('## Verify\n\n- [ ] **Do:** Reload. **See:** It stays. (FR-002)\n- [ ] **Do:** Clear.\n  **See:** It is gone. (FR-003)');
        expect(html.match(/class="sk-vc-row"/g)).toHaveLength(2);
        expect(html).toMatch(/See: It stays\. \(<a [^>]*data-ref="FR-002"/);
        expect(html).toMatch(/See: It is gone\. \(<a [^>]*data-ref="FR-003"/);
    });

    it('leaves plain tasks alone', () => {
        const md = '# Verify by hand\n\n- [ ] A plain task.';
        expect(preprocessVerifyChecklist(md)).toBe(md);
    });

    it('folds past three rows before a start and the passed rows after', () => {
        expect([...foldedSteps([1, 2, 3, 4, 5].map((n) => step(n, '')))]).toEqual([]);
        expect([...foldedSteps([1, 2, 3, 4, 5, 6].map((n) => step(n, '')))]).toEqual([4, 5, 6]);
        const started = [step(1, 'pass'), step(2, 'pass'), step(3, 'pass'), step(4, 'fail'), step(5, ''), step(6, '')];
        expect([...foldedSteps(started)]).toEqual([2, 3]);
    });

    it('draws a summary row for a folded run', () => {
        const html = renderMarkdown(verifyDoc(['x', 'x', 'x', ' ', ' ', ' ']));
        expect(html).toContain('02 to 03 passed');
        expect(html).toContain('Show all 6 steps');
    });
});

describe('the passthrough', () => {
    it('escapes an authored line that copies the component tag', () => {
        const html = renderMarkdown('<section class="sk-rf" data-kind="x"><img src=x onerror=alert(1)>');
        expect(html).not.toContain('<img src=x');
        expect(html).not.toContain('<section class="sk-rf"');
    });
});
