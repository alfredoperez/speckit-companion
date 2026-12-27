import { renderMarkdown } from './markdown/index';
import { anchorsIn } from './markdown/ledger/refs';

/** The row anchors a document draws. Read from the page itself, so a chip never points at a row that is not there. */
export const definedIds = (markdown: string): string[] => anchorsIn(renderMarkdown(markdown));
