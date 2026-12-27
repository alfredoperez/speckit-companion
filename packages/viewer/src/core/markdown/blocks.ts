export interface ListItem { text: string; lists: ListBlock[] }
export interface ListBlock { kind: 'list'; ordered: boolean; items: ListItem[] }

export type Block =
    | { kind: 'paragraph'; text: string; strong?: boolean }
    | ListBlock
    | { kind: 'code'; language: string; text: string };

const FENCE = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/;
const ITEM = /^(\s*)(?:[-*]|(\d+)[.)])\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(\S.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;

/** The `<li>` rows of a list, with the lists inside them. */
export function listItems(list: ListBlock, inline: (text: string) => string): string {
    return list.items.map((item) => `<li>${inline(item.text)}${item.lists.map((inner) => {
        const tag = inner.ordered ? 'ol' : 'ul';
        return `<${tag}>${listItems(inner, inline)}</${tag}>`;
    }).join('')}</li>`).join('');
}

/** The blocks of a short markdown text: paragraphs, lists and code. A heading is a strong paragraph. */
export function toBlocks(md: string): Block[] {
    const blocks: Block[] = [];
    const lines = md.replace(/\r\n?/g, '\n').split('\n');
    let open: Block | undefined;
    /** The lists the last item stands in, outermost first; a blank line leaves them open for the next item. */
    let levels: { indent: number; list: ListBlock }[] = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;

        const fence = line.match(FENCE);
        if (fence) {
            const marker = fence[1]!;
            const code: string[] = [];
            i++;
            while (i < lines.length && !lines[i]!.trim().startsWith(marker)) {
                code.push(lines[i]!);
                i++;
            }
            blocks.push({ kind: 'code', language: fence[2]!, text: code.join('\n') });
            levels = [];
            open = undefined;
            continue;
        }

        if (!line.trim()) {
            open = undefined;
            continue;
        }

        const heading = line.match(HEADING);
        if (heading) {
            blocks.push({ kind: 'paragraph', text: heading[1]!.trimEnd().replace(/#+$/, '').trimEnd(), strong: true });
            levels = [];
            open = undefined;
            continue;
        }

        const item = line.match(ITEM);
        if (item) {
            const indent = item[1]!.replace(/\t/g, '    ').length;
            const ordered = item[2] !== undefined;
            while (levels.length > 1 && indent < levels.at(-1)!.indent) levels.pop();
            const level = levels.at(-1);
            const inside = level && indent >= level.indent + 2;
            if (level && !inside && level.list.ordered === ordered) {
                open = level.list;
            } else {
                open = { kind: 'list', ordered, items: [] };
                if (level && !inside) levels.pop();
                const parent = levels.at(-1)?.list.items.at(-1);
                if (parent) parent.lists.push(open);
                else blocks.push(open);
                levels.push({ indent, list: open });
            }
            open.items.push({ text: item[3]!, lists: [] });
            continue;
        }

        const quote = line.match(QUOTE);
        const text = (quote ? quote[1]! : line).trim();
        if (!text) {
            open = undefined;
            continue;
        }
        if (open?.kind === 'list') {
            open.items.at(-1)!.text += ` ${text}`;
        } else if (open?.kind === 'paragraph') {
            open.text += ` ${text}`;
        } else {
            open = { kind: 'paragraph', text };
            levels = [];
            blocks.push(open);
        }
    }

    return blocks;
}
