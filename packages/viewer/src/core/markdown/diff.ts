import { escapeHtml } from './inline';

export const isDiff = (language: string | undefined): boolean => /^(?:diff|patch)$/i.test(language ?? '');

/** The lines of a diff with their signs in a column of their own, so a long line wraps under its text. */
export function diffLines(code: string): string {
    const lines = code.split('\n');
    return lines.map((line, index) => {
        const names = (/^--- /.test(line) && /^\+\+\+ /.test(lines[index + 1] ?? '')) || (/^\+\+\+ /.test(line) && /^--- /.test(lines[index - 1] ?? ''));
        const sign = !names && /^[+\- ]/.test(line) ? line[0]! : '';
        const tone = sign === '+' ? ' rp-diff__line--add' : sign === '-' ? ' rp-diff__line--del' : '';
        return `<span class="rp-diff__line${tone}"><span class="rp-diff__sign">${sign}</span>${escapeHtml(line.slice(sign.length))}</span>`;
    }).join('');
}
