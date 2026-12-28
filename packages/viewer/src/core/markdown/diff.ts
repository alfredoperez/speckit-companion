import { escapeHtml } from './inline';

export const isDiff = (language: string | undefined): boolean => /^(?:diff|patch)$/i.test(language ?? '');

const OLD_NAME = /^--- (.+)$/;
const NEW_NAME = /^\+\+\+ (.+)$/;

/** The one file a diff changes, and its lines without the two that name it; a diff of several files stays as written. */
function namedFile(code: string): { path: string; code: string } | null {
    const lines = code.split('\n');
    const at = lines.flatMap((line, index) => (OLD_NAME.test(line) && NEW_NAME.test(lines[index + 1] ?? '') ? [index] : []));
    if (at.length !== 1) return null;
    const names = [NEW_NAME.exec(lines[at[0]! + 1]!)![1]!, OLD_NAME.exec(lines[at[0]!]!)![1]!].map((name) => name.split('\t')[0]!.trim());
    const path = names.find((name) => name !== '/dev/null')?.replace(/^[ab]\//, '');
    return path ? { path, code: lines.filter((_line, index) => index !== at[0] && index !== at[0]! + 1).join('\n') } : null;
}

/** What goes inside a diff's block: its file as a tab when it names one, then its lines. */
export function diffHtml(code: string): string {
    const file = namedFile(code);
    if (!file) return `<code class="rp-diff">${diffLines(code)}</code>`;
    const cut = file.path.lastIndexOf('/') + 1;
    const folder = cut > 1 ? ` <span class="code-tab__folder">${escapeHtml(file.path.slice(0, cut - 1))}</span>` : '';
    return `<span class="code-tabs"><span class="code-tab"><span class="codicon codicon-file" aria-hidden="true"></span>${escapeHtml(file.path.slice(cut))}${folder}</span>` +
        `<span class="code-tabs__kind">diff</span></span><code class="rp-diff">${diffLines(file.code)}</code>`;
}

/** The lines of a diff with their signs in a column of their own, so a long line wraps under its text. */
function diffLines(code: string): string {
    const lines = code.split('\n');
    return lines.map((line, index) => {
        const names = (/^--- /.test(line) && /^\+\+\+ /.test(lines[index + 1] ?? '')) || (/^\+\+\+ /.test(line) && /^--- /.test(lines[index - 1] ?? ''));
        const sign = !names && /^[+\- ]/.test(line) ? line[0]! : '';
        const tone = sign === '+' ? ' rp-diff__line--add' : sign === '-' ? ' rp-diff__line--del' : '';
        return `<span class="rp-diff__line${tone}"><span class="rp-diff__sign">${sign}</span>${escapeHtml(line.slice(sign.length))}</span>`;
    }).join('');
}
