/**
 * @jest-environment jsdom
 */

import { renderMarkdown } from '../../core/markdown';
import { applyHighlighting } from '../highlighting';

describe('bundled highlighting', () => {
    it('colours TypeScript and Python code with no highlighter loaded on the page', () => {
        expect((globalThis as { hljs?: unknown }).hljs).toBeUndefined();
        document.body.innerHTML = `
            <pre class="code-block"><code class="language-typescript">const x: number = 1;</code></pre>
            <pre class="code-block"><code class="language-python">def f():\n    return None</code></pre>`;

        applyHighlighting();

        const [ts, py] = Array.from(document.querySelectorAll('code'));
        expect(ts!.classList.contains('hljs')).toBe(true);
        expect(ts!.querySelector('.hljs-keyword')?.textContent).toBe('const');
        expect(py!.querySelector('.hljs-keyword')?.textContent).toBe('def');
    });

    describe('in a diff', () => {
        const draw = (...lines: string[]) => {
            document.body.innerHTML = renderMarkdown(['```diff', ...lines, '```'].join('\n'));
            const text = () => Array.from(document.querySelectorAll('.rp-diff__line'), line => line.textContent);
            const before = text();
            applyHighlighting();
            applyHighlighting();
            expect(text()).toEqual(before);
            return Array.from(document.querySelectorAll('.rp-diff__line'));
        };

        it('colours removed, added and kept lines by the file each belongs to', () => {
            const lines = draw('--- a/x.ts', '+++ b/x.ts', '-const a = 1;', '+const b = 2;', ' return b;', '--- a/y.py', '+++ b/y.py', '+def f(): pass');
            expect(lines.map(line => line.querySelector('.hljs-keyword')?.textContent)).toEqual(['const', 'const', 'return', 'def']);
        });

        it('keeps a comment that only the new side opens off the removed line', () => {
            const [, removed, added, last] = draw('--- a/x.ts', '+++ b/x.ts', '+/* open', '-const a = 1;', '+still a comment', '+*/');
            expect(removed!.querySelector('.hljs-comment')).toBeNull();
            expect(added!.querySelector('.hljs-comment')?.textContent).toBe('still a comment');
            expect(last!.querySelector('.hljs-comment')).not.toBeNull();
        });

        it('keeps markup in the code as text', () => {
            const [line] = draw('--- a/x.html', '+++ b/x.html', '+<img src=x onerror=alert(1)><script>x</script>');
            expect(document.querySelector('img, script')).toBeNull();
            expect(line!.querySelector('[class^="hljs-"]')).not.toBeNull();
        });

        it.each([['an unknown file type', 'x.zzz'], ['a file with no extension', 'Makefile'], ['a name an object has', 'x.constructor']])('leaves %s plain', (_name, file) => {
            const [line] = draw(`--- a/${file}`, `+++ b/${file}`, '+const a = 1;');
            expect(line!.querySelector('[class^="hljs-"]')).toBeNull();
        });
    });
});
