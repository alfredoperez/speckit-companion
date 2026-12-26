/**
 * The request a spec started from, as its author wrote it: two lines, and the
 * whole of it on a press. The Spec page and the Overview draw it the same way.
 */

import { toBlocks, type Block } from '../blocks';
import { escapeHtml, parseInline } from '../inline';

const SHORT = 180;
const LABEL_ONLY = /^\*\*[^*]+\*\*:?$/;

function blockHtml(block: Block): string {
    // One HTML line, so the renderer passes it through; the entity keeps the line breaks of code.
    if (block.kind === 'code') return `<pre><code>${escapeHtml(block.text).replace(/\n/g, '&#10;')}</code></pre>`;
    if (block.kind === 'list') {
        const tag = block.ordered ? 'ol' : 'ul';
        return `<${tag}>${block.items.map((item) => `<li>${parseInline(item)}</li>`).join('')}</${tag}>`;
    }
    const html = parseInline(block.text);
    return `<p>${block.strong ? `<strong>${html}</strong>` : html}</p>`;
}

/** The first two things the request says; a line that only names what follows is not one of them. */
function opening(blocks: Block[]): string[] {
    const said = blocks.flatMap((b) => b.kind === 'list' ? b.items : b.kind === 'code' || b.strong || LABEL_ONLY.test(b.text) ? [] : [b.text]);
    return said.slice(0, (said[0] ?? '').length > SHORT / 2 ? 1 : 2);
}

export function renderRequest(input: string): string {
    const text = input.trim();
    if (!text) return '';
    const blocks = toBlocks(text);
    const first = opening(blocks);
    const whole = `<blockquote class="lg-request-quote">${blocks.map(blockHtml).join('')}</blockquote>`;
    const short = blocks.length <= 2 && text.length <= SHORT;
    return '<span class="lg-request-label">Your request, word for word</span>' + (short || !first.length ? whole
        : `<blockquote class="lg-request-quote lg-request-start">${first.map((t) => `<p>${parseInline(t)}</p>`).join('')}</blockquote>` +
          `<details class="lg-request-all"><summary><span class="lg-request-more">Show the full request</span><span class="lg-request-less">Hide the full request</span></summary>${whole}</details>`);
}
