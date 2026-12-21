import * as fs from 'fs';
import * as path from 'path';
import { resolveSpecDirectories, type SpecDirectoryInfo } from '../../core/specDirectoryResolver';
import { resolveSpecDisplayName } from '../../core/utils/specDisplayName';
import type { EarlierDecisions, SpecChain, SpecChainNode, SpecContext } from '../../core/types/specContext';
import { pickDecisions } from 'speckit-viewer/core/stateDerivation';
import { recordedFolder } from 'speckit-viewer/core/specChain';
import { readSpecContextSyncSafe } from './specContextReader';

/** The project's own specs, keyed by real path and by folder name, so a link resolves without a rescan. */
export interface SpecIndex {
    root: string;
    byReal: Map<string, SpecDirectoryInfo>;
    byName: Map<string, SpecDirectoryInfo[]>;
}

export interface LineageEntry {
    spec: SpecDirectoryInfo;
    name: string;
    ctx: Partial<Pick<SpecContext, 'extends' | 'supersedes' | 'status'>> | null | undefined;
}

function realPath(p: string): string | undefined {
    try {
        return fs.realpathSync(p);
    } catch {
        return undefined;
    }
}

export function indexSpecs(root: string, specs: SpecDirectoryInfo[]): SpecIndex {
    const index: SpecIndex = { root, byReal: new Map(), byName: new Map() };
    for (const spec of specs) {
        const real = realPath(path.join(root, spec.path));
        if (real) index.byReal.set(real, spec);
        index.byName.set(spec.name, [...(index.byName.get(spec.name) ?? []), spec]);
    }
    return index;
}

/** The spec a recorded folder names: its path from the project root, or a folder name only one spec has. */
export function resolveSpecLink(index: SpecIndex, value: unknown): SpecDirectoryInfo | undefined {
    const raw = typeof value === 'string' ? value.trim() : '';
    // A URL scheme has two letters or more; a Windows drive (C:) has one.
    if (!raw || /^[a-z][a-z0-9+.-]+:/i.test(raw)) return undefined;
    const real = realPath(path.resolve(index.root, raw));
    const byPath = real ? index.byReal.get(real) : undefined;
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
        nodes.set(spec.path, { folder: spec.path, name, isSpec: true, status: ctx?.status, extends: link(ctx?.extends), supersedes: link(ctx?.supersedes) });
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

interface ProjectLineage {
    index: SpecIndex;
    nodes: Map<string, SpecChainNode>;
}

let cached: Promise<ProjectLineage> | undefined;
let cachedRoot: string | undefined;

/** The project's spec index and links, built once and kept until a spec record changes. */
export function lineageFor(root: string): Promise<ProjectLineage> {
    if (!cached || cachedRoot !== root) {
        cachedRoot = root;
        cached = resolveSpecDirectories(root).then(specs => {
            const index = indexSpecs(root, specs);
            const entries = specs.map(spec => {
                let ctx: SpecContext | null = null;
                try {
                    ctx = readSpecContextSyncSafe(path.join(root, spec.path));
                } catch { /* an unreadable record adds no links */ }
                return { spec, name: resolveSpecDisplayName(ctx?.specName, spec.name), ctx };
            });
            return { index, nodes: buildChainNodes(index, entries) };
        });
        const build = cached;
        build.catch(() => { if (cached === build) invalidateLineage(); });
    }
    return cached;
}

/** The decisions of each spec this one extends or replaces, read from that spec's own record. */
export function earlierDecisions(
    index: SpecIndex,
    selfFolder: string,
    ctx: Pick<SpecContext, 'extends' | 'supersedes'>,
): EarlierDecisions[] {
    const self = resolveSpecLink(index, selfFolder);
    const out: EarlierDecisions[] = [];
    for (const relation of ['extends', 'supersedes'] as const) {
        const target = resolveSpecLink(index, ctx[relation]);
        if (!target || target.path === self?.path || out.some(e => e.folder === target.path)) continue;
        try {
            const earlier = readSpecContextSyncSafe(path.join(index.root, target.path));
            const decisions = earlier && pickDecisions(earlier);
            if (decisions) out.push({ folder: target.path, name: resolveSpecDisplayName(earlier.specName, target.name), relation, decisions });
        } catch { /* an unreadable record shows no decisions */ }
    }
    return out;
}

export function invalidateLineage(): void {
    cached = undefined;
    cachedRoot = undefined;
}
