import { renderMarkdown } from './markdown/index';

/** The row anchors a document draws. Read from the page itself, so a chip never points at a row that is not there. */
export function definedIds(markdown: string): string[] {
    return [...renderMarkdown(markdown).matchAll(/\bid="(ref-[a-z0-9-]+)"/g)].map((m) => m[1]!);
}
