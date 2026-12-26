import * as fs from 'fs';
import * as path from 'path';

const read = (file: string): string => fs.readFileSync(path.join(__dirname, '../../../../../../packages/viewer/styles', file), 'utf8');
const rule = (css: string, selector: string): string => {
    const at = css.indexOf(`${selector} {`);
    if (at === -1) throw new Error(`no rule for ${selector}`);
    return css.slice(at, css.indexOf('}', at));
};

describe('reading column', () => {
    it('lets the content column shrink so wide blocks scroll inside it', () => {
        expect(rule(read('_content.css'), '#markdown-content')).toContain('min-width: 0');
        expect(rule(read('_tables.css'), '#markdown-content .table-scroll')).toContain('overflow-x: auto');
    });

    it('glides only for a reader who allows motion', () => {
        expect(rule(read('_base.css'), '.content-area')).not.toContain('scroll-behavior');
        expect(read('_base.css')).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.content-area \{ scroll-behavior: smooth; \}/);
    });

    it('fills its grid track so a long code line cannot push prose under the outline', () => {
        expect(rule(read('_base.css'), '.content-area > #markdown-content')).toContain('width: 100%');
    });

    it('keeps a file chip on one line and truncates it', () => {
        const css = read('_code.css');
        expect(rule(css, '#markdown-content .file-ref')).toContain('white-space: nowrap');
        const code = rule(css, '#markdown-content .file-ref code');
        expect(code).toContain('overflow: hidden');
        expect(code).toContain('text-overflow: ellipsis');
        expect(code).toContain('white-space: nowrap');
    });

    it('gives a status the width its words need and a scenario label the size of its text', () => {
        const css = read('_ledger-spec.css');
        expect(rule(css, '#markdown-content .lg-sp-grid')).toContain('minmax(0, 1fr) auto');
        expect(rule(css, '#markdown-content .lg-sp-kw')).not.toContain('font-size');
    });

    it('shows a call name and its path in full', () => {
        const css = read('_calls.css');
        for (const part of ['.calls-name', '.calls-where', '.calls-title']) expect(rule(css, `#markdown-content ${part}`)).not.toMatch(/ellipsis|nowrap/);
    });

    it('prints what a plan card says in the case it was written', () => {
        const css = read('_ledger-plan.css');
        const head = css.slice(css.indexOf('#markdown-content .calls-head,'));
        expect(head.slice(0, head.indexOf('}'))).not.toContain('uppercase');
    });

    it('keeps green off a sketch and a proposed state', () => {
        expect(read('_code-card.css')).not.toContain('--sk-success');
        expect(read('_states.css')).not.toContain('--sk-success');
    });

    it('draws links no dimmer than body text by leaning the accent toward primary ink', () => {
        expect(rule(read('_content.css'), '#markdown-content a')).toContain('color-mix(in srgb, var(--sk-accent) 60%, var(--sk-text-primary))');
    });
});
