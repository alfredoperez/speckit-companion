import type { SpecContext } from '../contract/specContext';
import type { EarlierDecisions, Roadmap, SpecChain, SpecChainNode, SpecLinks } from '../contract/viewerState';
import { byAge, recordedFolder } from './specChain';
import { resolveSpecDisplayName } from './specDisplayName';
import { pickDecisions } from './stateDerivation';

/** A spec folder: its own name, and its path from the project root. */
export interface SpecFolder {
    name: string;
    path: string;
}

/** The project's own specs by place and by folder name, so a link resolves without a rescan. */
export interface SpecIndex<S extends SpecFolder = SpecFolder> {
    /** The one place a recorded folder stands for, such as its real path, or undefined when there is none. The host owns the disk. */
    locate: (folder: string) => string | undefined;
    byPlace: Map<string, S>;
    byName: Map<string, S[]>;
}

export interface LineageEntry<S extends SpecFolder = SpecFolder> {
    spec: S;
    name: string;
    ctx: { extends?: unknown; supersedes?: unknown; parent?: unknown; status?: unknown } | null | undefined;
}

export function indexSpecs<S extends SpecFolder>(specs: S[], locate: SpecIndex['locate']): SpecIndex<S> {
    const index: SpecIndex<S> = { locate, byPlace: new Map(), byName: new Map() };
    for (const spec of specs) {
        const place = locate(spec.path);
        if (place) index.byPlace.set(place, spec);
        index.byName.set(spec.name, [...(index.byName.get(spec.name) ?? []), spec]);
    }
    return index;
}

/** The spec a recorded folder names: its path from the project root, or a folder name only one spec has. */
export function resolveSpecLink<S extends SpecFolder>(index: SpecIndex<S>, value: unknown): S | undefined {
    const raw = typeof value === 'string' ? value.trim() : '';
    // A URL scheme has two letters or more; a Windows drive (C:) has one.
    if (!raw || /^[a-z][a-z0-9+.-]+:/i.test(raw)) return undefined;
    const place = index.locate(raw);
    const byPath = place ? index.byPlace.get(place) : undefined;
    if (byPath) return byPath;
    const named = index.byName.get(raw.replace(/[\\/]+$/, ''));
    return named?.length === 1 ? named[0] : undefined;
}

/** Every spec and every folder a record names, by folder, with each spec's own links resolved. */
export function buildChainNodes(index: SpecIndex, entries: LineageEntry[]): Map<string, SpecChainNode> {
    const nodes = new Map<string, SpecChainNode>();
    const outside: string[] = [];
    for (const { spec, name, ctx } of entries) {
        const link = (value: unknown): string | undefined => {
            const raw = recordedFolder(value);
            const found = resolveSpecLink(index, raw)?.path;
            if (raw && !found) outside.push(raw);
            return found === spec.path ? undefined : found ?? raw;
        };
        // Two spec folders can hold the same name, so the one beside this spec wins.
        const beside = typeof ctx?.parent === 'string' ? `${spec.path.slice(0, -spec.name.length)}${ctx.parent.trim()}` : undefined;
        const parent = (resolveSpecLink(index, beside) ?? resolveSpecLink(index, ctx?.parent))?.path;
        nodes.set(spec.path, { folder: spec.path, name, isSpec: true, ...(parent && parent !== spec.path ? { parent } : {}), status: typeof ctx?.status === 'string' ? ctx.status : undefined, extends: link(ctx?.extends), supersedes: link(ctx?.supersedes) });
    }
    for (const folder of outside) if (!nodes.has(folder)) nodes.set(folder, { folder, name: folder });
    return nodes;
}

/** Every spec joined to this one by extends or replaces links, in either direction. */
export function chainOf(nodes: Map<string, SpecChainNode>, open: string): SpecChain | undefined {
    const joined = new Map<string, Set<string>>();
    const join = (a: string, b: string) => joined.set(a, (joined.get(a) ?? new Set()).add(b));
    for (const node of nodes.values()) {
        for (const other of [node.extends, node.supersedes]) {
            if (other === undefined) continue;
            join(node.folder, other);
            join(other, node.folder);
        }
    }
    const found = new Set([open]);
    for (const folder of found) joined.get(folder)?.forEach(f => found.add(f));
    const specs = [...found].flatMap(f => nodes.get(f) ?? []);
    return specs.length > 1 ? { open, specs } : undefined;
}

/** Whether this spec was split into slices, so it is a list and never planned or built. "Keep one spec" is recorded under the same id. */
export function isRoadmapParent(record: Pick<SpecContext, 'decisions'>): boolean {
    return pickDecisions(record)?.some(d => d.id === 'roadmap' && d.why?.startsWith('Split into: ')) ?? false;
}

/** The slices of the change this spec is the parent or one slice of, or undefined when it is neither. */
export function roadmapOf(nodes: Map<string, SpecChainNode>, open: string): Roadmap | undefined {
    const parent = nodes.get(nodes.get(open)?.parent ?? open);
    // A slice is never split again, so two specs that name each other make no roadmap.
    if (!parent || parent.parent) return undefined;
    const slices = [...nodes.values()].filter(node => node.parent === parent.folder).sort(byAge);
    return slices.length > 0 ? { open, parent, slices } : undefined;
}

/** The decisions of each spec this one extends or replaces, read from that spec's own record. */
export function earlierDecisions<S extends SpecFolder>(
    index: SpecIndex<S>,
    self: string | undefined,
    ctx: { extends?: unknown; supersedes?: unknown },
    read: (spec: S) => { specName?: unknown; decisions?: SpecContext['decisions'] } | null | undefined,
): EarlierDecisions[] {
    const out: EarlierDecisions[] = [];
    for (const relation of ['extends', 'supersedes'] as const) {
        const target = resolveSpecLink(index, ctx[relation]);
        if (!target || target.path === self || out.some(e => e.folder === target.path)) continue;
        try {
            const earlier = read(target);
            const decisions = earlier && pickDecisions(earlier);
            if (decisions) out.push({ folder: target.path, name: resolveSpecDisplayName(earlier.specName, target.name), relation, decisions });
        } catch { /* an unreadable record shows no decisions */ }
    }
    return out;
}

/** What the viewer draws about the specs linked to the open one, from every spec's parsed `.spec-context.json`; null when the open one is not among them. */
export function linksOf(
    open: string,
    specs: Array<SpecFolder & { record: Record<string, unknown> | null }>,
    locate: SpecIndex['locate'],
): SpecLinks | null {
    const index = indexSpecs(specs, locate);
    const nodes = buildChainNodes(index, specs.map(spec => ({
        spec,
        name: resolveSpecDisplayName(spec.record?.specName, spec.name),
        ctx: spec.record,
    })));
    const self = resolveSpecLink(index, open);
    if (!self) return null;
    const earlier = earlierDecisions(index, self.path, self.record ?? {}, spec => spec.record);
    return { specChain: chainOf(nodes, self.path), roadmap: roadmapOf(nodes, self.path), earlierDecisions: earlier.length > 0 ? earlier : undefined };
}
