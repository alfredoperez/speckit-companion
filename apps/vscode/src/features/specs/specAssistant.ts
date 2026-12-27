import * as vscode from 'vscode';
import { SpecContext } from '../../core/types/specContext';
import {
    AIProviderType,
    coerceProviderType,
    getProviderDisplayName,
} from '../../ai-providers/aiProvider';
import { Timing } from '../../core/constants';
import { shellRunIn } from '../../core/utils/terminalUtils';
import { readSpecContextSyncSafe } from './specContextReader';
import { updateSpecContext } from './specContextWriter';
import { rememberSpecTerminal } from './specTerminals';

/** The one source both the sidebar row and the viewer read the assistant name from. */
export function resolveSpecAssistant(ctx: { assistant?: string } | null | undefined): string | undefined {
    const type = coerceProviderType(ctx?.assistant);
    return type ? getProviderDisplayName(type) : undefined;
}

export function recordSpecAssistant(specDir: string, assistant: AIProviderType): void {
    const ctx = readSpecContextSyncSafe(specDir);
    if (!ctx || ctx.assistant === assistant) return;
    // The writer hands back this same snapshot when its locked re-read fails; skip rather than publish stale state.
    const mutate = (current: SpecContext): SpecContext => {
        if (current === ctx) throw new Error('spec context unreadable');
        return { ...current, assistant };
    };
    void updateSpecContext(specDir, mutate, ctx).catch(() => {});
}

function isTerminal(value: unknown): value is vscode.Terminal {
    return typeof value === 'object' && value !== null
        && typeof (value as { show?: unknown }).show === 'function';
}

/** Puts the earlier name back when the command fails soon after it started and before the run recorded anything. */
async function forgetIfNeverStarted(specDir: string, terminal: vscode.Terminal, before: SpecContext, assistant: AIProviderType): Promise<void> {
    const run = shellRunIn(terminal);
    if (before.assistant === assistant || !run?.ended || !(await run.ended) || Date.now() - run.startedAt > Timing.dispatchFailureWindowMs) return;
    const seen = before.history?.length ?? 0;
    // Checked inside the write, so it reads what the writes queued before it left.
    await updateSpecContext(specDir, current => {
        const runRecorded = (current.history ?? []).slice(seen).some(entry => entry.by !== 'extension');
        return current.assistant !== assistant || runRecorded ? current : { ...current, assistant: before.assistant };
    }, before);
}

/** Call once a dispatch has resolved, with the provider read before it was sent. Never throws. */
export function noteSpecDispatch(specDir: string, result: unknown, assistant: AIProviderType): void {
    try {
        const before = readSpecContextSyncSafe(specDir);
        if (isTerminal(result)) rememberSpecTerminal(specDir, result);
        recordSpecAssistant(specDir, assistant);
        if (before && isTerminal(result)) void forgetIfNeverStarted(specDir, result, before, assistant).catch(() => {});
    } catch {
        return;
    }
}
