import {
    findOptionGroup,
    foldedSteps,
    markUnverified,
    preprocessOptions,
    preprocessReviewFirst,
    preprocessVerifyChecklist,
    type VerifyStep,
} from '../ledger/reviewDocs';
import { renderMarkdown } from '../renderer';

const SPEC = [
    '# Feature Specification: Saved filters',
    '',
    '## Decisions needed',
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
    '## Decisions needed',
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

const LETTERED = ['# Plan', '', '- **Option A:** Local. Costs: one key.', '', '```mermaid', 'flowchart LR', '  A --> B', '```', '', '- **Option B:** URL. Costs: long links.'].join('\n');

const verifyDoc = (marks: string[], failed = '') => [
    '# Verify by hand: Saved filters',
    '',
    ...marks.flatMap((m, i) => [`- [${m}] **Do:** Step ${i + 1} action.`, `  **See:** Step ${i + 1} result.`]),
    failed ? `\n## What did not work\n\n${failed}` : '',
].join('\n');

const step = (n: number, state: VerifyStep['state']): VerifyStep => ({ n, doText: `s${n}`, see: '', state, note: '', line: n });

describe('Decisions needed', () => {
    it('reads the new heading and the older "Review this first" as the same card', () => {
        const older = SPEC.replace('## Decisions needed', '## Review this first');
        expect(older).not.toBe(SPEC);
        expect(renderMarkdown(older)).toBe(renderMarkdown(SPEC));
        expect(renderMarkdown(SPEC)).toContain('<span class="sk-rf-title">Decisions needed</span>');
    });

    it('tags the card with the document it reviews', () => {
        expect(renderMarkdown(SPEC)).toContain('<span class="sk-rf-meta">Spec</span>');
        expect(renderMarkdown(PLAN)).toContain('<span class="sk-rf-meta">Plan</span>');
        expect(renderMarkdown(PLAN.replace('**Decide:**', '**Check this assumption:**'))).toContain('<span class="sk-rf-meta">Plan</span>');
    });

    it('offers no buttons on Must not break', () => {
        const row = renderMarkdown(PLAN).match(/data-field="mustnot".*?<\/section>/)![0];
        expect(row).toContain('Deep links with a filter.');
        expect(row).not.toContain('<button');
    });

    it('turns a spec section into one card with a row a field', () => {
        const html = renderMarkdown(SPEC);
        expect(html).toContain('<section class="sk-rf" data-kind="understand"');
        expect(html).toMatch(/data-field="problem" data-line="5"/);
        expect(html).toMatch(/data-field="unknown"[^>]*>.*data-rf-choice="answer"/);
        expect(html).toMatch(/data-field="assumption"[^>]*>.*data-rf-choice="keep".*data-rf-choice="overrule"/);
        expect(html).toContain('A person opens the board.');
    });

    it('links a plan\'s card to its options', () => {
        const html = renderMarkdown(PLAN.replace('**One way:**', '**Option A:**').replace('**Not the URL:**', '**Option B:** URL.'));
        expect(html).toContain('data-kind="solve"');
        expect(html).toContain('data-rf-compare="plan-options"');
        expect(html).toContain('class="file-ref"');
    });

    it.each([
        '[NEEDS CLARIFICATION: "Status changes MUST be explicit." The request does it on merge. Follow the rule or make an exception?] No tasks or code before the answer.',
        'Follow the rule.',
        'Make an exception, for this change only: a merge marks it completed.',
    ])('drops Compare when the line is about a project rule: %s', (decide) => {
        const html = renderMarkdown(PLAN.replace('URL or local storage.', decide).replace('**One way:**', '**Option A:**').replace('**Not the URL:**', '**Option B:** URL.'));
        expect(html).toContain('id="plan-options"');
        expect(html).not.toContain('data-rf-compare');
    });

    it('keeps Compare when a choice between the options follows the answer about a rule', () => {
        const html = renderMarkdown(PLAN.replace('URL or local storage.', 'Follow the rule. URL or local storage?').replace('**One way:**', '**Option A:**').replace('**Not the URL:**', '**Option B:** URL.'));
        expect(html).toContain('data-rf-compare');
    });

    it('drops Compare when the plan names no options or has settled on one', () => {
        expect(renderMarkdown(PLAN)).not.toContain('data-rf-compare');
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

    it('shows a settled approach with what it dropped, and nothing to pick', () => {
        const html = renderMarkdown(PLAN);
        expect(html).toMatch(/class="sk-dc-chosen" data-line="13"/);
        expect(html).toContain('Considered and dropped');
        expect(html).toMatch(/<li data-line="14"><strong>The URL<\/strong> links grow long\.<\/li>/);
        expect(html).not.toContain('data-dc-pick');
        expect(html).not.toContain('role="radiogroup"');
    });

    it('keeps the picture of an approach it dropped', () => {
        const html = renderMarkdown(PLAN.replace('links grow long.', 'links grow long.\n\n```mermaid\nflowchart LR\n  A --> B\n```\n'));
        expect(html).toMatch(/links grow long\.<div class="sk-dc-picture">.*class="mermaid"/);
    });

    it('gives each lettered option its source line and one radio', () => {
        const html = renderMarkdown(LETTERED);
        expect(html).toMatch(/data-option="A" data-line="3"/);
        expect(html.match(/data-dc-pick/g)).toHaveLength(2);
        expect(html).toContain('role="radiogroup"');
    });

    it('takes a fenced block under an option as its picture, inside the card\'s one line', () => {
        const html = renderMarkdown(LETTERED);
        expect(html).toContain('data-dc-thumb="A"');
        expect(html).toContain('<pre class="mermaid">flowchart LR&#10;  A --&gt; B</pre>');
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
    it('swaps "(unverified)" for a pill with the same word', () => {
        const html = renderMarkdown('- Restores in 50 ms (unverified)');
        expect(html).toMatch(/class="sk-unverified"[^]*unverified<\/span>/);
        expect(html).not.toContain('(unverified)');
    });

    it('leaves code alone', () => {
        const html = markUnverified('<p>a (unverified)</p><pre><code>x (unverified)</code></pre><code>y (unverified)</code>');
        expect(html.match(/sk-unverified"/g)).toHaveLength(1);
        expect(html).toContain('x (unverified)');
        expect(html).toContain('y (unverified)');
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

    it('reads a Skipped entry as skipped with its reason, never as passed', () => {
        const html = renderMarkdown(`${verifyDoc(['x', ' ', ' '])}\n## Skipped\n\n- **Step 2:** No shared link here.`);
        expect(html).toMatch(/data-step="2" data-state="skip"/);
        expect(html).toContain('<p>No shared link here.</p>');
        expect(html).toContain('1 passed</span>');
        expect(html).toContain('1 skipped</span>');
        expect(html).toContain('1 not run</span>');
        expect(html).not.toContain('<h2');
    });

    it('keeps a Skipped line that names no step on the page', () => {
        const html = renderMarkdown(`${verifyDoc(['x', ' '])}\n## Skipped\n\n- **Step 2:** No link.\n- **Step 9:** The whole Windows pass.`);
        expect(html).toContain('1 skipped</span>');
        expect(html).toMatch(/<h2[^>]*>.*Skipped/);
        expect(html).toContain('The whole Windows pass.');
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
        expect(html).toMatch(/See: It stays\. .*\(<a [^>]*data-ref="FR-002"/);
        expect(html).toMatch(/See: It is gone\. .*\(<a [^>]*data-ref="FR-003"/);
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

    it('reads the steps under every heading, with one total and one numbering', () => {
        const more = ['', '## Existing item', '', '- [x] **Do:** Edit it.', '  **See:** It holds.', '', '- [ ] **Do:** Undo it.', '', '## What did not work', '', '- **Step 4:** Stuck.'].join('\n');
        const html = renderMarkdown(verifyDoc([' ', ' ']) + more);
        expect(html.match(/<section class="sk-vc"/g)).toHaveLength(2);
        expect(html.match(/data-vc-counts/g)).toHaveLength(1);
        expect(html).toContain('1 passed</span>');
        expect(html).toContain('2 not run</span>');
        expect(html).toMatch(/data-step="4" data-state="fail"/);
        expect(html.match(/data-vc-fix/g)).toHaveLength(1);
        expect(html).not.toMatch(/Do:|\*\*See/);
    });

    it('keeps a step written under What did not work', () => {
        const html = renderMarkdown(verifyDoc([' '], '- [ ] **Do:** Try again.\n\n## More\n\n- [ ] **Do:** Close.'));
        expect(html.match(/class="sk-vc-row"/g)).toHaveLength(3);
        expect(html).toContain('Close.');
    });

    it('draws a summary row for a folded run', () => {
        const html = renderMarkdown(verifyDoc(['x', 'x', 'x', ' ', ' ', ' ']));
        expect(html).toContain('02 to 03 passed');
        expect(html.match(/Show all 6 steps/g)).toHaveLength(1);
    });

    it('offers every step once, however many lists fold', () => {
        const list = (n: number) => Array.from({ length: n }, () => '- [ ] **Do:** Try.').join('\n');
        const html = renderMarkdown(`# Verify by hand\n\n${list(6)}\n\n## More\n\n${list(7)}`);
        expect(html.match(/data-vc-showall/g)).toHaveLength(1);
        expect(html).toContain('Show all 13 steps');
        expect(html).toContain('4 more');
    });
});

describe('the passthrough', () => {
    it('escapes an authored line that copies the component tag', () => {
        const html = renderMarkdown('<section class="sk-rf" data-kind="x"><img src=x onerror=alert(1)>');
        expect(html).not.toContain('<img src=x');
        expect(html).not.toContain('<section class="sk-rf"');
    });
});
