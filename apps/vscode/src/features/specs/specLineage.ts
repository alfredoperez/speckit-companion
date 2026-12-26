import * as fs from 'fs';
import * as path from 'path';
import { resolveSpecDirectories, type SpecDirectoryInfo } from '../../core/specDirectoryResolver';
import type { EarlierDecisions, SpecChainNode, SpecContext } from '../../core/types/specContext';
import { resolveSpecDisplayName } from 'speckit-viewer/core/specDisplayName';
import * as lineage from 'speckit-viewer/core/specLineage';
import { readSpecContextSyncSafe } from './specContextReader';

export { buildChainNodes, chainOf, resolveSpecLink, roadmapOf } from 'speckit-viewer/core/specLineage';

/** The project's own specs, placed by real path. */
export interface SpecIndex extends lineage.SpecIndex<SpecDirectoryInfo> {
    root: string;
}

export function indexSpecs(root: string, specs: SpecDirectoryInfo[]): SpecIndex {
    const realPath = (folder: string): string | undefined => {
        try {
            return fs.realpathSync(path.resolve(root, folder));
        } catch {
            return undefined;
        }
    };
    return { root, ...lineage.indexSpecs(specs, realPath) };
}

interface ProjectLineage {
    index: SpecIndex;
    nodes: Map<string, SpecChainNode>;
}

const cache = new Map<string, Promise<ProjectLineage>>();

/** The project's spec index and links, built once and kept until a spec record changes. */
export function lineageFor(root: string): Promise<ProjectLineage> {
    let build = cache.get(root);
    if (!build) {
        build = resolveSpecDirectories(root).then(specs => {
            const index = indexSpecs(root, specs);
            const entries = specs.map(spec => {
                let ctx: SpecContext | null = null;
                try {
                    ctx = readSpecContextSyncSafe(path.join(root, spec.path));
                } catch { /* an unreadable record adds no links */ }
                return { spec, name: resolveSpecDisplayName(ctx?.specName, spec.name), ctx };
            });
            return { index, nodes: lineage.buildChainNodes(index, entries) };
        });
        const built = build;
        cache.set(root, built);
        built.catch(() => { if (cache.get(root) === built) cache.delete(root); });
    }
    return build;
}

/** The decisions of each spec this one extends or replaces, read from that spec's own record. */
export function earlierDecisions(
    index: SpecIndex,
    selfFolder: string,
    ctx: Pick<SpecContext, 'extends' | 'supersedes'>,
): EarlierDecisions[] {
    const self = lineage.resolveSpecLink(index, selfFolder)?.path;
    return lineage.earlierDecisions(index, self, ctx, spec => readSpecContextSyncSafe(path.join(index.root, spec.path)));
}

export function invalidateLineage(): void {
    cache.clear();
}
