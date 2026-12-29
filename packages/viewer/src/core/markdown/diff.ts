import { escapeHtml } from './inline';

export const isDiff = (language: string | undefined): boolean => /^(?:diff|patch)$/i.test(language ?? '');

const OLD_NAME = /^--- (.+)$/;
const NEW_NAME = /^\+\+\+ (.+)$/;
const HUNK = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/;
/** What git writes above a file's names. */
const GIT_NOTE = /^(?:diff --git|index|old mode|new mode|new file mode|deleted file mode|similarity index|rename from|rename to) /;

/** Changed text can itself start with dashes or plus signs. Only look for names outside hunks. */
function fileHeaders(lines: string[]): number[] {
    const headers: number[] = [];
    let remaining = 0;
    for (const [index, line] of lines.entries()) {
        const hunk = HUNK.exec(line);
        if (hunk) {
            remaining = Number(hunk[1] ?? 1) + Number(hunk[2] ?? 1);
        } else if (remaining > 0 && /^[+\- ]/.test(line)) {
            remaining -= line.startsWith(' ') ? 2 : 1;
        } else if (OLD_NAME.test(line) && NEW_NAME.test(lines[index + 1] ?? '')) {
            headers.push(index);
        }
    }
    return headers;
}

/** What goes inside a diff's block: each file as a tab when it is named, then that file's lines. */
export function diffHtml(code: string): string {
    const lines = code.split('\n');
    const headers = fileHeaders(lines);
    if (!headers.length) return fileHtml(lines);
    const starts = headers.map((header, index) => {
        if (index === 0) return 0;
        let start = header;
        while (GIT_NOTE.test(lines[start - 1]!)) start--;
        return start;
    });
    return headers.map((header, index) => fileHtml(lines.slice(starts[index], starts[index + 1]), header - starts[index]!)).join('');
}

/** One file of a diff; `header` is where its two name lines are. */
function fileHtml(lines: string[], header?: number): string {
    const names = header === undefined ? [] : [lines[header + 1]!, lines[header]!];
    const path = names.map(line => line.slice(4).split('\t')[0]!.trim())
        .find(name => name !== '/dev/null')?.replace(/^[ab]\//, '');
    if (!path) return `<code class="rp-diff">${diffLines(lines, header)}</code>`;
    const cut = path.lastIndexOf('/') + 1;
    const folder = cut > 1 ? ` <span class="code-tab__folder">${escapeHtml(path.slice(0, cut - 1))}</span>` : '';
    const extension = /\.([A-Za-z0-9]+)$/.exec(path)?.[1];
    return `<span class="code-tabs"><span class="code-tab"><span class="codicon codicon-file" aria-hidden="true"></span>${escapeHtml(path.slice(cut))}${folder}</span>` +
        `<span class="code-tabs__kind">diff</span></span>` +
        `<code class="rp-diff"${extension ? ` data-language="${extension}"` : ''}>${diffLines(lines.filter((_, index) => index !== header && index !== header! + 1))}</code>`;
}

/** The lines of a diff with their signs in a column of their own, so a long line wraps under its text. */
function diffLines(lines: string[], header?: number): string {
    return lines.map((line, index) => {
        const name = header !== undefined && (index === header || index === header + 1);
        const sign = !name && /^[+\- ]/.test(line) ? line[0]! : '';
        const tone = sign === '+' ? ' rp-diff__line--add' : sign === '-' ? ' rp-diff__line--del' : '';
        return `<span class="rp-diff__line${tone}"><span class="rp-diff__sign">${sign}</span>${escapeHtml(line.slice(sign.length))}</span>`;
    }).join('');
}
