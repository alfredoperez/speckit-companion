import { navState } from './signals';
import { slugForId } from '../core/markdown/ledger/primitives';
import { homeOf } from '../core/markdown/ledger/refs';

/** The document an id opens, or undefined when nothing in the spec defines it. `named` is the document the text itself names. */
export function docOfId(id: string, named?: string): string | undefined {
    const ns = navState.value;
    const slug = slugForId(id);
    const home = homeOf(id);
    const usual = named ? [named] : home ? [home] : ['research', 'plan'];
    const holders = [...(ns?.coreDocs ?? []), ...(ns?.relatedDocs ?? [])]
        .filter((d) => d.exists && (d.defines ? d.defines.includes(slug) : usual.includes(d.type)))
        .map((d) => d.type);
    return usual.find((type) => holders.includes(type)) ?? holders[0];
}

/**
 * After a render: a chip whose row is on another page opens that page, and an id nothing defines reads as plain text.
 * The element stays, so a later pass can link it once a document that defines it is written.
 */
export function resolveLedgerRefs(root: ParentNode, currentDoc?: string): void {
    root.querySelectorAll<HTMLAnchorElement>('a:is(.lg-chip, .lg-id)[data-ref]').forEach((chip) => {
        const { ref = '', doc: named } = chip.dataset;
        const slug = slugForId(ref);
        const here = root.querySelector(`[id="${slug}"]`) !== null;
        const doc = here && (!named || named === currentDoc) ? undefined : docOfId(ref, named);
        const away = doc && doc !== currentDoc ? doc : undefined;
        if (away) chip.dataset.to = away;
        else delete chip.dataset.to;
        const lands = here || away !== undefined;
        chip.classList.toggle('lg-chip', lands);
        chip.classList.toggle('lg-id', !lands);
        if (lands) chip.setAttribute('href', `#${slug}`);
        else chip.removeAttribute('href');
    });
}
