import * as fs from 'fs';
import * as path from 'path';
import { formatReportDate, headerStrip, withHeaderLine } from '../reportMeta';

const FIXTURES = path.resolve(__dirname, '../../../../../../apps/vscode/tests/fixtures');
const CART = path.join(FIXTURES, 'bug-reports', '.specify', 'bugs', 'cart-total-skips-first');
const read = (...parts: string[]) => fs.readFileSync(path.join(...parts), 'utf-8');

describe('formatReportDate', () => {
    it('formats a day without shifting it', () => {
        expect(formatReportDate('2026-10-01')).toBe('Oct 1, 2026');
    });

    it('returns nothing for text that is not a date', () => {
        expect(formatReportDate('[NEEDS CLARIFICATION: when?]')).toBeUndefined();
        expect(formatReportDate(undefined)).toBeUndefined();
    });
});

/** The strip as a reader sees it: `[dot]` or `[bars on/of]` before a word, the rest as text. */
const seen = (html: string | undefined) => (html ?? '')
    .replace(/<span class="lg-dot lg-dot--(\w+)"[^>]*><\/span>/g, '[$1]')
    .replace(/<span class="lg-bars( lg-bars--alarm)?"[^>]*>(.*?)<\/span>/g, (_m, alarm, bars) =>
        `[${(bars.match(/class="on"/g) ?? []).length}/${(bars.match(/<i/g) ?? []).length}${alarm ? '!' : ''}]`)
    .replace(/<\/span>(?=<span class="(?:rp-scale|rp-strip))/g, ' ')
    .replace(/<[^>]+>/g, '').trim();

const ideas = path.join(FIXTURES, 'idea-reports', '.specify', 'assessments', 'shared-lists');

describe('headerStrip', () => {
    it.each([
        ['assessment', CART, '[neutral]Valid [3/4]High severity Oct 1, 2026 · pasted text · cart-total-skips-first'],
        ['fix', CART, '[done]Applied Oct 1, 2026 · cart-total-skips-first'],
        ['test', CART, '[done]Verified Oct 1, 2026 · cart-total-skips-first'],
        ['intake', ideas, 'New capability Oct 3, 2026 · pasted text (repo: this tiny browser todo app) · shared-lists'],
        ['research', ideas, '[1/3]Low confidence repo evidence is high; demand and market evidence is absent Oct 3, 2026 · shared-lists'],
        ['problem', ideas, 'Oct 3, 2026 · shared-lists · from intake.md, research.md'],
        ['concept', ideas, 'Recommended A — Do nothing for now not proceeding; revisit as Option B if a real requester appears Oct 3, 2026 · shared-lists'],
        ['decision', ideas, '[neutral]Kill Oct 3, 2026 · shared-lists · reviewed intake.md, research.md, problem.md, concept.md'],
    ])('opens a %s with its own facts', (kind, dir, expected) => {
        expect(seen(headerStrip(kind, read(dir, `${kind}.md`)))).toBe(expected);
    });

    const strip = (kind: string, ...lines: string[]) => seen(headerStrip(kind, `# Bug Assessment: x\n\n${lines.join('\n')}\n\n## Symptom\n`));

    it('reddens only a critical severity', () => {
        expect(strip('assessment', '- **Severity**: critical')).toBe('[4/4!]Critical severity');
        expect(strip('assessment', '- **Severity**: low')).toBe('[1/4]Low severity');
    });

    it('shows a value that is not on the list as written, with no mark', () => {
        expect(strip('assessment', '- **Verdict**: valid | invalid', '- **Severity**: <img src=x onerror=1>')).toBe('valid | invalid &lt;img src=x onerror=1&gt;');
        expect(strip('fix', '- **Status**: shipped')).toBe('shipped');
    });

    it('keeps what a line says after its value, and a line it does not know', () => {
        expect(strip('test', '- **Result**: verified (3/3 checks)', '- **Tester**: Ana')).toBe('[done]Verified 3/3 checks Tester: Ana');
    });

    it('leaves the words of a free value alone', () => {
        expect(strip('concept', '- **Recommended option**: B-tree index, read-only')).toBe('Recommended B-tree index, read-only');
        expect(strip('test', '- **Result**: verified?', '- **Constructor**: x')).toBe('[done]Verified ? Constructor: x');
        expect(strip('fix', '- **Assessment**: none, fixed without one', '- **Note**: a', '- **Note**: b')).toBe('Assessment: none, fixed without one · Note: a · Note: b');
    });

    it('reads a value wrapped onto the next line', () => {
        expect(strip('assessment', '- **Source**: pasted from the', '  support channel', '- **Verdict**: valid')).toBe('[neutral]Valid pasted from the support channel');
    });

    it('invents nothing for a missing line, and leaves an open question out', () => {
        expect(strip('assessment', '- **Created**: 2026-10-01', '- **Severity**: [NEEDS CLARIFICATION: how bad?]')).toBe('Oct 1, 2026');
    });
});

describe('withHeaderLine', () => {
    it('replaces the bullets under the title with the strip and keeps the rest', () => {
        const out = withHeaderLine('assessment', read(CART, 'assessment.md'));
        expect(out).toContain(headerStrip('assessment', read(CART, 'assessment.md'))!);
        expect(out).not.toContain('**Slug**');
        expect(out).toContain('## Symptom');
        expect(out.startsWith('# Bug Assessment:')).toBe(true);
    });

    it('keeps a field that is still an open question, under the strip', () => {
        const out = withHeaderLine('assessment', '# Bug Assessment: x\n\n- **Created**: 2026-10-01\n- **Severity**: [NEEDS CLARIFICATION: how bad?]\n\n## Symptom\n');
        expect(out).toContain('- **Severity**: [NEEDS CLARIFICATION: how bad?]');
    });

    it.each([
        ['no bullets', '# Idea Intake: x\n\nSome prose.\n'],
        ['its bullets above the title', '- **Verdict**: valid\n\n# Bug Assessment: x\n'],
        ['no title', '- **Verdict**: valid\n\n```\n# run\n```\n'],
    ])('leaves a report with %s alone', (_name, md) => {
        expect(withHeaderLine('assessment', md)).toBe(md);
    });
});
