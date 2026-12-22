import * as vscode from 'vscode';
import * as path from 'path';
import { readSpecContextSyncSafe } from './specContextReader';
import { SpecStatuses } from '../../core/constants';
import { getProjectRoot } from '../../core/projectRoot';
import { isSpecLifecycleItem } from './specExplorerProvider';
import { CONTEXT_KEYS, setContextKey } from '../../core/utils/contextKeys';

// Menu visibility is driven by per-item viewItem (see SpecItem.contextValue in specExplorerProvider.ts);
// this module now writes only count/mixed for any UI that still depends on them.

export interface SelectableSpecItem {
    contextValue?: string;
    specPath?: string;
    projectRoot?: string;
}

function resolveStatus(item: SelectableSpecItem): string {
    const ws = item.projectRoot ?? getProjectRoot();
    if (!ws || !item.specPath) return SpecStatuses.ACTIVE;
    const ctx = readSpecContextSyncSafe(path.join(ws, item.specPath));
    return ctx?.status || SpecStatuses.ACTIVE;
}

export function updateSelectionContextKeys(selection: readonly SelectableSpecItem[]): void {
    const specs = (selection || []).filter(i => isSpecLifecycleItem(i?.contextValue));
    const statuses = specs.map(resolveStatus);
    const count = statuses.length;

    const someCompleted = statuses.some(s => s === SpecStatuses.COMPLETED);
    const someArchived = statuses.some(s => s === SpecStatuses.ARCHIVED);
    const someActive = statuses.some(s => s !== SpecStatuses.COMPLETED && s !== SpecStatuses.ARCHIVED);
    const groupCount = (someCompleted ? 1 : 0) + (someArchived ? 1 : 0) + (someActive ? 1 : 0);
    const mixed = count > 1 && groupCount > 1;

    void setContextKey(CONTEXT_KEYS.specsSelectionCount, count);
    void setContextKey(CONTEXT_KEYS.specsSelectionMixed, mixed);
}
