import * as fs from 'fs';
import * as path from 'path';
import { resolveSpecDirectories, type SpecDirectoryInfo } from '../../core/specDirectoryResolver';
import { resolveSpecDisplayName } from '../../core/utils/specDisplayName';
import type { SpecContext, SpecLink } from '../../core/types/specContext';
import { readSpecContextSyncSafe } from './specContextReader';

export interface SpecLineage {
    replacedBy: SpecLink[];
    extendedBy: SpecLink[];
}

/** The project's own specs, keyed by real path and by folder name, so a link resolves without a rescan. */
export interface SpecIndex {
    root: string;
    byReal: Map<string, SpecDirectoryInfo>;
    byName: Map<string, SpecDirectoryInfo[]>;
}

export interface LineageEntry {
    spec: SpecDirectoryInfo;
    name: string;
    ctx: Pick<SpecContext, 'extends' | 'supersedes'> | null | undefined;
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

/** For each spec path, the specs whose record replaces or extends it. A spec never links to itself. */
export function buildLineage(index: SpecIndex, entries: LineageEntry[]): Map<string, SpecLineage> {
    const lineage = new Map<string, SpecLineage>();
    for (const { spec, name, ctx } of entries) {
        for (const [field, list] of [['supersedes', 'replacedBy'], ['extends', 'extendedBy']] as const) {
            const target = resolveSpecLink(index, ctx?.[field]);
            if (!target || target.path === spec.path) continue;
            const row = lineage.get(target.path) ?? { replacedBy: [], extendedBy: [] };
            row[list].push({ folder: spec.path, name });
            lineage.set(target.path, row);
        }
    }
    return lineage;
}

let cached: Promise<{ index: SpecIndex; lineage: Map<string, SpecLineage> }> | undefined;
let cachedRoot: string | undefined;

/** The project's spec index and reverse links, built once and kept until a spec record changes. */
export function lineageFor(root: string): Promise<{ index: SpecIndex; lineage: Map<string, SpecLineage> }> {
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
            return { index, lineage: buildLineage(index, entries) };
        });
        const build = cached;
        build.catch(() => { if (cached === build) invalidateLineage(); });
    }
    return cached;
}

export function invalidateLineage(): void {
    cached = undefined;
    cachedRoot = undefined;
}
