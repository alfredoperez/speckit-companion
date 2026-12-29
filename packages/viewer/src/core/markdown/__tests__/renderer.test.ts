/**
 * Unit tests for renderMarkdown + stripFrontmatter — issue #158.
 *
 * Coverage:
 *  - CRLF documents render block elements (headings/lists/rules) instead of
 *    falling through to raw paragraphs (the Windows / git-autocrlf bug).
 *  - Leading spec-kit YAML frontmatter is stripped, not leaked as <hr>+text.
 *  - A `---` used mid-document as a thematic break still renders as <hr>.
 *  - Documents without frontmatter are returned unchanged.
 */

import { BLOCK_FENCES, registerBlockRenderer } from '../blockFences';
import { parseFragment } from 'parse5';
import { renderMarkdown } from '../renderer';
import { stripFrontmatter, stripTaskFormatLegend } from '../preprocessors';

describe('renderMarkdown: a comment that wraps a code fence', () => {
    it('shows no stray comment marker and keeps the code inside the instructions', () => {
        const html = renderMarkdown('# T\n\n<!--\nRun this:\n```bash\nspecify init\n```\n-->\n\nafter');

        expect(html).not.toContain('--&gt;');
        expect(html).not.toContain('-->');
        expect(html).toContain('after');
    });
});

describe('renderMarkdown — CRLF normalization (issue #158)', () => {
    it('renders a CRLF heading as <h1>, not a literal "#" paragraph', () => {
        // Arrange — Windows / git autocrlf checkout: every line ends with \r\n
        const input = '# Tasks: Demo\r\n\r\n- item one\r\n- item two\r\n';

        // Act
        const result = renderMarkdown(input);

        // Assert
        expect(result).toContain('<h1 id="tasks-demo">Tasks: Demo</h1>');
        expect(result).not.toContain('<p>'); // nothing fell through to raw text
        expect(result).not.toContain('\r');
    });

    it('renders CRLF list items as <li>, not raw "- " text', () => {
        // Arrange
        const input = '- item one\r\n- item two\r\n';

        // Act
        const result = renderMarkdown(input);

        // Assert
        expect(result).toContain('<ul>');
        expect(result).toContain('item one');
        expect(result).toContain('item two');
        expect(result).not.toContain('- item one');
    });

    it('renders a CRLF "---" line as <hr>, not literal dashes', () => {
        // Arrange — leading text so the rule is mid-document, not frontmatter
        const input = 'before\r\n\r\n---\r\n\r\nafter\r\n';

        // Act
        const result = renderMarkdown(input);

        // Assert
        expect(result).toContain('<hr>');
    });
});

describe('renderMarkdown — leading YAML frontmatter (issue #158)', () => {
    it('strips spec-kit frontmatter so it does not leak as content', () => {
        // Arrange — exactly the shape spec-kit writes atop tasks.md
        const input =
            '---\n' +
            'description: "Task list for Demo"\n' +
            '---\n\n' +
            '# Tasks: Demo\n\n' +
            '- a\n';

        // Act
        const result = renderMarkdown(input);

        // Assert
        expect(result).not.toContain('description:');
        expect(result).toContain('<h1 id="tasks-demo">Tasks: Demo</h1>');
    });

    it('keeps a mid-document "---" rule when there is no frontmatter', () => {
        // Arrange
        const input = '# Heading\n\nbody\n\n---\n\nmore\n';

        // Act
        const result = renderMarkdown(input);

        // Assert
        expect(result).toContain('<hr>');
    });
});

describe('renderMarkdown — strips the spec-kit "## Format:" legend (issue #158)', () => {
    it('removes the Format heading and its notation bullets, keeps later sections', () => {
        // Arrange — the exact boilerplate spec-kit writes into tasks.md
        const input =
            '# Tasks: Demo\n\n' +
            '## Format: `[ID] [P?] [Story] Description`\n\n' +
            '- **[P]**: Can run in parallel (different files, no dependencies)\n' +
            '- **[Story]**: Which user story this task belongs to (US1, US2, US3)\n' +
            '- Include exact file paths in descriptions\n\n' +
            '## Path Conventions\n\n' +
            'Real content here.\n';

        // Act
        const result = renderMarkdown(input);

        // Assert
        expect(result).not.toContain('Can run in parallel');
        expect(result).not.toContain('Format:');
        expect(result).toContain('Path Conventions');
        expect(result).toContain('Real content here.');
    });
});

describe('stripTaskFormatLegend', () => {
    it('strips the Format legend section up to the next heading', () => {
        // Arrange
        const input =
            '## Format: `[ID] [P?] [Story] Description`\n' +
            '- **[P]**: parallel\n\n' +
            '## Next\n\nbody\n';

        // Act
        const result = stripTaskFormatLegend(input);

        // Assert
        expect(result).toBe('## Next\n\nbody\n');
    });

    it('leaves documents without a Format legend unchanged', () => {
        // Arrange
        const input = '# Tasks\n\n- **T001** do a thing\n';

        // Act / Assert
        expect(stripTaskFormatLegend(input)).toBe(input);
    });
});

describe('stripFrontmatter', () => {
    it('removes a leading --- ... --- block', () => {
        // Arrange
        const input = '---\ndescription: "x"\n---\n\n# Title';

        // Act
        const result = stripFrontmatter(input);

        // Assert
        expect(result).not.toContain('description:');
        expect(result).toContain('# Title');
    });

    it('leaves a document without frontmatter unchanged', () => {
        // Arrange
        const input = '# Title\n\nbody text\n';

        // Act / Assert
        expect(stripFrontmatter(input)).toBe(input);
    });

    it('does not strip a mid-document --- thematic break', () => {
        // Arrange
        const input = '# Title\n\nbefore\n\n---\n\nafter\n';

        // Act / Assert
        expect(stripFrontmatter(input)).toBe(input);
    });
});

describe('task lines — id and markers render as metadata chips', () => {
    const TASK = '- [x] **T008** [P] [US1] Reading column: hide empty `.spec-meta` · `_content.css`\n';

    it('lifts the task id out of the sentence into its own chip', () => {
        const html = renderMarkdown(TASK);
        expect(html).toContain('lg-task-id">T008</span>');
        // The id no longer hides in a tooltip, and never repeats inside the text.
        expect(html).not.toContain('<strong>T008</strong>');
        expect(html).not.toContain('title="T008');
    });

    it('renders [P] and [US#] as chips instead of raw brackets in the prose', () => {
        const html = renderMarkdown(TASK);
        const text = html.replace(/<[^>]+>/g, '');
        expect(text).not.toContain('[P]');
        expect(text).not.toContain('[US1]');
        expect(text).toContain('Reading column');
    });

    it('chips a bare (unbolded) task id too — specs write it both ways', () => {
        const html = renderMarkdown('- [x] T002 [P] Copy the canonical JSON Schema\n');
        expect(html).toContain('lg-task-id');
        const text = html.replace(/<[^>]+>/g, '');
        expect(text).not.toContain('[P]');
        expect(text).toContain('Copy the canonical JSON Schema');
    });

    it('leaves a task with no markers alone', () => {
        const html = renderMarkdown('- [ ] **T001** Create the shared-parts directory\n');
        expect(html).toContain('lg-task-id');
        expect(html).toContain('Create the shared-parts directory');
        expect(html).not.toContain('task-item__marker');
    });

    it('gives every comment affordance a line-specific accessible name', () => {
        const html = renderMarkdown('- [ ] **T001** Add accessible comments\n');
        expect(html).toContain('aria-label="Add comment to task line 1"');
        expect(html).toContain('stroke="currentColor"');
        expect(html).not.toContain('stroke="#ffffff"');
    });
});

describe('a callout line', () => {
    it('renders inline code in a Purpose line instead of showing the backticks', () => {
        const html = renderMarkdown('## Phase 1: Setup\n\n**Purpose**: Wire `getProjectRoot()` into the sidebar.\n');
        expect(html).toContain('callout-purpose');
        expect(html).toContain('<code');
        expect(html).not.toContain('`getProjectRoot()`');
    });

    it('escapes markup written in the line', () => {
        const html = renderMarkdown('**Note**: Never use <script>alert(1)</script> here.\n');
        expect(html).not.toContain('<script>');
    });

    it('shows markup written on the line as text, never as elements', () => {
        const html = renderMarkdown('**Note**: <div onclick="x()">click</div> and <span>more</span>\n');
        expect(html).not.toContain('<div onclick');
        expect(html).toContain('&lt;div onclick');
    });

    it('leaves a phase header that follows a checkpoint as a phase header', () => {
        const html = renderMarkdown('**Checkpoint**: done\n## Phase 2: Next\n\n- [ ] T001 first\n');
        expect(html).toContain('class="lg-phase line"');
        expect(html).not.toContain('&lt;details');
    });

    it('draws a phase that lists several files as one chip, with no markup leaking as text', () => {
        const html = renderMarkdown('## Phase 2: Foundational\n\nFiles: `src/a.ts`, `src/b.ts`, `src/c.test.ts`\n\n- [ ] T001 first\n');
        const chip = html.match(/<span class="lg-phase-files" title="([^"]*)">3 files<\/span>/);
        expect(chip).not.toBeNull();
        expect(chip![1]).toContain('src/a.ts');
        expect(chip![1]).toContain('src/c.test.ts');
        expect(html).not.toContain('c.test.ts&quot;&gt;');
    });

    it('keeps the line numbers below a callout that wraps onto a second line', () => {
        const source = [
            '## Phase 1: Setup',
            '',
            '**Purpose**: Wire `the thing` into',
            'the sidebar and more.',
            '',
            '- [ ] T001 first',
            '- [ ] T002 second',
        ].join('\n');
        const html = renderMarkdown(source);

        expect(html).toMatch(/data-line="6"[^>]*>(?:(?!data-line="7").)*T001/s);
        expect(html).toMatch(/data-line="7"[^>]*>(?:(?!data-line="8").)*T002/s);
    });

    it('reads the lines after the first as markdown, never as HTML', () => {
        const html = renderMarkdown('**Note**: Start here\nwith `run()` and a **bold\nword** over List<string>\nto the end.\n\nAfter.');
        const box = html.match(/<div class="callout-content">(.*?)<\/div>/s)![1]!;
        expect(box).toContain('<code>run()</code>');
        expect(box).toContain('<strong>bold word</strong>');
        expect(box).toContain('List&lt;string&gt; to the end.');
        expect(html).toMatch(/data-line="6"[^>]*>[^]*After\./);
        const list = renderMarkdown('**Note**: Two things\n  - one\n  - two');
        expect(list.match(/<li/g)).toHaveLength(2);
    });
});

describe('a diff', () => {
    it('is a diff even when its lines look like a list', () => {
        expect(renderMarkdown('```diff\n jobs:\n   - uses: a\n   - uses: b\n+  - uses: c\n```')).toContain('rp-diff__line--add');
    });

    it('keeps its signs in a column of their own, with the text escaped', () => {
        const html = renderMarkdown('```diff\n--- a/x.ts\n+++ b/x.ts\n-old <b>\n+new\n```');
        expect(html).toContain('<span class="rp-diff__line rp-diff__line--del"><span class="rp-diff__sign">-</span>old &lt;b&gt;</span>');
    });

    it('names each file in a tab of its own above its lines', () => {
        const one = renderMarkdown('```diff\n--- a/src/<b>/x.ts\n+++ b/src/<b>/x.ts\n-old\n+new\n```');
        expect(one).toContain('code-tab');
        expect(one).toContain('x.ts');
        expect(one).toContain('&lt;b&gt;');
        expect(one).not.toContain('+++');
        const two = renderMarkdown('```diff\n--- a/x.ts\n+++ b/x.ts\n-old\ndiff --git a/y.py b/y.py\nnew file mode 100644\n--- /dev/null\n+++ b/y.py\n+new\n```');
        expect(two).not.toMatch(/\+\+\+|--- /);
        expect(two.match(/class="code-tab"/g)).toHaveLength(2);
        expect(two).toMatch(/y\.py.*data-language="py".*diff --git.*new/);
    });

    it('takes no language from a file name that could break out of its attribute', () => {
        const html = renderMarkdown('```diff\n--- a/x."onclick="1\n+++ b/x."onclick="1\n-old\n```');
        expect(html).toContain('<code class="rp-diff">');
    });

    it('keeps changed lines that resemble file headers inside a hunk', () => {
        const html = renderMarkdown('```diff\n@@ -1 +1 @@\n--- before\n+++ after\n```');
        expect(html).not.toContain('code-tab');
        expect(html).toContain('rp-diff__sign">-</span>-- before');
        expect(html).toContain('rp-diff__sign">+</span>++ after');
    });
});

describe('renderMarkdown: a hard-wrapped paragraph', () => {
    it('joins consecutive source lines into one paragraph with one comment button', () => {
        const html = renderMarkdown('# T\n\nThe first half of a sentence\nand the second half,\nwrapped twice.\n\nNext paragraph.');
        expect(html).toContain('<p>The first half of a sentence and the second half, wrapped twice.</p>');
        expect(html).toMatch(/class="line" data-line="3" data-line-end="5"/);
        expect(html).not.toContain('data-line="4"');
        expect(html).toMatch(/class="line" data-line="7">/);
    });

    it('keeps bold-led field lines as their own lines', () => {
        const html = renderMarkdown('**Created**: today\n**Status**: Draft');
        expect(html).toContain('data-line="1"');
        expect(html).toContain('data-line="2"');
    });

    it('keeps a deliberate line break', () => {
        const html = renderMarkdown('first line  \nsecond line');
        expect(html).toMatch(/<p>first line\s*<\/p>/);
        expect(html).toContain('data-line="2"');
    });

    it.each([
        ['a trailing backslash', 'first line\\\nsecond line'],
        ['a label line', 'Branch: main\nCreated: today'],
        ['a scenario step', 'Given a user\nWhen they click'],
        ['an image line', 'intro text\n![a](a.png)'],
        ['a table row', 'intro text\n| a | b |'],
    ])('does not join across %s', (_name, source) => {
        expect(renderMarkdown(source)).not.toContain('data-line-end');
    });

    it('joins a continuation that only mentions a colon mid-line', () => {
        expect(renderMarkdown('The first half\nof a sentence: with a colon.')).toContain('data-line-end="2"');
    });
});

describe('renderMarkdown: a fenced code block', () => {
    type Node = { nodeName: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };

    const elements = (source: string): Node[] => {
        const found: Node[] = [];
        const walk = (node: Node): void => {
            if (node.attrs) found.push(node);
            (node.childNodes ?? []).forEach(walk);
        };
        walk(parseFragment(renderMarkdown(source)) as unknown as Node);
        return found;
    };
    const fence = (info: string): Node[] => elements('```' + info + '\nconst a = 1;\n```\n');
    const attrs = (node: Node): Record<string, string> =>
        Object.fromEntries((node.attrs ?? []).map((a) => [a.name, a.value]));

    it.each([
        ['ts', 'ts'],
        ['c++', 'c++'],
        ['c#', 'c#'],
        ['objective-c', 'objective-c'],
        ['TypeScript', 'typescript'],
    ])('marks a %s block with its language', (info, language) => {
        const [pre, code] = fence(info);

        expect(attrs(pre)).toEqual({ class: 'code-block', 'data-language': language });
        expect(attrs(code)).toEqual({ class: `language-${language}` });
    });

    it.each([
        ['a title', 'js title="x"'],
        ['line numbers', 'js {1,3-4}'],
    ])('keeps only the language when %s follows it', (_name, info) => {
        const [pre, code] = fence(info);

        expect(attrs(pre)).toEqual({ class: 'code-block', 'data-language': 'js' });
        expect(attrs(code)).toEqual({ class: 'language-js' });
    });

    it.each([
        ['a double quote', 'js" onmouseover="alert(1)'],
        ['a single quote', "js' onmouseover='alert(1)"],
        ['a closing bracket', 'js><img src=x onerror=alert(1)>'],
        ['an event handler after a space', 'js onmouseover=alert(1) class=sr-only'],
        ['an over-long name', 'a'.repeat(33)],
    ])('adds no attribute, class or element for an info string with %s', (_name, info) => {
        const found = fence(info);

        expect(found.map((node) => node.nodeName)).toEqual(['pre', 'code']);
        for (const node of found) {
            expect(Object.keys(attrs(node)).filter((name) => name !== 'class' && name !== 'data-language')).toEqual([]);
            expect(attrs(node).class ?? '').toMatch(/^(code-block|tree-structure|language-js|)$/);
            expect(attrs(node)['data-language'] ?? 'js').toBe('js');
        }
    });

    it('still draws a mermaid fence as a diagram when words follow the language', () => {
        expect(renderMarkdown('```mermaid title="flow"\ngraph TD;\n```\n')).toContain('<pre class="mermaid"');
    });

    it('renders an unnamed or text fence as a plain block', () => {
        expect(renderMarkdown('```\nplain\n```\n')).toContain('<pre class="tree-structure"><code>plain</code></pre>');
        expect(renderMarkdown('```Text\nplain\n```\n')).toContain('<pre class="tree-structure"><code>plain</code></pre>');
    });
});

describe('renderMarkdown: a block fence', () => {
    const plain = (name: string): string => `<pre class="code-block" data-language="${name}"><code class="language-${name}">a --&gt; b</code></pre>\n`;
    const src = (name: string, info = ''): string => '```' + name + info + '\na --> b\n```\n';

    afterEach(() => {
        for (const name of BLOCK_FENCES) registerBlockRenderer(name, undefined);
    });

    it.each(BLOCK_FENCES)('renders %s as the plain code block when no renderer is registered', (name) => {
        expect(renderMarkdown(src(name))).toBe(plain(name));
    });

    it.each([
        ['a plain fence', '```ts\nconst a = 1;\n```\n'],
        ['a titled fence', '```ts title="a.ts"\nconst a = 1;\n```\n'],
        ['a fence followed by a pin line', '```ts\nconst a = 1;\n```\npin 1: loose\n'],
    ])('leaves %s exactly as it was with the code card registered', (_name, markdown) => {
        const before = renderMarkdown(markdown);
        registerBlockRenderer('code', () => '<div class="code-card"></div>');

        expect(renderMarkdown(markdown)).toBe(before);
        expect(before).toContain('<pre class="code-block" data-language="ts"><code class="language-ts">const a = 1;</code></pre>');
    });

    it('routes a sketch or a citation to the code renderer, with its pins and no note', () => {
        const seen: unknown[] = [];
        registerBlockRenderer('code', (body, info, context) => {
            seen.push(body, info.language, context.rawTitle, context.note, context.pins.map((p) => [p.line, p.text, p.sourceLine]));
            return '<div class="code-card"></div>';
        });

        const html = renderMarkdown('```ts sketch a.ts\nx\n```\n\npin 1: why\nnote: stays\n');

        expect(seen).toEqual(['x', 'ts', 'sketch a.ts', null, [[1, 'why', 5]]]);
        expect(html).not.toContain('pin 1');
        expect(html).toContain('note: stays');
    });

    it.each(['mermaid', 'calls'])('keeps a %s fence on its own path when a sketch follows the language', (name) => {
        const seen: string[] = [];
        registerBlockRenderer('code', () => { seen.push(name); return '<div class="code-card"></div>'; });

        renderMarkdown('```' + name + ' sketch a.ts\ngraph TD;\n```\n');

        expect(seen).toEqual([]);
    });

    it('keeps the title and options out of the markup', () => {
        const html = renderMarkdown(src('calls', ' title="x" onmouseover="alert(1)"'));

        expect(html).toBe(plain('calls'));
    });

    it('hands the body and the parsed info to a registered renderer', () => {
        const seen: unknown[] = [];
        registerBlockRenderer('states', (body, info) => {
            seen.push(body, info.title, info.options.get('dense'));
            return '<div class="states-block"></div>';
        });

        const html = renderMarkdown(src('states', ' title="Flow" dense'));

        expect(html).toBe('<div class="states-block"></div>\n');
        expect(seen).toEqual(['a --> b', 'Flow', true]);
    });

    it('asks the registry before the tree check', () => {
        registerBlockRenderer('screen', () => '<div class="screen-block"></div>');
        const tree = '```screen\nsrc/\n├── a.ts\n└── b.ts\n```\n';

        expect(renderMarkdown(tree)).toBe('<div class="screen-block"></div>\n');
    });

    it('falls back to the plain block when the renderer throws', () => {
        registerBlockRenderer('calls', () => { throw new Error('boom'); });

        expect(renderMarkdown(src('calls'))).toBe(plain('calls'));
    });

    it('falls back to the plain block when the renderer returns nothing', () => {
        registerBlockRenderer('calls', () => '');

        expect(renderMarkdown(src('calls'))).toBe(plain('calls'));
    });

    it('does not register a name that is not a block fence', () => {
        registerBlockRenderer('python', () => '<div class="x"></div>');

        expect(renderMarkdown(src('python'))).not.toContain('class="x"');
    });

    it('never hands a fence whose language is the word code to the code renderer', () => {
        registerBlockRenderer('code', () => '<div class="x"></div>');

        expect(renderMarkdown(src('code'))).toBe(plain('code'));
        expect(renderMarkdown(src('code', ' sketch a.ts'))).toBe(plain('code'));
    });
});

describe('hard-wrapped list items', () => {
    it('keeps a continuation line inside the item above it', () => {
        const html = renderMarkdown('- `AuthenticationService` does **not** inject `CACHE_MANAGER`. It injects\n  `ActorContextCacheService`.\n- Second item\n');

        expect(html.match(/<li /g)).toHaveLength(2);
        expect(html).toMatch(/It injects <code[^>]*>[^<]*ActorContextCacheService/);
        expect(html).not.toMatch(/<\/ul>\s*<p>/);
    });

    it('does not swallow a following paragraph after a blank line', () => {
        const html = renderMarkdown('- item\n\nAfter.\n');

        expect(html).toContain('<p>After.</p>');
    });
});

describe('wide tables', () => {
    it('sit in a scroll wrapper so they stay inside the reading column', () => {
        const html = renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |\n');

        expect(html).toMatch(/<div class="table-scroll"><table>[\s\S]*<\/table><\/div>/);
    });
});

describe('nested lists', () => {
    type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
    const own = (li: Node): string => {
        const text = (n: Node): string => (['ul', 'ol', 'button'].includes(n.nodeName) ? '' : n.value ?? (n.childNodes ?? []).map(text).join(''));
        return text(li).replace(/\s+/g, ' ').trim();
    };
    /** Each list as `ul[item, item>ul[…]]`, which is what a reader sees as levels. */
    const outline = (node: Node): string => (node.childNodes ?? []).map((n) => {
        if (n.nodeName !== 'ul' && n.nodeName !== 'ol') return outline(n);
        const start = n.attrs?.find((a) => a.name === 'start')?.value ?? '';
        const items = (n.childNodes ?? []).filter((c) => c.nodeName === 'li');
        return `${n.nodeName}${start}[${items.map((li) => own(li) + (outline(li) && `>${outline(li)}`)).join(', ')}]`;
    }).join('');
    const levels = (md: string) => outline(parseFragment(renderMarkdown(md)) as unknown as Node);

    it.each([
        ['three levels, and back out', '- a\n  - b\n    - c\n  - d\n- e', 'ul[a>ul[b>ul[c], d], e]'],
        ['a label with its items', '- Appetite: small\n- Rabbit holes:\n  - merge\n  - links', 'ul[Appetite: small, Rabbit holes:>ul[merge, links]]'],
        ['numbers inside a bullet', '- a\n  1. one\n  2. two\n- b', 'ul[a>ol[one, two], b]'],
        ['bullets inside a number', '1. one\n   - a\n2. two', 'ol[one>ul[a], two]'],
        ['a blank line before the sub-item', '- a\n\n  - b\n- c', 'ul[a>ul[b], c]'],
        ['a wrapped sub-item', '- a\n  - b\n    goes on\n- c', 'ul[a>ul[b goes on], c]'],
        ['two kinds of list in one item', '- a\n  - b\n  1. one\n- c', 'ul[a>ul[b]ol[one], c]'],
        ['numbers that carry on in a bullet after a code block', '- a\n  1. x\n  ```bash\n  npm i\n  ```\n  2. y', 'ul[a>ol[x]]ol2[y]'],
        ['a tab as the indent', '- a\n\t- b', 'ul[a>ul[b]]'],
    ])('keeps %s', (_name, md, expected) => {
        expect(levels(md)).toBe(expected);
    });

    it.each([
        ['under a plain bullet', '- Group\n  - [ ] T001 foo\n- Group 2\n- end', 4],
        ['after a list with levels', '- g\n  - s\n- [ ] T001 foo\n  - why\n    - deeper', 5],
    ])('keeps every item in a list when a task comes %s', (_name, md, count) => {
        const html = renderMarkdown(md);
        let depth = 0;
        const outside = [...html.matchAll(/<(\/?)(ul|li)\b/g)].filter(([, close, tag]) => {
            if (tag === 'ul') depth += close ? -1 : 1;
            return tag === 'li' && !close && depth === 0;
        });
        expect(outside).toHaveLength(0);
        expect(depth).toBe(0);
        // No group of task notes may swallow the end of a list.
        for (const [, group] of html.matchAll(/<div class="task-details">([\s\S]*?)<\/div>\n(?=<li|<\/ul>)/g)) {
            expect((group.match(/<ul/g) ?? []).length).toBe((group.match(/<\/ul/g) ?? []).length);
        }
        expect(html.match(/<li\b/g)).toHaveLength(count);
    });

    it('leaves a flat list, and numbers that carry on after a code block, as they were', () => {
        expect(levels('- a\n- b')).toBe('ul[a, b]');
        expect(levels('1. a\n```bash\nx\n```\n2. b')).toBe('ol[a]ol2[b]');
    });
});
