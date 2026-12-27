import type { SpecChain, SpecChainNode } from '../contract/viewerState';

export type ChainLink = 'extends' | 'replaces';

export interface ChainRow {
    kind: 'spec';
    spec: SpecChainNode;
    number?: string;
    /** Its links in words, such as "Extends 004". */
    links: string;
    replaced: boolean;
    above?: ChainLink;
    below?: ChainLink;
}

export interface ChainFold {
    kind: 'fold';
    text: string;
    rows: ChainRow[];
    line?: ChainLink | 'gap';
}

export type ChainItem = ChainRow | ChainFold;

const PATH_SHOWN = 7;
const BESIDE_OPEN = 2;

const folderName = (spec: SpecChainNode) => spec.folder.split(/[\\/]/).filter(Boolean).pop() ?? '';

/** The folder's number as written. A date stamp is longer than six digits, and two folders can share one. */
export const specNumber = (spec: SpecChainNode) => /^\d{1,6}(?=[-_]|$)/.exec(folderName(spec))?.[0];

/** Oldest first: by number, then by name, with unnumbered folders last. */
export function byAge(a: SpecChainNode, b: SpecChainNode): number {
    const order = (s: SpecChainNode) => Number(/^\d+(?=[-_]|$)/.exec(folderName(s))?.[0] ?? Infinity);
    const [x, y] = [order(a), order(b)];
    return x === y ? folderName(a).localeCompare(folderName(b)) : x - y;
}

const isDone = (status: string | undefined): boolean => status === 'completed' || status === 'archived';

/** How many of these statuses end a spec. */
export const slicesDone = (statuses: Array<string | undefined>): number => statuses.filter(isDone).length;

/** The slice to open from the parent: the first one that is not done. */
export const nextSlice = (slices: SpecChainNode[]): SpecChainNode | undefined => slices.find(slice => !isDone(slice.status));

/** The card's rows and folds, oldest first. Every spec in the chain lands in exactly one of them. */
export function layoutSpecChain(chain: SpecChain): ChainItem[] {
    const specs = [...chain.specs].sort(byAge);
    const byFolder = new Map(specs.map(s => [s.folder, s]));
    const open = byFolder.get(chain.open);
    if (!open) return [];

    const placed = new Set([open]);
    const take = (spec: SpecChainNode) => { placed.add(spec); return spec; };
    const free = (spec: SpecChainNode | undefined) => (spec && !placed.has(spec) ? spec : undefined);
    const target = (folder: string | undefined) => (folder === undefined ? undefined : byFolder.get(folder));

    const path = [open];
    for (let at = open, prev; (prev = free(target(at.supersedes)) ?? free(target(at.extends))); at = prev) path.unshift(take(prev));
    for (let at = open, next; (next = specs.filter(s => free(s) && s.supersedes === at.folder).pop()
        ?? specs.filter(s => free(s) && s.extends === at.folder).pop()); at = next) path.push(take(next));

    /** A spec off the path and everything joined to it that no row or fold holds yet. */
    const collect = (start: SpecChainNode): SpecChainNode[] => {
        const found = [take(start)];
        for (const at of found) {
            for (const s of specs) {
                const joined = s.folder === at.extends || s.folder === at.supersedes || s.extends === at.folder || s.supersedes === at.folder;
                if (joined && free(s)) found.push(take(s));
            }
        }
        return found.sort(byAge);
    };

    const ref = (spec: SpecChainNode) => specNumber(spec) ?? spec.name;
    const toRow = (spec: SpecChainNode, folded?: SpecChainNode): ChainRow => {
        const [replaces, extended] = [spec.supersedes, spec.extends].map(f => target(f)).map(to => (to === folded ? undefined : to));
        const words = [
            ...(replaces ? [`Replaces ${ref(replaces)}`] : []),
            ...(extended ? [`${replaces ? 'extends' : 'Extends'} ${ref(extended)}`] : []),
        ];
        return {
            kind: 'spec',
            spec,
            number: spec.isSpec || spec === open ? specNumber(spec) : undefined,
            links: words.join(', '),
            replaced: specs.some(s => s.supersedes === spec.folder),
            above: target(spec.supersedes) ? 'replaces' : target(spec.extends) ? 'extends' : undefined,
        };
    };

    const steps = path.map((spec, i) => {
        const parent = free(target(spec.supersedes)) ?? free(target(spec.extends));
        const earlier = parent ? collect(parent) : [];
        const later = specs.filter(s => s.extends === spec.folder || s.supersedes === spec.folder).flatMap(s => (free(s) ? collect(s) : [])).sort(byAge);
        const prev = path[i - 1];
        const above: ChainLink | undefined = prev && (spec.supersedes === prev.folder ? 'replaces' : 'extends');
        return { spec, parent, earlier, later, above };
    });

    const openAt = path.indexOf(open);
    const shown = (i: number) => path.length <= PATH_SHOWN || i === 0 || i === path.length - 1 || Math.abs(i - openAt) <= BESIDE_OPEN;

    const items: ChainItem[] = [];
    for (let i = 0; i < steps.length; i++) {
        let end = i;
        while (!shown(end)) end++;
        if (end - i > 1) {
            const rows = steps.slice(i, end).flatMap(s => [...s.earlier, s.spec, ...s.later]).map(s => toRow(s));
            items.push({ kind: 'fold', text: `${rows.length} specs in between`, rows, line: 'gap' });
            i = end;
        }
        const { spec, parent, earlier, later, above } = steps[i]!;
        const below = steps[i + 1]?.above;
        if (parent) {
            const verb: ChainLink = spec.supersedes === parent.folder ? 'replaces' : 'extends';
            const others = earlier.length - 1;
            const what = others ? `${ref(parent)} and its ${others} linked spec${others === 1 ? '' : 's'}` : '1 earlier spec';
            items.push({ kind: 'fold', text: `${ref(spec)} also ${verb} ${what}`, rows: earlier.map(s => (s === parent ? { ...toRow(s), above: verb } : toRow(s))), line: above });
        }
        items.push({ ...toRow(spec, parent), above, below });
        if (later.length) {
            const verb = later.every(s => s.extends === spec.folder) ? 'extend' : later.every(s => s.supersedes === spec.folder) ? 'replace' : 'branch from';
            const count = later.length === 1 ? `1 more spec ${verb}s` : `${later.length} more specs ${verb}`;
            items.push({ kind: 'fold', text: `${count} ${ref(spec)}`, rows: later.map(s => toRow(s)), line: below });
        }
    }
    return items;
}

/** A recorded link's folder, so "specs/001-a/" and "specs/001-a" are one spec. */
export const recordedFolder = (value: unknown): string | undefined =>
    (typeof value === 'string' && value.trim().replace(/[\\/]+$/, '')) || undefined;

/** The chain one record can tell on its own: the open spec and the folders it names, none of them checked. */
export function recordChain(record: { specName?: string; status?: string; extends?: string; supersedes?: string }): SpecChain | undefined {
    const links = { extends: recordedFolder(record.extends), supersedes: recordedFolder(record.supersedes) };
    const folders = [...new Set([links.supersedes, links.extends].filter(f => f !== undefined))];
    if (folders.length === 0) return undefined;
    return {
        open: '',
        specs: [
            ...folders.map(folder => ({ folder, name: folder })),
            { folder: '', name: record.specName ?? 'This spec', status: record.status, ...links },
        ],
    };
}
