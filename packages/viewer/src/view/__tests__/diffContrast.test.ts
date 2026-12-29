import * as fs from 'fs';
import * as path from 'path';

const styles = (file: string) => fs.readFileSync(path.join(__dirname, '../../../styles', file), 'utf8');
const rules = styles('_report-pages.css');
const tint = (tone: string) => Number(new RegExp(`rp-diff__line--${tone} \\{[^}]*?(\\d+)%`).exec(rules)![1]) / 100;
const lift = Number(/rp-diff__line--del[^{}]*hljs-comment[^{]*\{[^}]*--sk-code-comment\) (\d+)%/.exec(rules)![1]) / 100;

const rgb = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const mix = (over: number[], under: number[], share: number) => over.map((value, i) => value * share + under[i]! * (1 - share));
const light = (colour: number[]) => {
    const [r, g, b] = colour.map(value => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: number[], b: number[]) => {
    const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
    return (high! + 0.05) / (low! + 0.05);
};

describe.each(['light', 'dark'])('contrast in the %s theme', (theme) => {
    const css = styles(`themes/${theme}.css`);
    const token = (name: string) => rgb(new RegExp(`--sk-${name}: (#[0-9a-f]{6})`).exec(css)![1]!);

    it.each([['add', 'success'], ['del', 'error']])('reads code at 4.5:1 or better on an %s line', (tone, hue) => {
        const background = mix(token(hue), token('bg-code'), tint(tone));
        for (const role of ['text', 'keyword', 'string', 'number', 'function', 'variable', 'type']) {
            expect([role, contrast(token(`code-${role}`), background) >= 4.5]).toEqual([role, true]);
        }
        const comment = mix(token('code-comment'), token('code-text'), lift);
        expect(contrast(comment, background)).toBeGreaterThanOrEqual(4.5);
    });

    // The board's own rail mixes the same two colours, on its card's lighter background.
    it('shows an unfinished progress segment at 3:1 or better', () => {
        const share = Number(/\.lg-seg \{[^}]*--sk-text-muted\) (\d+)%/.exec(styles('_ledger-tasks.css'))![1]) / 100;
        const segment = mix(token('text-muted'), token('bg-primary'), share);
        for (const under of ['bg-primary', 'bg-secondary']) {
            expect(contrast(segment, token(under))).toBeGreaterThanOrEqual(3);
        }
    });
});
